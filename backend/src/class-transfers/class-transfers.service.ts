import { applicableTuition } from '../payments/tuition-amount';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ClassTransferAction,
  ClassTransferStatus,
  EnrollmentStatus,
  NotificationSource,
  NotificationType,
  PaymentStatus,
  TrainingClassStatus,
  UserRole,
} from '../generated/prisma/enums';
import { Prisma } from '../generated/prisma/client';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateClassTransferDto } from './dto/create-class-transfer.dto';
import { ClassTransfersQueryDto } from './dto/class-transfers-query.dto';
import { ClassTransferDecision, DecideClassTransferDto } from './dto/decide-class-transfer.dto';

export type ClassTransferActor = { userId: string; role: UserRole };
type Db = Prisma.TransactionClient;
const activeEnrollmentStatuses = [EnrollmentStatus.PENDING, EnrollmentStatus.CONFIRMED];
const candidateClassStatuses = [TrainingClassStatus.OPEN, TrainingClassStatus.IN_PROGRESS];
const classTransferRequestInclude = {
  requester: { select: { id: true, fullName: true, role: true } },
  decidedBy: { select: { id: true, fullName: true, role: true } },
  sourceEnrollment: {
    include: {
      student: { select: { id: true, fullName: true, email: true } },
      payments: { where: { status: { in: [PaymentStatus.PENDING, PaymentStatus.SUCCESS] } }, select: { id: true, status: true } },
      trainingClass: { include: { course: { select: { id: true, code: true, name: true, level: true, programId: true, tuitionFee: true } } } },
    },
  },
  targetClass: { include: { course: { select: { id: true, code: true, name: true, level: true, programId: true, tuitionFee: true } } } },
  resultingEnrollment: { select: { id: true, status: true, trainingClassId: true } },
  history: {
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    take: 20,
    include: { actor: { select: { id: true, fullName: true, role: true } } },
  },
} satisfies Prisma.ClassTransferRequestInclude;

