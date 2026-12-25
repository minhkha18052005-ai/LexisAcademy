import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AttendanceStatus,
  ClassSessionStatus,
  ClassSessionType,
  EnrollmentStatus,
  MakeupRequestAction,
  MakeupRequestStatus,
  NotificationSource,
  NotificationType,
  TrainingClassStatus,
  UserRole,
} from '../generated/prisma/enums';
import { Prisma } from '../generated/prisma/client';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateMakeupRequestDto } from './dto/create-makeup-request.dto';
import { DecideMakeupRequestDto } from './dto/decide-makeup-request.dto';
import { RecordMakeupAttendanceDto } from './dto/record-makeup-attendance.dto';

export type MakeupActor = { userId: string; role: UserRole };
type Db = Prisma.TransactionClient;

const terminalClassStatuses: TrainingClassStatus[] = [TrainingClassStatus.CANCELLED, TrainingClassStatus.COMPLETED];
const activeReservationStatuses: MakeupRequestStatus[] = [MakeupRequestStatus.PENDING, MakeupRequestStatus.APPROVED];
const quotaStatuses: MakeupRequestStatus[] = [MakeupRequestStatus.PENDING, MakeupRequestStatus.APPROVED, MakeupRequestStatus.COMPLETED];
const allowedTargetStatuses: ClassSessionStatus[] = [ClassSessionStatus.SCHEDULED, ClassSessionStatus.RESCHEDULED];
const allowedTargetTypes: ClassSessionType[] = [ClassSessionType.REGULAR, ClassSessionType.SUPPLEMENTAL];

