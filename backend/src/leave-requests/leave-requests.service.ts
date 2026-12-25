import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AttendanceStatus,
  EnrollmentStatus,
  LeaveRequestStatus,
  NotificationSource,
  NotificationType,
  TrainingClassStatus,
  UserRole,
} from '../generated/prisma/enums';
import { Prisma } from '../generated/prisma/client';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateLeaveRequestDto } from './dto/create-leave-request.dto';
import { DecideLeaveRequestDto } from './dto/decide-leave-request.dto';
import { LeaveRequestsQueryDto } from './dto/leave-requests-query.dto';

export type LeaveRequestActor = { userId: string; role: UserRole };

const excludedClassStatuses = [TrainingClassStatus.CANCELLED, TrainingClassStatus.COMPLETED];

function utcToday() {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

function addUtcDays(date: Date, days: number) {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

@Injectable()
export class LeaveRequestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  async listAvailableSessions(actor: LeaveRequestActor) {
    const studentIds = await this.getStudentIds(actor);
    if (studentIds.length === 0) return [];

    const enrollments = await this.prisma.enrollment.findMany({
      where: {
        studentId: { in: studentIds },
        status: EnrollmentStatus.CONFIRMED,
        trainingClass: { status: { notIn: excludedClassStatuses } },
      },
      select: {
        id: true,
        studentId: true,
        trainingClassId: true,
        student: { select: { fullName: true } },
      },
    });
    if (enrollments.length === 0) return [];

    const enrollmentIds = enrollments.map(({ id }) => id);
    const sessions = await this.prisma.classSession.findMany({
      where: {
        trainingClassId: { in: [...new Set(enrollments.map(({ trainingClassId }) => trainingClassId))] },
        sessionDate: { gte: utcToday(), lte: addUtcDays(utcToday(), 90) },
        trainingClass: { status: { notIn: excludedClassStatuses } },
      },
      orderBy: [{ sessionDate: 'asc' }, { id: 'asc' }],
      take: 500,
      select: {
        id: true,
        sessionDate: true,
        topic: true,
        trainingClass: {
          select: {
            id: true,
            code: true,
            name: true,
            startTime: true,
            endTime: true,
            roomName: true,
            course: { select: { name: true } },
          },
        },
        records: {
          where: { enrollmentId: { in: enrollmentIds } },
          select: { enrollmentId: true, status: true },
        },
        leaveRequests: {
          where: { enrollmentId: { in: enrollmentIds } },
          select: { enrollmentId: true },
        },
      },
    });

    const enrolledByClass = new Map<string, typeof enrollments>();
    for (const enrollment of enrollments) {
      const group = enrolledByClass.get(enrollment.trainingClassId) ?? [];
      group.push(enrollment);
      enrolledByClass.set(enrollment.trainingClassId, group);
    }

    return sessions.flatMap((session) => {
      const existingRequestIds = new Set(session.leaveRequests.map(({ enrollmentId }) => enrollmentId));
      const records = new Map(session.records.map(({ enrollmentId, status }) => [enrollmentId, status]));
      return (enrolledByClass.get(session.trainingClass.id) ?? [])
        .filter(({ id }) => !existingRequestIds.has(id))
        .filter(({ id }) => records.get(id) !== AttendanceStatus.PRESENT && records.get(id) !== AttendanceStatus.LATE)
        .map((enrollment) => ({
          sessionId: session.id,
          enrollmentId: enrollment.id,
          sessionDate: session.sessionDate,
          topic: session.topic,
          student: { id: enrollment.studentId, fullName: enrollment.student.fullName },
          trainingClass: session.trainingClass,
        }));
    });
  }

  async listMine(actor: LeaveRequestActor) {
    const studentIds = await this.getStudentIds(actor);
    if (studentIds.length === 0) return [];

    return this.prisma.leaveRequest.findMany({
      where: { enrollment: { studentId: { in: studentIds } } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 200,
      select: {
        id: true,
        reason: true,
        status: true,
        decisionNote: true,
        decidedAt: true,
        createdAt: true,
        requester: { select: { fullName: true, role: true } },
        enrollment: {
          select: {
            student: { select: { id: true, fullName: true } },
          },
        },
        session: {
          select: {
            id: true,
            sessionDate: true,
            topic: true,
            trainingClass: {
              select: {
                code: true,
                name: true,
                course: { select: { name: true } },
              },
            },
          },
        },
      },
    });
  }

  async listPending(query: LeaveRequestsQueryDto) {
    const pageSize = query.pageSize ?? 20;
    const [total, items] = await this.prisma.$transaction([
      this.prisma.leaveRequest.count({ where: { status: LeaveRequestStatus.PENDING } }),
      this.prisma.leaveRequest.findMany({
        where: { status: LeaveRequestStatus.PENDING },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        skip: ((query.page ?? 1) - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          reason: true,
          status: true,
          createdAt: true,
          requester: { select: { fullName: true, role: true } },
          enrollment: { select: { student: { select: { id: true, fullName: true } } } },
          session: {
            select: {
              sessionDate: true,
              topic: true,
              trainingClass: {
                select: { code: true, name: true, course: { select: { name: true } } },
              },
            },
          },
        },
      }),
    ]);
    const totalPages = Math.ceil(total / pageSize);
    return { items, total, page: query.page ?? 1, pageSize, totalPages };
  }

  async create(actor: LeaveRequestActor, dto: CreateLeaveRequestDto) {
    if (actor.role !== UserRole.STUDENT && actor.role !== UserRole.PARENT) {
      throw new ForbiddenException('Vai trò hiện tại không được gửi đơn nghỉ học');
    }
    const reason = dto.reason.trim();
    if (reason.length < 3) throw new BadRequestException('Lý do nghỉ học cần ít nhất 3 ký tự');

    const enrollment = await this.prisma.enrollment.findFirst({
      where: { id: dto.enrollmentId, status: EnrollmentStatus.CONFIRMED },
      select: { id: true, studentId: true, trainingClassId: true },
    });
    if (!enrollment) throw new NotFoundException('Không tìm thấy ghi danh đã xác nhận');

    if (actor.role === UserRole.STUDENT && enrollment.studentId !== actor.userId) {
      throw new NotFoundException('Không tìm thấy ghi danh đã xác nhận');
    }
    if (actor.role === UserRole.PARENT) {
      const link = await this.prisma.parentStudent.findUnique({
        where: { parentId_studentId: { parentId: actor.userId, studentId: enrollment.studentId } },
        select: { studentId: true },
      });
      if (!link) throw new NotFoundException('Không tìm thấy ghi danh đã xác nhận');
    }

    const session = await this.prisma.classSession.findUnique({
      where: { id: dto.sessionId },
      select: {
        id: true,
        sessionDate: true,
        trainingClassId: true,
        trainingClass: { select: { code: true, name: true, status: true } },
      },
    });
    if (!session || session.trainingClassId !== enrollment.trainingClassId) {
      throw new NotFoundException('Không tìm thấy buổi học trong lớp đã ghi danh');
    }
    if (session.sessionDate < utcToday()) {
      throw new BadRequestException('Chỉ có thể xin nghỉ cho buổi học từ hôm nay trở đi');
    }
    if (session.trainingClass.status === TrainingClassStatus.CANCELLED || session.trainingClass.status === TrainingClassStatus.COMPLETED) {
      throw new ConflictException('Lớp học đã kết thúc hoặc bị hủy');
    }

    const attendance = await this.prisma.attendanceRecord.findUnique({
      where: { sessionId_enrollmentId: { sessionId: session.id, enrollmentId: enrollment.id } },
      select: { status: true },
    });
    if (attendance?.status === AttendanceStatus.PRESENT || attendance?.status === AttendanceStatus.LATE) {
      throw new ConflictException('Điểm danh đã ghi nhận học viên tham dự buổi này');
    }

    try {
      const leaveRequest = await this.prisma.leaveRequest.create({
        data: {
          sessionId: session.id,
          enrollmentId: enrollment.id,
          requesterId: actor.userId,
          reason,
        },
        select: { id: true, status: true, reason: true, createdAt: true },
      });
      await this.notifications.notifyRoles([UserRole.ADMIN, UserRole.TRAINING_STAFF], {
        type: NotificationType.LEAVE_REQUESTED,
        sourceType: NotificationSource.LEAVE_REQUEST,
        sourceId: leaveRequest.id,
        dedupeKey: `leave-request:${leaveRequest.id}:requested:v1`,
        title: 'Có đơn xin nghỉ học mới',
        message: `${session.trainingClass.code} · ${session.sessionDate.toLocaleDateString('vi-VN')}`,
        hrefByRole: {
          [UserRole.ADMIN]: '#staff-leave-requests',
          [UserRole.TRAINING_STAFF]: '#staff-leave-requests',
        },
      });
      return leaveRequest;
    } catch (error) {
      if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002') {
        throw new ConflictException('Buổi học này đã có đơn nghỉ được lưu, hãy kiểm tra lịch sử đơn');
      }
      throw error;
    }
  }

  async decide(actor: LeaveRequestActor, id: string, dto: DecideLeaveRequestDto) {
    if (actor.role !== UserRole.ADMIN && actor.role !== UserRole.TRAINING_STAFF) {
      throw new ForbiddenException('Vai trò hiện tại không được duyệt đơn nghỉ học');
    }
    const decisionNote = dto.decisionNote?.trim() || null;

    let decided: {
      id: string;
      status: LeaveRequestStatus;
      decisionNote: string | null;
      decidedAt: Date | null;
      enrollment: { studentId: string };
    };
    try {
      decided = await this.prisma.$transaction(async (transaction) => {
      const request = await transaction.leaveRequest.findUnique({
        where: { id },
        select: {
          id: true,
          status: true,
          sessionId: true,
          enrollmentId: true,
          enrollment: { select: { studentId: true } },
        },
      });
      if (!request) throw new NotFoundException('Không tìm thấy đơn xin nghỉ học');
      if (request.status !== LeaveRequestStatus.PENDING) {
        throw new ConflictException('Đơn xin nghỉ đã được xử lý');
      }

      if (dto.decision === LeaveRequestStatus.APPROVED) {
        const attendance = await transaction.attendanceRecord.findUnique({
          where: { sessionId_enrollmentId: { sessionId: request.sessionId, enrollmentId: request.enrollmentId } },
          select: { status: true },
        });
        if (attendance?.status === AttendanceStatus.PRESENT || attendance?.status === AttendanceStatus.LATE) {
          throw new ConflictException('Không thể duyệt nghỉ có phép vì điểm danh đã ghi nhận tham dự');
        }
      }

      const update = await transaction.leaveRequest.updateMany({
        where: { id, status: LeaveRequestStatus.PENDING },
        data: {
          status: dto.decision,
          decisionNote,
          decidedById: actor.userId,
          decidedAt: new Date(),
        },
      });
      if (update.count !== 1) throw new ConflictException('Đơn xin nghỉ đã được xử lý');

      if (dto.decision === LeaveRequestStatus.APPROVED) {
        await transaction.attendanceRecord.upsert({
          where: { sessionId_enrollmentId: { sessionId: request.sessionId, enrollmentId: request.enrollmentId } },
          create: { sessionId: request.sessionId, enrollmentId: request.enrollmentId, status: AttendanceStatus.EXCUSED },
          update: { status: AttendanceStatus.EXCUSED },
        });
      }

      return transaction.leaveRequest.findUniqueOrThrow({
        where: { id },
        select: { id: true, status: true, decisionNote: true, decidedAt: true, enrollment: { select: { studentId: true } } },
      });
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2034') {
        throw new ConflictException('Dữ liệu điểm danh vừa thay đổi. Hãy tải lại đơn và thử lại.');
      }
      throw error;
    }

    const approved = dto.decision === LeaveRequestStatus.APPROVED;
    await this.notifications.notifyStudentAndParents(decided.enrollment.studentId, {
      type: approved ? NotificationType.LEAVE_APPROVED : NotificationType.LEAVE_REJECTED,
      sourceType: NotificationSource.LEAVE_REQUEST,
      sourceId: decided.id,
      dedupeKey: `leave-request:${decided.id}:${dto.decision.toLowerCase()}:v1`,
      title: approved ? 'Đơn xin nghỉ học đã được duyệt' : 'Đơn xin nghỉ học chưa được duyệt',
      message: approved
        ? 'Buổi học đã được ghi nhận nghỉ có phép.'
        : decisionNote ?? 'Nhân viên chưa phê duyệt đơn nghỉ học.',
      hrefByRole: {
        [UserRole.STUDENT]: '#student-leave-requests',
        [UserRole.PARENT]: '#parent-leave-requests',
      },
    });

    return { id: decided.id, status: decided.status, decisionNote: decided.decisionNote, decidedAt: decided.decidedAt };
  }

  async remove(actor: LeaveRequestActor, id: string) {
    const studentIds = await this.getStudentIds(actor);
    const leaveRequest = await this.prisma.leaveRequest.findFirst({
      where: { id, enrollment: { studentId: { in: studentIds } } },
      select: { id: true, status: true },
    });
    if (!leaveRequest) throw new NotFoundException('Không tìm thấy đơn xin nghỉ học');
    if (leaveRequest.status !== LeaveRequestStatus.PENDING) {
      throw new ConflictException('Chỉ có thể xóa đơn xin nghỉ đang ở trạng thái chờ duyệt.');
    }
    await this.prisma.leaveRequest.delete({ where: { id: leaveRequest.id } });
    return { id: leaveRequest.id, deleted: true };
  }

  private async getStudentIds(actor: LeaveRequestActor) {
    if (actor.role === UserRole.STUDENT) return [actor.userId];
    if (actor.role !== UserRole.PARENT) {
      throw new ForbiddenException('Vai trò hiện tại không được truy cập đơn nghỉ học cá nhân');
    }
    const links = await this.prisma.parentStudent.findMany({
      where: { parentId: actor.userId },
      select: { studentId: true },
    });
    return links.map(({ studentId }) => studentId);
  }
}