function utcToday() {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

function parseMinutes(value: string | null) {
  if (!value || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) return null;
  const [hours, minutes] = value.split(':').map(Number);
  return hours * 60 + minutes;
}

function validSchedule(value: { weekday: number | null; startTime: string | null; endTime: string | null }) {
  const start = parseMinutes(value.startTime);
  const end = parseMinutes(value.endTime);
  return value.weekday !== null && value.weekday >= 1 && value.weekday <= 7
    && start !== null && end !== null && end > start;
}

function prismaCode(error: unknown) {
  return typeof error === 'object' && error !== null && 'code' in error
    ? String(error.code)
    : '';
}

@Injectable()
export class ClassTransfersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  async listSources(actor: ClassTransferActor) {
    this.assertLearner(actor);
    const studentIds = await this.getStudentIds(actor);
    if (!studentIds.length) return [];
    const enrollments = await this.prisma.enrollment.findMany({
      where: { studentId: { in: studentIds }, status: EnrollmentStatus.CONFIRMED },
      orderBy: [{ enrolledAt: 'desc' }, { id: 'desc' }],
      take: 200,
      include: {
        student: { select: { id: true, fullName: true } },
        trainingClass: { include: { course: { select: { id: true, code: true, name: true, level: true, programId: true } } } },
        payments: { where: { status: { in: [PaymentStatus.PENDING, PaymentStatus.SUCCESS] } }, select: { id: true, status: true } },
        transferSources: { where: { status: ClassTransferStatus.PENDING }, select: { id: true } },
      },
    });
    return enrollments.map((enrollment) => ({
      id: enrollment.id,
      student: enrollment.student,
      trainingClass: enrollment.trainingClass,
      hasPendingPayment: enrollment.payments.some(({ status }) => status === PaymentStatus.PENDING),
      hasPaymentHistory: enrollment.payments.some(({ status }) => status === PaymentStatus.SUCCESS),
      hasPendingTransfer: enrollment.transferSources.length > 0,
    }));
  }

  async listTargets(actor: ClassTransferActor, sourceEnrollmentId: string) {
    this.assertLearner(actor);
    if (!sourceEnrollmentId?.trim()) throw new BadRequestException('Cần chọn ghi danh hiện tại');
    const studentIds = await this.getStudentIds(actor);
    if (!studentIds.length) return { source: null, blockedReason: 'Tài khoản chưa liên kết học viên nào.', items: [] };

    const source = await this.prisma.enrollment.findFirst({
      where: { id: sourceEnrollmentId, studentId: { in: studentIds }, status: EnrollmentStatus.CONFIRMED },
      include: {
        student: { select: { id: true, fullName: true } },
        trainingClass: { include: { course: true } },
        payments: { where: { status: { in: [PaymentStatus.PENDING, PaymentStatus.SUCCESS] } }, select: { id: true, status: true } },
      },
    });
    if (!source) throw new NotFoundException('Không tìm thấy ghi danh đang học của bạn');

    const [pendingTransfer, candidates] = await Promise.all([
      this.prisma.classTransferRequest.findFirst({
        where: { sourceEnrollmentId: source.id, status: ClassTransferStatus.PENDING },
        select: { id: true },
      }),
      this.prisma.trainingClass.findMany({
        where: {
          id: { not: source.trainingClassId },
          status: { in: candidateClassStatuses },
          endDate: { gte: utcToday() },
        },
        orderBy: [{ startDate: 'asc' }, { code: 'asc' }],
        take: 200,
        include: { course: true },
      }),
    ]);

    const blockedReason = source.payments.some(({ status }) => status === PaymentStatus.PENDING)
      ? 'Ghi danh hiện có khoản thanh toán đang chờ. Trung tâm cần xử lý khoản này trước khi chuyển lớp.'
      : pendingTransfer
        ? 'Đã có một yêu cầu chuyển lớp đang chờ xử lý cho ghi danh này.'
        : null;
    if (blockedReason) return { source: this.sourceSummary(source), blockedReason, items: [] };

    const items: Array<Record<string, unknown>> = [];
    for (const candidate of candidates) {
      try {
        const checked = await this.validateCandidate(this.prisma, source, candidate.id);
        items.push({
          id: checked.target.id,
          code: checked.target.code,
          name: checked.target.name,
          status: checked.target.status,
          startDate: checked.target.startDate,
          endDate: checked.target.endDate,
          weekday: checked.target.weekday,
          startTime: checked.target.startTime,
          endTime: checked.target.endTime,
          capacity: checked.target.capacity,
          course: {
            id: checked.target.course.id,
            code: checked.target.course.code,
            name: checked.target.course.name,
            level: checked.target.course.level,
            tuitionFee: checked.target.course.tuitionFee.toString(),
          },
          requiresAdminApproval: checked.requiresAdminApproval,
          requiresEquivalenceReview: checked.requiresEquivalenceReview,
          requiresFinancialReview: checked.requiresFinancialReview,
        });
      } catch (error) {
        if (error instanceof BadRequestException || error instanceof ConflictException) continue;
        throw error;
      }
    }
    return { source: this.sourceSummary(source), blockedReason: null, items };
  }

  async listMine(actor: ClassTransferActor) {
    this.assertLearner(actor);
    const studentIds = await this.getStudentIds(actor);
    if (!studentIds.length) return [];
    return this.prisma.classTransferRequest.findMany({
      where: { sourceEnrollment: { studentId: { in: studentIds } } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 200,
      include: classTransferRequestInclude,
    });
  }

  async listPending(query: ClassTransfersQueryDto) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const where = { status: ClassTransferStatus.PENDING };
    const [total, items] = await this.prisma.$transaction([
      this.prisma.classTransferRequest.count({ where }),
      this.prisma.classTransferRequest.findMany({
        where,
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: classTransferRequestInclude,
      }),
    ]);
    return { items, total, page, pageSize, totalPages: Math.ceil(total / pageSize) };
  }

  async create(actor: ClassTransferActor, dto: CreateClassTransferDto) {
    this.assertLearner(actor);
    const reason = dto.reason.trim();
    if (!reason) throw new BadRequestException('Vui lòng nhập lý do chuyển lớp');
    const studentIds = await this.getStudentIds(actor);
    if (!studentIds.length) throw new ForbiddenException('Tài khoản chưa liên kết học viên nào');

    try {
      const request = await this.prisma.$transaction(async (transaction) => {
        const enrollmentReference = await transaction.enrollment.findUnique({
          where: { id: dto.sourceEnrollmentId },
          select: { id: true, trainingClassId: true },
        });
        if (!enrollmentReference) throw new NotFoundException('Không tìm thấy ghi danh');
        await this.lockRows(transaction, enrollmentReference.id, enrollmentReference.trainingClassId, dto.targetClassId);

        const source = await transaction.enrollment.findFirst({
          where: { id: dto.sourceEnrollmentId, studentId: { in: studentIds } },
          include: {
            student: { select: { id: true, fullName: true } },
            trainingClass: { include: { course: true } },
            payments: { where: { status: { in: [PaymentStatus.PENDING, PaymentStatus.SUCCESS] } }, select: { id: true, status: true } },
          },
        });
        if (!source) throw new NotFoundException('Không tìm thấy ghi danh của học viên được liên kết');
        if (source.status !== EnrollmentStatus.CONFIRMED) {
          throw new BadRequestException('Chỉ ghi danh đang học đã xác nhận mới có thể chuyển lớp');
        }
        await this.validateCandidate(transaction, source, dto.targetClassId);
        const pending = await transaction.classTransferRequest.findFirst({
          where: { sourceEnrollmentId: source.id, status: ClassTransferStatus.PENDING },
          select: { id: true },
        });
        if (pending) throw new ConflictException('Đã có yêu cầu chuyển lớp đang chờ cho ghi danh này');

        const created = await transaction.classTransferRequest.create({
          data: {
            sourceEnrollmentId: source.id,
            targetClassId: dto.targetClassId,
            requesterId: actor.userId,
            reason,
            history: { create: { actorId: actor.userId, action: ClassTransferAction.CREATED, note: reason } },
          },
          include: classTransferRequestInclude,
        });
        return created;
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

      await this.notifications.notifyRoles([UserRole.ADMIN, UserRole.TRAINING_STAFF], {
        type: NotificationType.CLASS_TRANSFER_REQUESTED,
        sourceType: NotificationSource.CLASS_TRANSFER,
        sourceId: request.id,
        dedupeKey: `class-transfer:${request.id}:requested`,
        title: 'Yêu cầu chuyển lớp mới',
        message: `Học viên ${request.sourceEnrollment.student.fullName} gửi yêu cầu chuyển lớp.`,
        hrefByRole: { [UserRole.ADMIN]: '#staff-class-transfers', [UserRole.TRAINING_STAFF]: '#staff-class-transfers' },
      });
      return request;
    } catch (error) {
      if (prismaCode(error) === 'P2002') throw new ConflictException('Đã có yêu cầu chuyển lớp đang chờ cho ghi danh này');
      throw error;
    }
  }

  async cancel(actor: ClassTransferActor, id: string) {
    this.assertLearner(actor);
    const studentIds = await this.getStudentIds(actor);
    const request = await this.prisma.classTransferRequest.findFirst({
      where: { id, sourceEnrollment: { studentId: { in: studentIds } } },
      select: { id: true, status: true },
    });
    if (!request) throw new NotFoundException('Không tìm thấy yêu cầu chuyển lớp');
    if (request.status !== ClassTransferStatus.PENDING) throw new BadRequestException('Chỉ có thể hủy yêu cầu đang chờ');

    const updated = await this.prisma.$transaction(async (transaction) => {
      await this.lockRequest(transaction, id);
      const result = await transaction.classTransferRequest.updateMany({
        where: { id, status: ClassTransferStatus.PENDING },
        data: { status: ClassTransferStatus.CANCELLED, decidedAt: new Date(), decidedById: actor.userId },
      });
      if (!result.count) throw new ConflictException('Yêu cầu vừa được xử lý bởi người khác');
      await transaction.classTransferHistory.create({
        data: { requestId: id, actorId: actor.userId, action: ClassTransferAction.CANCELLED, note: 'Người gửi đã hủy yêu cầu.' },
      });
      return transaction.classTransferRequest.findUniqueOrThrow({ where: { id }, include: classTransferRequestInclude });
    });
    await this.notifyDecision(updated, ClassTransferStatus.CANCELLED);
    return updated;
  }

  async decide(actor: ClassTransferActor, id: string, dto: DecideClassTransferDto) {
    if (actor.role !== UserRole.ADMIN && actor.role !== UserRole.TRAINING_STAFF) {
      throw new ForbiddenException('Bạn không có quyền xử lý yêu cầu chuyển lớp');
    }

    const reference = await this.prisma.classTransferRequest.findUnique({
      where: { id },
      select: { sourceEnrollmentId: true, targetClassId: true },
    });
    if (!reference) throw new NotFoundException('Không tìm thấy yêu cầu chuyển lớp');

    const request = await this.prisma.$transaction(async (transaction) => {
      await this.lockRows(transaction, reference.sourceEnrollmentId, undefined, reference.targetClassId);
      await this.lockRequest(transaction, id);
      const current = await transaction.classTransferRequest.findUnique({
        where: { id },
        include: {
          sourceEnrollment: {
            include: {
              student: { select: { id: true, fullName: true } },
              trainingClass: { include: { course: true } },
              tuitionAdjustments: { select: { amount: true } },
              payments: { where: { status: { in: [PaymentStatus.PENDING, PaymentStatus.SUCCESS] } }, select: { id: true, status: true } },
            },
          },
        },
      });
      if (!current) throw new NotFoundException('Không tìm thấy yêu cầu chuyển lớp');
      if (current.status !== ClassTransferStatus.PENDING) throw new ConflictException('Yêu cầu vừa được xử lý bởi người khác');

      const decisionNote = dto.decisionNote?.trim() || null;
      if (dto.decision === ClassTransferDecision.REJECTED) {
        const updated = await transaction.classTransferRequest.update({
          where: { id },
          data: { status: ClassTransferStatus.REJECTED, decisionNote, decidedById: actor.userId, decidedAt: new Date() },
          include: classTransferRequestInclude,
        });
        await transaction.classTransferHistory.create({
          data: { requestId: id, actorId: actor.userId, action: ClassTransferAction.REJECTED, note: decisionNote },
        });
        return updated;
      }

      if (current.sourceEnrollment.status !== EnrollmentStatus.CONFIRMED) {
        throw new ConflictException('Ghi danh nguồn không còn ở trạng thái đang học');
      }
      const checked = await this.validateCandidate(transaction, current.sourceEnrollment, current.targetClassId);
      if (checked.requiresAdminApproval) {
        if (actor.role !== UserRole.ADMIN) throw new ForbiddenException(checked.requiresEquivalenceReview
          ? 'Chỉ ADMIN được duyệt chuyển sang khóa tương đương khác khóa học'
          : 'Khoản học phí đã thu cần ADMIN rà soát trước khi duyệt chuyển lớp');
        if (checked.requiresEquivalenceReview && dto.equivalenceReviewed !== true) {
          throw new BadRequestException('ADMIN cần xác nhận đã rà soát chương trình, cấp độ và tiến độ trước khi duyệt');
        }
        if (checked.requiresEquivalenceReview && !decisionNote) throw new BadRequestException('Hãy ghi lý do xác nhận lớp tương đương');
        if ((checked.requiresFinancialReview || checked.requiresEquivalenceReview) && !dto.tuitionReviewNote?.trim()) {
          throw new BadRequestException('ADMIN cần ghi nhận đã xem xét học phí; hệ thống không tự chuyển khoản thu');
        }
      }

      const sourceUpdated = await transaction.enrollment.updateMany({
        where: { id: current.sourceEnrollmentId, status: EnrollmentStatus.CONFIRMED },
        data: { status: EnrollmentStatus.TRANSFERRED },
      });
      if (!sourceUpdated.count) throw new ConflictException('Ghi danh nguồn vừa thay đổi; hãy tải lại yêu cầu');

      const newEnrollment = await transaction.enrollment.create({
        data: {
          studentId: current.sourceEnrollment.studentId,
          trainingClassId: current.targetClassId,
          status: EnrollmentStatus.CONFIRMED,
          // Already-paid transfers require a documented reconciliation before a second charge.
          tuitionAtEnrollment: checked.requiresFinancialReview ? null
            : checked.requiresEquivalenceReview ? checked.target.course.tuitionFee
            : applicableTuition(current.sourceEnrollment),
        },
      });
      const updated = await transaction.classTransferRequest.update({
        where: { id },
        data: {
          status: ClassTransferStatus.APPROVED,
          decisionNote,
          equivalenceReviewed: checked.requiresEquivalenceReview,
          tuitionReviewNote: dto.tuitionReviewNote?.trim() || null,
          decidedById: actor.userId,
          decidedAt: new Date(),
          resultingEnrollmentId: newEnrollment.id,
        },
        include: classTransferRequestInclude,
      });
      await transaction.classTransferHistory.create({
        data: {
          requestId: id,
          actorId: actor.userId,
          action: ClassTransferAction.APPROVED,
          note: [decisionNote, dto.tuitionReviewNote?.trim()].filter(Boolean).join(' · ') || null,
        },
      });
      return updated;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    await this.notifyDecision(request, request.status);
    return request;
  }

  async history(actor: ClassTransferActor, id: string) {
    const request = await this.prisma.classTransferRequest.findUnique({
      where: { id },
      select: { id: true, sourceEnrollment: { select: { studentId: true } } },
    });
    if (!request) throw new NotFoundException('Không tìm thấy yêu cầu chuyển lớp');
    if (actor.role === UserRole.STUDENT || actor.role === UserRole.PARENT) {
      const studentIds = await this.getStudentIds(actor);
      if (!studentIds.includes(request.sourceEnrollment.studentId)) throw new NotFoundException('Không tìm thấy yêu cầu chuyển lớp');
    }
    return this.prisma.classTransferHistory.findMany({
      where: { requestId: id },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      include: { actor: { select: { id: true, fullName: true, role: true } } },
    });
  }

  private async validateCandidate(
    db: PrismaService | Db,
    source: {
      id: string;
      studentId: string;
      trainingClassId: string;
      trainingClass: {
        courseId: string;
        startDate: Date;
        endDate: Date;
        course: { id: string; level: string; programId: string | null };
      };
      payments: { id: string; status: PaymentStatus }[];
    },
    targetClassId: string,
  ) {
    if (source.payments.some(({ status }) => status === PaymentStatus.PENDING)) {
      throw new ConflictException('Ghi danh nguồn còn khoản thanh toán đang chờ; cần xử lý trước khi chuyển lớp');
    }
    if (source.trainingClassId === targetClassId) throw new BadRequestException('Lớp đích phải khác lớp hiện tại');

    const target = await db.trainingClass.findUnique({ where: { id: targetClassId }, include: { course: true } });
    if (!target) throw new NotFoundException('Không tìm thấy lớp đích');
    if ((target.status !== TrainingClassStatus.OPEN && target.status !== TrainingClassStatus.IN_PROGRESS) || target.endDate < utcToday()) {
      throw new BadRequestException('Lớp đích không còn hoạt động hoặc đã kết thúc');
    }
    if (!target.course.isActive) throw new BadRequestException('Khóa học đích không còn hoạt động');
    if (!validSchedule(target)) throw new BadRequestException('Lớp đích chưa có lịch học đầy đủ để kiểm tra trùng lịch');

    const sameCourse = target.courseId === source.trainingClass.courseId;
    const equivalentCourse = !sameCourse
      && source.trainingClass.course.programId !== null
      && source.trainingClass.course.programId === target.course.programId
      && source.trainingClass.course.level.trim().toLocaleLowerCase() === target.course.level.trim().toLocaleLowerCase();
    if (!sameCourse && !equivalentCourse) {
      throw new BadRequestException('Chỉ được chuyển cùng khóa học hoặc khóa cùng chương trình và cấp độ');
    }

    const existingTargetEnrollment = await db.enrollment.findUnique({
      where: { studentId_trainingClassId: { studentId: source.studentId, trainingClassId: target.id } },
      select: { id: true },
    });
    if (existingTargetEnrollment) throw new ConflictException('Học viên đã có hồ sơ ghi danh cho lớp đích');

    const conflictingEnrollment = await db.enrollment.findFirst({
      where: {
        studentId: source.studentId,
        id: { not: source.id },
        status: { in: activeEnrollmentStatuses },
        trainingClass: {
          is: {
            status: { notIn: [TrainingClassStatus.CANCELLED, TrainingClassStatus.COMPLETED] },
            weekday: target.weekday,
            startDate: { lte: target.endDate },
            endDate: { gte: target.startDate },
            startTime: { lt: target.endTime! },
            endTime: { gt: target.startTime! },
          },
        },
      },
      select: { id: true },
    });
    if (conflictingEnrollment) throw new ConflictException('Lịch lớp đích trùng với một lớp đang học hoặc yêu cầu ghi danh khác');

    const enrolledCount = await db.enrollment.count({
      where: { trainingClassId: target.id, status: { in: activeEnrollmentStatuses } },
    });
    if (enrolledCount >= target.capacity) throw new ConflictException('Lớp đích đã đủ số lượng học viên');
    const targetWaitlist = await db.enrollment.findFirst({
      where: { trainingClassId: target.id, status: EnrollmentStatus.WAITLISTED },
      select: { id: true },
    });
    if (targetWaitlist) {
      throw new ConflictException('Lớp đích hiện có danh sách chờ, không thể chuyển vượt thứ tự');
    }

    const requiresEquivalenceReview = !sameCourse;
    const requiresFinancialReview = source.payments.some(({ status }) => status === PaymentStatus.SUCCESS);
    return {
      target,
      requiresEquivalenceReview,
      requiresFinancialReview,
      requiresAdminApproval: requiresEquivalenceReview || requiresFinancialReview,
    };
  }

  private async lockRows(db: Db, enrollmentId: string, sourceClassId?: string, targetClassId?: string) {
    let currentClassId = sourceClassId;
    if (!currentClassId) {
      const enrollment = await db.enrollment.findUnique({ where: { id: enrollmentId }, select: { trainingClassId: true } });
      if (!enrollment) throw new NotFoundException('Không tìm thấy ghi danh');
      currentClassId = enrollment.trainingClassId;
    }
    const classIds = [...new Set([currentClassId, targetClassId].filter((value): value is string => Boolean(value)))].sort();
    await db.$queryRaw(Prisma.sql`SELECT "id" FROM "TrainingClass" WHERE "id" IN (${Prisma.join(classIds)}) ORDER BY "id" FOR UPDATE`);
    await db.$queryRaw(Prisma.sql`SELECT "id" FROM "Enrollment" WHERE "id" = ${enrollmentId} FOR UPDATE`);
  }

  private lockRequest(db: Db, requestId: string) {
    return db.$queryRaw(Prisma.sql`SELECT "id" FROM "class_transfer_requests" WHERE "id" = ${requestId} FOR UPDATE`);
  }

  private async getStudentIds(actor: ClassTransferActor) {
    if (actor.role === UserRole.STUDENT) return [actor.userId];
    const links = await this.prisma.parentStudent.findMany({
      where: { parentId: actor.userId },
      select: { studentId: true },
    });
    return links.map(({ studentId }) => studentId);
  }

  private assertLearner(actor: ClassTransferActor) {
    if (actor.role !== UserRole.STUDENT && actor.role !== UserRole.PARENT) {
      throw new ForbiddenException('Chức năng này dành cho học viên và phụ huynh');
    }
  }

  private sourceSummary(source: {
    id: string;
    student: { id: string; fullName: string };
    trainingClass: {
      id: string;
      code: string;
      name: string;
      course: { code: string; name: string; level: string; programId: string | null };
    };
    payments: { id: string; status: PaymentStatus }[];
  }) {
    return {
      id: source.id,
      student: source.student,
      hasPaymentHistory: source.payments.some(({ status }) => status === PaymentStatus.SUCCESS),
      trainingClass: {
        id: source.trainingClass.id,
        code: source.trainingClass.code,
        name: source.trainingClass.name,
        course: source.trainingClass.course,
      },
    };
  }

  private async notifyDecision(
    request: { id: string; sourceEnrollment: { studentId: string; student: { fullName: string } }; status: ClassTransferStatus; targetClass: { name: string } },
    status: ClassTransferStatus,
  ) {
    const approved = status === ClassTransferStatus.APPROVED;
    const cancelled = status === ClassTransferStatus.CANCELLED;
    await this.notifications.notifyStudentAndParents(request.sourceEnrollment.studentId, {
      type: NotificationType.CLASS_TRANSFER_DECIDED,
      sourceType: NotificationSource.CLASS_TRANSFER,
      sourceId: request.id,
      dedupeKey: `class-transfer:${request.id}:result:${status.toLowerCase()}`,
      title: cancelled ? 'Yêu cầu chuyển lớp đã hủy' : approved ? 'Yêu cầu chuyển lớp đã duyệt' : 'Kết quả yêu cầu chuyển lớp',
      message: cancelled
        ? 'Bạn đã hủy yêu cầu chuyển lớp.'
        : approved
          ? `Yêu cầu chuyển sang lớp ${request.targetClass.name} đã được duyệt.`
          : 'Yêu cầu chuyển lớp đã bị từ chối.',
      hrefByRole: { [UserRole.STUDENT]: '#student-class-transfers', [UserRole.PARENT]: '#parent-class-transfers' },
    });
  }
}