function utcDate(date: Date) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function addDays(date: Date, days: number) {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

function normalizeTopic(topic: string | null) {
  return topic?.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('vi-VN') ?? '';
}

function minutesFromTime(value: string | null | undefined) {
  if (!value || !/^\d{2}:\d{2}$/.test(value)) return null;
  const [hours, minutes] = value.split(':').map(Number);
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

function sessionInterval(session: {
  startsAt: Date | null;
  endsAt: Date | null;
  trainingClass: { startTime: string | null; endTime: string | null };
}) {
  if (session.startsAt && session.endsAt) {
    // ClassSessionService persists wall-clock schedules in Asia/Ho_Chi_Minh (+07:00).
    // Convert instants back to that local wall clock before comparing to TrainingClass.startTime.
    const starts = localMinutes(session.startsAt);
    const ends = localMinutes(session.endsAt);
    if (ends > starts) return { starts, ends };
  }
  const starts = minutesFromTime(session.trainingClass.startTime);
  const ends = minutesFromTime(session.trainingClass.endTime);
  return starts !== null && ends !== null && ends > starts ? { starts, ends } : null;
}

function localMinutes(value: Date) {
  const local = new Date(value.getTime() + 7 * 60 * 60 * 1000);
  return local.getUTCHours() * 60 + local.getUTCMinutes();
}

function scheduledStart(sessionDate: Date, startsAt: Date | null, startTime: string | null) {
  if (startsAt) return startsAt;
  if (!startTime || !/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime)) return null;
  const dateKey = utcDate(sessionDate).toISOString().slice(0, 10);
  return new Date(`${dateKey}T${startTime}:00+07:00`);
}

function intervalsOverlap(a: { starts: number; ends: number }, b: { starts: number; ends: number }) {
  return a.starts < b.ends && b.starts < a.ends;
}

@Injectable()
export class MakeupRequestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  async listOptions(actor: MakeupActor) {
    this.assertLearner(actor);
    const studentIds = await this.getStudentIds(actor);
    if (!studentIds.length) return [];

    return this.prisma.$transaction(async (transaction) => {
      const since = addDays(utcDate(new Date()), -30);
      const today = utcDate(new Date());
      const sourceRecords = await transaction.attendanceRecord.findMany({
        where: {
          status: { in: [AttendanceStatus.ABSENT, AttendanceStatus.EXCUSED] },
          enrollment: { studentId: { in: studentIds }, status: EnrollmentStatus.CONFIRMED },
          session: {
            sessionDate: { gte: since, lt: today },
            status: ClassSessionStatus.COMPLETED,
            trainingClass: { status: { notIn: terminalClassStatuses } },
          },
          makeupAttendance: null,
        },
        orderBy: [{ session: { sessionDate: 'desc' } }, { id: 'desc' }],
        take: 100,
        select: {
          id: true,
          status: true,
          sessionId: true,
          enrollmentId: true,
          enrollment: {
            select: {
              studentId: true,
              trainingClassId: true,
              student: { select: { id: true, fullName: true } },
              trainingClass: { select: { endDate: true } },
            },
          },
          session: {
            select: {
              id: true,
              sessionDate: true,
              startsAt: true,
              endsAt: true,
              topic: true,
              trainingClassId: true,
              status: true,
              trainingClass: {
                select: {
                  id: true,
                  code: true,
                  name: true,
                  endDate: true,
                  courseId: true,
                  startTime: true,
                  endTime: true,
                  course: { select: { id: true, name: true, level: true } },
                },
              },
              leaveRequests: { select: { enrollmentId: true, status: true } },
            },
          },
        },
      });

      const options: Array<Record<string, unknown>> = [];
      for (const record of sourceRecords) {
        if (record.enrollment.trainingClassId !== record.session.trainingClassId) continue;
        const studentRequestCount = await transaction.makeupRequest.count({
          where: {
            enrollmentId: record.enrollmentId,
            status: { in: quotaStatuses },
            createdAt: { gte: addDays(new Date(), -30) },
          },
        });
        if (studentRequestCount >= 2) continue;

        const sourceDate = utcDate(record.session.sessionDate);
        const dueDate = addDays(sourceDate, 30);
        const targetSessions = await transaction.classSession.findMany({
          where: {
            id: { not: record.sessionId },
            sessionDate: { gte: today, lte: dueDate },
            status: { in: allowedTargetStatuses },
            sessionType: { in: [ClassSessionType.REGULAR, ClassSessionType.SUPPLEMENTAL] },
            trainingClass: {
              courseId: record.session.trainingClass.courseId,
              status: { notIn: terminalClassStatuses },
            },
          },
          orderBy: [{ sessionDate: 'asc' }, { startsAt: 'asc' }, { id: 'asc' }],
          take: 200,
          select: {
            id: true,
            sessionDate: true,
            startsAt: true,
            endsAt: true,
            topic: true,
            teacherId: true,
            trainingClass: {
              select: {
                id: true,
                code: true,
                name: true,
                courseId: true,
                startDate: true,
                endDate: true,
                capacity: true,
                weekday: true,
                startTime: true,
                endTime: true,
                roomName: true,
                course: { select: { id: true, name: true, level: true } },
              },
            },
          },
        });

        for (const target of targetSessions) {
          try {
            await this.validateCandidate(transaction, {
              enrollmentId: record.enrollmentId,
              sourceSessionId: record.sessionId,
              targetSessionId: target.id,
              ignoreRequestId: undefined,
              allowPolicyException: false,
              excludeQuota: false,
            });
            options.push({
              enrollmentId: record.enrollmentId,
              student: record.enrollment.student,
              source: {
                sessionId: record.sessionId,
                attendanceRecordId: record.id,
                sessionDate: record.session.sessionDate,
                topic: record.session.topic,
                excused: record.status === AttendanceStatus.EXCUSED,
                leaveApproved: record.session.leaveRequests.some((leave) =>
                  leave.enrollmentId === record.enrollmentId && leave.status === 'APPROVED'),
                trainingClass: record.session.trainingClass,
              },
              target: {
                sessionId: target.id,
                sessionDate: target.sessionDate,
                topic: target.topic,
                trainingClass: target.trainingClass,
              },
            });
          } catch {
            // Invalid targets are deliberately omitted from the available choices.
          }
        }
      }
      return options;
    });
  }

  async listMine(actor: MakeupActor) {
    this.assertLearner(actor);
    const studentIds = await this.getStudentIds(actor);
    await this.expireStaleRequests({ enrollment: { studentId: { in: studentIds } } });
    if (!studentIds.length) return [];
    return this.prisma.makeupRequest.findMany({
      where: { enrollment: { studentId: { in: studentIds } } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 200,
      select: this.requestSelect(true),
    });
  }

  async listPending(page = 1, pageSize = 20) {
    await this.expireStaleRequests({});
    const boundedSize = Math.min(Math.max(pageSize, 1), 50);
    const boundedPage = Math.max(page, 1);
    const where = { status: MakeupRequestStatus.PENDING };
    const [total, items] = await this.prisma.$transaction([
      this.prisma.makeupRequest.count({ where }),
      this.prisma.makeupRequest.findMany({
        where,
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        skip: (boundedPage - 1) * boundedSize,
        take: boundedSize,
        select: this.requestSelect(true),
      }),
    ]);
    return {
      items,
      total,
      page: boundedPage,
      pageSize: boundedSize,
      totalPages: Math.ceil(total / boundedSize),
    };
  }

  async listAssigned(actor: MakeupActor) {
    if (actor.role !== UserRole.TEACHER) throw new ForbiddenException('Chỉ giáo viên được xem lịch điểm danh học bù');
    return this.prisma.makeupRequest.findMany({
      where: {
        status: MakeupRequestStatus.APPROVED,
        OR: [
          { targetSession: { teacherId: actor.userId } },
          { targetSession: { teacherId: null, trainingClass: { teacherId: actor.userId } } },
        ],
      },
      orderBy: [{ targetSession: { sessionDate: 'asc' } }, { id: 'asc' }],
      take: 200,
      select: this.requestSelect(true),
    });
  }

  async create(actor: MakeupActor, dto: CreateMakeupRequestDto) {
    this.assertLearner(actor);
    const reason = dto.reason.trim();
    if (reason.length < 3) throw new BadRequestException('Lý do học bù cần ít nhất 3 ký tự');

    let created: { id: string; status: MakeupRequestStatus; enrollment: { studentId: string } };
    try {
      created = await this.prisma.$transaction(async (transaction) => {
        const candidate = await this.validateCandidate(transaction, {
          enrollmentId: dto.enrollmentId,
          sourceSessionId: dto.sourceSessionId,
          targetSessionId: dto.targetSessionId,
          allowPolicyException: false,
          excludeQuota: false,
        });
        await this.assertActorOwnsStudent(actor, candidate.studentId);

        const request = await transaction.makeupRequest.create({
          data: {
            enrollmentId: dto.enrollmentId,
            sourceSessionId: dto.sourceSessionId,
            sourceAttendanceRecordId: candidate.source.records[0].id,
            targetSessionId: dto.targetSessionId,
            requesterId: actor.userId,
            reason,
          },
          select: { id: true, status: true, enrollment: { select: { studentId: true } } },
        });
        await transaction.makeupRequestHistory.create({
          data: { requestId: request.id, actorId: actor.userId, action: MakeupRequestAction.CREATED, note: reason },
        });
        return request;
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if (isPrismaError(error, 'P2002')) throw new ConflictException('Đã có yêu cầu học bù cho đúng buổi vắng và buổi nhận này');
      if (isPrismaError(error, 'P2034')) throw new ConflictException('Lịch hoặc hạn mức vừa thay đổi. Hãy tải lại các buổi có thể học bù.');
      throw error;
    }

    await this.notifications.notifyRoles([UserRole.ADMIN, UserRole.TRAINING_STAFF], {
      type: NotificationType.MAKEUP_REQUESTED,
      sourceType: NotificationSource.MAKEUP_REQUEST,
      sourceId: created.id,
      dedupeKey: `makeup:${created.id}:requested:v1`,
      title: 'Có yêu cầu học bù mới',
      message: 'Học viên gửi yêu cầu học bù, vui lòng kiểm tra điều kiện và lịch.',
      hrefByRole: { [UserRole.ADMIN]: '#staff-makeup-requests', [UserRole.TRAINING_STAFF]: '#staff-makeup-requests' },
    });
    return { id: created.id, status: created.status };
  }

  async cancel(actor: MakeupActor, id: string) {
    this.assertLearner(actor);
    const studentIds = await this.getStudentIds(actor);
    let cancelled: { id: string; enrollment: { studentId: string } };
    try {
      cancelled = await this.prisma.$transaction(async (transaction) => {
        const request = await transaction.makeupRequest.findFirst({
          where: { id, enrollment: { studentId: { in: studentIds } } },
          select: { id: true, status: true, enrollment: { select: { studentId: true } } },
        });
        if (!request) throw new NotFoundException('Không tìm thấy yêu cầu học bù');
        if (request.status !== MakeupRequestStatus.PENDING) throw new ConflictException('Chỉ hủy được yêu cầu đang chờ duyệt');
        const update = await transaction.makeupRequest.updateMany({
          where: { id, status: MakeupRequestStatus.PENDING },
          data: { status: MakeupRequestStatus.CANCELLED },
        });
        if (update.count !== 1) throw new ConflictException('Yêu cầu vừa được xử lý, hãy tải lại danh sách');
        await transaction.makeupRequestHistory.create({
          data: { requestId: id, actorId: actor.userId, action: MakeupRequestAction.CANCELLED },
        });
        return request;
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if (isPrismaError(error, 'P2034')) throw new ConflictException('Yêu cầu vừa được xử lý, hãy tải lại danh sách');
      throw error;
    }
    await this.notifyDecision(cancelled.id, cancelled.enrollment.studentId, 'Yêu cầu học bù đã được hủy', 'Học viên/phụ huynh đã hủy yêu cầu trước khi được duyệt.');
    return { id: cancelled.id, status: MakeupRequestStatus.CANCELLED };
  }

  async decide(actor: MakeupActor, id: string, dto: DecideMakeupRequestDto) {
    this.assertManager(actor);
    const note = dto.decisionNote?.trim() || null;
    const exceptionReason = dto.exceptionReason?.trim() || null;
    if (exceptionReason && actor.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Chỉ ADMIN được ghi nhận ngoại lệ học bù');
    }
    if (actor.role === UserRole.ADMIN && exceptionReason && exceptionReason.length < 8) {
      throw new BadRequestException('Lý do ngoại lệ cần ít nhất 8 ký tự');
    }

    let decided: { id: string; status: MakeupRequestStatus; enrollment: { studentId: string } };
    try {
      decided = await this.prisma.$transaction(async (transaction) => {
        const request = await transaction.makeupRequest.findUnique({
          where: { id },
          select: {
            id: true,
            status: true,
            enrollmentId: true,
            sourceSessionId: true,
            targetSessionId: true,
            enrollment: { select: { studentId: true } },
          },
        });
        if (!request) throw new NotFoundException('Không tìm thấy yêu cầu học bù');
        if (request.status !== MakeupRequestStatus.PENDING) throw new ConflictException('Yêu cầu học bù đã được xử lý');

        if (dto.decision === 'APPROVED') {
          await this.validateCandidate(transaction, {
            enrollmentId: request.enrollmentId,
            sourceSessionId: request.sourceSessionId,
            targetSessionId: request.targetSessionId,
            ignoreRequestId: request.id,
            allowPolicyException: actor.role === UserRole.ADMIN && Boolean(exceptionReason),
            excludeQuota: true,
          });
        }

        const status = dto.decision === 'APPROVED' ? MakeupRequestStatus.APPROVED : MakeupRequestStatus.REJECTED;
        const update = await transaction.makeupRequest.updateMany({
          where: { id, status: MakeupRequestStatus.PENDING },
          data: {
            status,
            decisionNote: note,
            exceptionReason: exceptionReason,
            decidedById: actor.userId,
            decidedAt: new Date(),
          },
        });
        if (update.count !== 1) throw new ConflictException('Yêu cầu học bù vừa được xử lý');
        await transaction.makeupRequestHistory.create({
          data: {
            requestId: request.id,
            actorId: actor.userId,
            action: dto.decision === 'APPROVED' ? MakeupRequestAction.APPROVED : MakeupRequestAction.REJECTED,
            note: exceptionReason ? `${note ? `${note} · ` : ''}Ngoại lệ: ${exceptionReason}` : note,
          },
        });
        return { id: request.id, status, enrollment: request.enrollment };
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if (isPrismaError(error, 'P2034')) throw new ConflictException('Lịch hoặc trạng thái vừa thay đổi. Hãy tải lại yêu cầu.');
      throw error;
    }

    await this.notifyDecision(
      decided.id,
      decided.enrollment.studentId,
      dto.decision === 'APPROVED' ? 'Yêu cầu học bù đã được duyệt' : 'Yêu cầu học bù chưa được duyệt',
      dto.decision === 'APPROVED' ? 'Buổi học bù đã được thêm vào lịch. Điểm danh buổi vắng ban đầu vẫn được giữ nguyên.' : note ?? 'Nhân viên chưa phê duyệt yêu cầu học bù.',
    );
    return { id: decided.id, status: decided.status, decisionNote: note, exceptionReason };
  }

  async recordAttendance(actor: MakeupActor, id: string, dto: RecordMakeupAttendanceDto) {
    if (actor.role !== UserRole.TEACHER) throw new ForbiddenException('Chỉ giáo viên được ghi nhận điểm danh học bù');
    let completed: { id: string; enrollment: { studentId: string } };
    try {
      completed = await this.prisma.$transaction(async (transaction) => {
        const request = await transaction.makeupRequest.findUnique({
          where: { id },
          select: {
            id: true,
            status: true,
            enrollmentId: true,
            sourceSessionId: true,
            targetSessionId: true,
            enrollment: { select: { studentId: true } },
            targetSession: {
              select: {
                sessionDate: true,
                startsAt: true,
                status: true,
                teacherId: true,
                trainingClass: { select: { teacherId: true, startTime: true } },
              },
            },
          },
        });
        if (!request) throw new NotFoundException('Không tìm thấy yêu cầu học bù');
        if (request.status !== MakeupRequestStatus.APPROVED) throw new ConflictException('Chỉ yêu cầu đã duyệt mới được điểm danh');
        if ((request.targetSession.teacherId ?? request.targetSession.trainingClass.teacherId) !== actor.userId) {
          throw new NotFoundException('Không tìm thấy buổi học bù được phân công');
        }
        if (utcDate(request.targetSession.sessionDate) > utcDate(new Date())) {
          throw new BadRequestException('Chưa đến ngày học bù, chưa thể ghi nhận điểm danh');
        }
        const startsAt = scheduledStart(
          request.targetSession.sessionDate,
          request.targetSession.startsAt,
          request.targetSession.trainingClass.startTime,
        );
        if (startsAt && startsAt > new Date()) {
          throw new BadRequestException('Chưa đến giờ bắt đầu buổi học bù, chưa thể ghi nhận điểm danh');
        }
        if (request.targetSession.status === ClassSessionStatus.CANCELLED) {
          throw new ConflictException('Buổi học bù đã bị hủy');
        }

        const sourceRecord = await transaction.attendanceRecord.findUnique({
          where: { sessionId_enrollmentId: { sessionId: request.sourceSessionId, enrollmentId: request.enrollmentId } },
          select: { id: true, status: true, makeupAttendance: { select: { id: true } } },
        });
        if (!sourceRecord || (sourceRecord.status !== AttendanceStatus.ABSENT && sourceRecord.status !== AttendanceStatus.EXCUSED)) {
          throw new ConflictException('Buổi vắng gốc không còn đủ điều kiện học bù');
        }
        if (sourceRecord.makeupAttendance) throw new ConflictException('Buổi vắng này đã có một lượt học bù hoàn tất');

        const update = await transaction.makeupRequest.updateMany({
          where: { id, status: MakeupRequestStatus.APPROVED },
          data: { status: MakeupRequestStatus.COMPLETED },
        });
        if (update.count !== 1) throw new ConflictException('Yêu cầu học bù vừa được hoàn tất ở nơi khác');
        await transaction.makeupAttendance.create({
          data: {
            requestId: request.id,
            sourceAttendanceRecordId: sourceRecord.id,
            enrollmentId: request.enrollmentId,
            targetSessionId: request.targetSessionId,
            status: dto.status as AttendanceStatus,
            recordedById: actor.userId,
          },
        });
        await transaction.makeupRequestHistory.create({
          data: { requestId: id, actorId: actor.userId, action: MakeupRequestAction.COMPLETED, note: dto.status },
        });
        return { id, enrollment: request.enrollment };
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if (isPrismaError(error, 'P2002')) throw new ConflictException('Buổi vắng này đã có một lượt học bù hoàn tất');
      if (isPrismaError(error, 'P2034')) throw new ConflictException('Yêu cầu học bù vừa được xử lý, hãy tải lại lịch');
      throw error;
    }
    await this.notifyDecision(completed.id, completed.enrollment.studentId, 'Buổi học bù đã hoàn thành', `Giáo viên đã ghi nhận ${dto.status === 'PRESENT' ? 'có mặt' : 'đi trễ'} cho buổi học bù.`, NotificationType.MAKEUP_COMPLETED);
    return { id: completed.id, status: MakeupRequestStatus.COMPLETED, attendance: dto.status };
  }

  async history(actor: MakeupActor, id: string) {
    if (actor.role !== UserRole.ADMIN && actor.role !== UserRole.TRAINING_STAFF) {
      throw new ForbiddenException('Không có quyền xem nhật ký yêu cầu học bù');
    }
    const request = await this.prisma.makeupRequest.findUnique({ where: { id }, select: { id: true } });
    if (!request) throw new NotFoundException('Không tìm thấy yêu cầu học bù');
    return this.prisma.makeupRequestHistory.findMany({
      where: { requestId: id },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { action: true, note: true, createdAt: true, actor: { select: { fullName: true, role: true } } },
    });
  }

  private async validateCandidate(
    db: Db,
    input: {
      enrollmentId: string;
      sourceSessionId: string;
      targetSessionId: string;
      ignoreRequestId?: string;
      allowPolicyException: boolean;
      excludeQuota: boolean;
      skipSameClassPriority?: boolean;
    },
  ) {
    const enrollment = await db.enrollment.findUnique({
      where: { id: input.enrollmentId },
      select: {
        id: true,
        studentId: true,
        status: true,
        trainingClassId: true,
        trainingClass: { select: { id: true, courseId: true, endDate: true, status: true } },
      },
    });
    if (!enrollment || enrollment.status !== EnrollmentStatus.CONFIRMED) {
      throw new NotFoundException('Không tìm thấy ghi danh đang học hợp lệ');
    }
    const [source, target] = await Promise.all([
      db.classSession.findUnique({
        where: { id: input.sourceSessionId },
        select: {
          id: true,
          sessionDate: true,
          startsAt: true,
          endsAt: true,
          topic: true,
          status: true,
          trainingClassId: true,
          records: {
            where: { enrollmentId: input.enrollmentId },
            select: { id: true, status: true, makeupAttendance: { select: { id: true } } },
          },
          trainingClass: {
            select: {
              id: true,
              code: true,
              courseId: true,
              endDate: true,
              status: true,
              startTime: true,
              endTime: true,
            },
          },
        },
      }),
      db.classSession.findUnique({
        where: { id: input.targetSessionId },
        select: {
          id: true,
          sessionDate: true,
          startsAt: true,
          endsAt: true,
          topic: true,
          status: true,
          sessionType: true,
          trainingClassId: true,
          teacherId: true,
          trainingClass: {
            select: {
              id: true,
              code: true,
              courseId: true,
              startDate: true,
              endDate: true,
              status: true,
              capacity: true,
              weekday: true,
              startTime: true,
              endTime: true,
              teacherId: true,
            },
          },
        },
      }),
    ]);
    const sourceAttendance = source?.records[0];
    if (!source || source.trainingClassId !== enrollment.trainingClassId
      || source.status !== ClassSessionStatus.COMPLETED
      || !sourceAttendance
      || (sourceAttendance.status !== AttendanceStatus.ABSENT && sourceAttendance.status !== AttendanceStatus.EXCUSED)) {
      throw new ConflictException('Chỉ buổi vắng đã hoàn thành của ghi danh hợp lệ mới được xin học bù');
    }
    if (sourceAttendance.makeupAttendance) throw new ConflictException('Buổi vắng này đã có một lượt học bù hoàn tất');
    const activeRequest = await db.makeupRequest.findFirst({
      where: {
        sourceAttendanceRecordId: sourceAttendance.id,
        status: { in: activeReservationStatuses },
        ...(input.ignoreRequestId ? { id: { not: input.ignoreRequestId } } : {}),
      },
      select: { id: true },
    });
    if (activeRequest) throw new ConflictException('Buổi vắng này đã có yêu cầu học bù đang chờ hoặc đã được duyệt');
    if (!target || source.id === target.id || !allowedTargetStatuses.includes(target.status)
      || !allowedTargetTypes.includes(target.sessionType)
      || terminalClassStatuses.includes(target.trainingClass.status)) {
      throw new ConflictException('Buổi nhận học bù không còn hợp lệ');
    }

    const today = utcDate(new Date());
    const sourceDate = utcDate(source.sessionDate);
    const targetDate = utcDate(target.sessionDate);
    if (sourceDate >= today || sourceDate < addDays(today, -30)) {
      throw new ConflictException('Buổi vắng phải nằm trong 30 ngày gần nhất');
    }
    if (targetDate < today) throw new ConflictException('Buổi học bù đã diễn ra');
    const policyDeadline = addDays(sourceDate, 30);
    const outsidePolicy = targetDate > policyDeadline || targetDate > utcDate(enrollment.trainingClass.endDate);
    if (outsidePolicy && !input.allowPolicyException) {
      throw new ConflictException('Buổi học bù phải hoàn thành trong 30 ngày từ buổi vắng và trước khi khóa học kết thúc');
    }

    if (source.trainingClass.courseId !== target.trainingClass.courseId) {
      throw new ConflictException('Hai lớp không thuộc cùng khóa học nên không đủ điều kiện tương đương');
    }
    const sourceTopic = normalizeTopic(source.topic);
    if (!sourceTopic || sourceTopic !== normalizeTopic(target.topic)) {
      throw new ConflictException('Nội dung buổi học không trùng khớp; không thể xác nhận tương đương tự động');
    }
    const sourceInterval = sessionInterval({ ...source, trainingClass: source.trainingClass });
    const targetInterval = sessionInterval({ ...target, trainingClass: target.trainingClass });
    if (!sourceInterval || !targetInterval
      || sourceInterval.ends - sourceInterval.starts !== targetInterval.ends - targetInterval.starts) {
      throw new ConflictException('Thời lượng hai buổi học không khớp hoặc chưa được cấu hình');
    }

    if (!input.excludeQuota) {
      const recentCount = await db.makeupRequest.count({
        where: {
          enrollmentId: enrollment.id,
          status: { in: quotaStatuses },
          createdAt: { gte: addDays(new Date(), -30) },
        },
      });
      if (recentCount >= 2) throw new ConflictException('Mỗi học viên được tối đa 2 lượt học bù trong 30 ngày');
    } else {
      const otherRecentCount = await db.makeupRequest.count({
        where: {
          enrollmentId: enrollment.id,
          id: { not: input.ignoreRequestId },
          status: { in: quotaStatuses },
          createdAt: { gte: addDays(new Date(), -30) },
        },
      });
      if (otherRecentCount >= 2 && !input.allowPolicyException) {
        throw new ConflictException('Học viên đã dùng hết hạn mức 2 lượt học bù trong 30 ngày');
      }
    }

    const alreadyEnrolledInTarget = await db.enrollment.findFirst({
      where: { studentId: enrollment.studentId, trainingClassId: target.trainingClassId, status: EnrollmentStatus.CONFIRMED },
      select: { id: true },
    });
    const [confirmedCount, reservedCount] = await Promise.all([
      db.enrollment.count({ where: { trainingClassId: target.trainingClassId, status: EnrollmentStatus.CONFIRMED } }),
      db.makeupRequest.count({
        where: {
          targetSessionId: target.id,
          status: { in: activeReservationStatuses },
          ...(input.ignoreRequestId ? { id: { not: input.ignoreRequestId } } : {}),
        },
      }),
    ]);
    const additionalSeat = alreadyEnrolledInTarget ? 0 : 1;
    if (confirmedCount + reservedCount + additionalSeat > target.trainingClass.capacity) {
      throw new ConflictException('Buổi học bù đã hết chỗ');
    }

    await this.assertNoScheduleConflict(db, {
      studentId: enrollment.studentId,
      targetSessionId: target.id,
      targetClassId: target.trainingClassId,
      targetDate,
      targetInterval,
      ignoreRequestId: input.ignoreRequestId,
    });
    if (source.trainingClassId !== target.trainingClassId && !input.skipSameClassPriority) {
      const sameClassTargets = await db.classSession.findMany({
        where: {
          trainingClassId: source.trainingClassId,
          id: { not: source.id },
          sessionDate: { gte: today, lte: policyDeadline },
          status: { in: allowedTargetStatuses },
          sessionType: { in: allowedTargetTypes },
        },
        select: { id: true },
        take: 100,
      });
      for (const sameClassTarget of sameClassTargets) {
        try {
          await this.validateCandidate(db, {
            ...input,
            targetSessionId: sameClassTarget.id,
            excludeQuota: true,
            skipSameClassPriority: true,
          });
          throw new ConflictException('Có buổi học bù hợp lệ trong lớp hiện tại; hãy ưu tiên buổi đó');
        } catch (error) {
          if (error instanceof ConflictException && error.message.includes('ưu tiên buổi đó')) throw error;
          // A same-class candidate that fails capacity, equivalence, deadline, or conflict checks is not suitable.
        }
      }
    }
    return { studentId: enrollment.studentId, source, target };
  }

  private async assertNoScheduleConflict(
    db: Db,
    input: {
      studentId: string;
      targetSessionId: string;
      targetClassId: string;
      targetDate: Date;
      targetInterval: { starts: number; ends: number };
      ignoreRequestId?: string;
    },
  ) {
    const rawDay = input.targetDate.getUTCDay();
    const weekday = rawDay === 0 ? 7 : rawDay;
    const enrollments = await db.enrollment.findMany({
      where: {
        studentId: input.studentId,
        status: EnrollmentStatus.CONFIRMED,
        trainingClass: { status: { notIn: terminalClassStatuses } },
      },
      select: {
        trainingClassId: true,
        trainingClass: { select: { weekday: true, startTime: true, endTime: true } },
      },
    });
    const otherClassIds = [...new Set(enrollments
      .map(({ trainingClassId }) => trainingClassId)
      .filter((classId) => classId !== input.targetClassId))];
    for (const enrollment of enrollments) {
      if (enrollment.trainingClassId === input.targetClassId || enrollment.trainingClass.weekday !== weekday) continue;
      const starts = minutesFromTime(enrollment.trainingClass.startTime);
      const ends = minutesFromTime(enrollment.trainingClass.endTime);
      if (starts !== null && ends !== null && intervalsOverlap(input.targetInterval, { starts, ends })) {
        throw new ConflictException('Lịch học bù trùng với lịch định kỳ của học viên');
      }
    }

    if (!otherClassIds.length) return;
    const otherSessions = await db.classSession.findMany({
      where: {
        trainingClassId: { in: otherClassIds },
        sessionDate: input.targetDate,
        status: { in: allowedTargetStatuses },
      },
      select: {
        id: true,
        startsAt: true,
        endsAt: true,
        trainingClass: { select: { startTime: true, endTime: true } },
      },
    });
    for (const session of otherSessions) {
      const interval = sessionInterval({ ...session, trainingClass: session.trainingClass });
      if (interval && intervalsOverlap(input.targetInterval, interval)) {
        throw new ConflictException('Lịch học bù trùng với một buổi học khác của học viên');
      }
    }
    const otherMakeups = await db.makeupRequest.findMany({
      where: {
        enrollment: { studentId: input.studentId },
        targetSession: { sessionDate: input.targetDate, status: { in: allowedTargetStatuses } },
        status: MakeupRequestStatus.APPROVED,
        ...(input.ignoreRequestId ? { id: { not: input.ignoreRequestId } } : {}),
      },
      select: {
        targetSession: {
          select: { startsAt: true, endsAt: true, trainingClass: { select: { startTime: true, endTime: true } } },
        },
      },
    });
    if (otherMakeups.some(({ targetSession }) => {
      const interval = sessionInterval({ ...targetSession, trainingClass: targetSession.trainingClass });
      return interval && intervalsOverlap(input.targetInterval, interval);
    })) throw new ConflictException('Lịch học bù trùng với một yêu cầu đã được duyệt');
  }

  private async expireStaleRequests(where: Prisma.MakeupRequestWhereInput) {
    const pending = await this.prisma.makeupRequest.findMany({
      where: { ...where, status: MakeupRequestStatus.PENDING },
      select: {
        id: true,
        sourceSession: { select: { sessionDate: true } },
        targetSession: { select: { sessionDate: true } },
      },
      take: 500,
    });
    const today = utcDate(new Date());
    const expired = pending.filter(({ sourceSession, targetSession }) =>
      utcDate(targetSession.sessionDate) < today || addDays(utcDate(sourceSession.sessionDate), 30) < today);
    if (!expired.length) return;
    await this.prisma.$transaction(async (transaction) => {
      for (const request of expired) {
        const result = await transaction.makeupRequest.updateMany({
          where: { id: request.id, status: MakeupRequestStatus.PENDING },
          data: { status: MakeupRequestStatus.EXPIRED },
        });
        if (result.count) {
          await transaction.makeupRequestHistory.create({
            data: { requestId: request.id, action: MakeupRequestAction.EXPIRED, note: 'Buổi học hoặc thời hạn học bù đã qua.' },
          });
        }
      }
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  private async notifyDecision(
    requestId: string,
    studentId: string,
    title: string,
    message: string,
    type: NotificationType = NotificationType.MAKEUP_DECIDED,
  ) {
    await this.notifications.notifyStudentAndParents(studentId, {
      type,
      sourceType: NotificationSource.MAKEUP_REQUEST,
      sourceId: requestId,
      dedupeKey: `makeup:${requestId}:decision:${title.toLowerCase().replace(/\s+/g, '-')}:v1`,
      title,
      message,
      hrefByRole: {
        [UserRole.STUDENT]: '#student-makeup-requests',
        [UserRole.PARENT]: '#parent-makeup-requests',
      },
    });
  }

  private requestSelect(includeHistory: boolean) {
    return {
      id: true,
      status: true,
      reason: true,
      decisionNote: true,
      exceptionReason: true,
      createdAt: true,
      decidedAt: true,
      requester: { select: { fullName: true, role: true } },
      enrollment: { select: { id: true, student: { select: { id: true, fullName: true } } } },
      sourceSession: {
        select: {
          id: true,
          sessionDate: true,
          topic: true,
          trainingClass: { select: { code: true, name: true, course: { select: { name: true } } } },
        },
      },
      sourceAttendanceRecord: { select: { status: true } },
      targetSession: {
        select: {
          id: true,
          sessionDate: true,
          topic: true,
          startsAt: true,
          endsAt: true,
          trainingClass: { select: { code: true, name: true, startTime: true, endTime: true, roomName: true, course: { select: { name: true } } } },
        },
      },
      attendance: {
        select: {
          status: true,
          recordedAt: true,
          sourceAttendanceRecord: { select: { status: true } },
        },
      },
      ...(includeHistory ? { history: { orderBy: { createdAt: 'asc' as const }, select: { action: true, note: true, createdAt: true } } } : {}),
    } as const;
  }

  private async getStudentIds(actor: MakeupActor) {
    if (actor.role === UserRole.STUDENT) return [actor.userId];
    if (actor.role !== UserRole.PARENT) throw new ForbiddenException('Vai trò hiện tại không được truy cập học bù cá nhân');
    const links = await this.prisma.parentStudent.findMany({
      where: { parentId: actor.userId },
      select: { studentId: true },
    });
    return links.map(({ studentId }) => studentId);
  }

  private async assertActorOwnsStudent(actor: MakeupActor, studentId: string) {
    if (actor.role === UserRole.STUDENT && actor.userId !== studentId) {
      throw new NotFoundException('Không tìm thấy ghi danh đang học hợp lệ');
    }
    if (actor.role === UserRole.PARENT) {
      const link = await this.prisma.parentStudent.findUnique({
        where: { parentId_studentId: { parentId: actor.userId, studentId } },
        select: { studentId: true },
      });
      if (!link) throw new NotFoundException('Không tìm thấy ghi danh đang học hợp lệ');
    }
  }

  private assertLearner(actor: MakeupActor) {
    if (actor.role !== UserRole.STUDENT && actor.role !== UserRole.PARENT) {
      throw new ForbiddenException('Chỉ học viên hoặc phụ huynh được gửi và xem yêu cầu học bù cá nhân');
    }
  }

  private assertManager(actor: MakeupActor) {
    if (actor.role !== UserRole.ADMIN && actor.role !== UserRole.TRAINING_STAFF) {
      throw new ForbiddenException('Chỉ ADMIN hoặc nhân viên đào tạo được xử lý yêu cầu học bù');
    }
  }
}

function isPrismaError(error: unknown, code: string): error is { code: string } {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === code;
}
