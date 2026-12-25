import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import {
  AttendanceStatus,
  ClassSessionChangeAction,
  ClassSessionStatus,
  ClassSessionType,
  EnrollmentStatus,
  NotificationSource,
  NotificationType,
  SessionChangeRequestStatus,
  SessionChangeRequestType,
  TrainingClassStatus,
  UserRole,
} from '../generated/prisma/enums';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { ClassSessionsQueryDto } from './dto/class-sessions-query.dto';
import { CreateManagedClassSessionDto } from './dto/create-class-session.dto';
import { CreateSessionChangeRequestDto } from './dto/create-session-change-request.dto';
import { DecideSessionChangeRequestDto } from './dto/decide-session-change-request.dto';
import { UpdateClassSessionDto } from './dto/update-class-session.dto';

export interface ClassSessionActor {
  userId: string;
  role: UserRole;
}

const sessionInclude = {
  trainingClass: {
    select: {
      id: true,
      code: true,
      name: true,
      courseId: true,
      startDate: true,
      endDate: true,
      weekday: true,
      startTime: true,
      endTime: true,
      roomName: true,
      roomId: true,
      teacherId: true,
      status: true,
      course: { select: { id: true, code: true, name: true, level: true } },
      teacher: { select: { id: true, fullName: true } },
      room: { select: { id: true, code: true, name: true } },
    },
  },
  teacher: { select: { id: true, fullName: true } },
  room: { select: { id: true, code: true, name: true } },
  records: {
    select: {
      enrollmentId: true,
      status: true,
      enrollment: { select: { studentId: true } },
    },
  },
} satisfies Prisma.ClassSessionInclude;

const calendarSelect = {
  id: true,
  sessionDate: true,
  recurrenceDate: true,
  startsAt: true,
  endsAt: true,
  topic: true,
  status: true,
  sessionType: true,
  teacher: { select: { id: true, fullName: true } },
  room: { select: { id: true, code: true, name: true } },
  trainingClass: {
    select: {
      id: true,
      code: true,
      name: true,
      status: true,
      startTime: true,
      endTime: true,
      roomName: true,
      teacherId: true,
      teacher: { select: { id: true, fullName: true } },
      room: { select: { id: true, code: true, name: true } },
      course: { select: { name: true } },
    },
  },
} satisfies Prisma.ClassSessionSelect;

type SessionWithRelations = Prisma.ClassSessionGetPayload<{ include: typeof sessionInclude }>;

@Injectable()
export class ClassSessionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  async listCalendar(actor: ClassSessionActor, query: ClassSessionsQueryDto) {
    const { from, to } = this.parseRange(query);
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 100;
    const scope: Prisma.ClassSessionWhereInput[] = [
      {
        OR: [
          { sessionDate: { gte: from, lte: to } },
          { recurrenceDate: { gte: from, lte: to } },
        ],
      },
      { trainingClass: { status: { not: TrainingClassStatus.CANCELLED } } },
    ];

    let parentStudentIds: string[] = [];
    if (actor.role === UserRole.TEACHER) {
      scope.push({
        OR: [
          { teacherId: actor.userId },
          { AND: [{ teacherId: null }, { trainingClass: { teacherId: actor.userId } }] },
        ],
      });
    } else if (actor.role === UserRole.STUDENT) {
      scope.push({
        trainingClass: {
          enrollments: {
            some: { studentId: actor.userId, status: EnrollmentStatus.CONFIRMED },
          },
        },
      });
    } else if (actor.role === UserRole.PARENT) {
      const links = await this.prisma.parentStudent.findMany({
        where: { parentId: actor.userId },
        select: { studentId: true },
      });
      parentStudentIds = links.map(({ studentId }) => studentId);
      if (parentStudentIds.length === 0) {
        return { items: [], total: 0, page: 1, pageSize, totalPages: 0 };
      }
      scope.push({
        trainingClass: {
          enrollments: {
            some: { studentId: { in: parentStudentIds }, status: EnrollmentStatus.CONFIRMED },
          },
        },
      });
    }

    const where: Prisma.ClassSessionWhereInput = { AND: scope };
    const select = {
      ...calendarSelect,
      records: {
        ...(actor.role === UserRole.PARENT && {
          where: {
            enrollment: {
              studentId: { in: parentStudentIds },
              status: EnrollmentStatus.CONFIRMED,
            },
          },
        }),
        select: {
          status: true,
          enrollment: { select: { studentId: true } },
        },
      },
    } satisfies Prisma.ClassSessionSelect;
    const [total, items] = await this.prisma.$transaction([
      this.prisma.classSession.count({ where }),
      this.prisma.classSession.findMany({
        where,
        orderBy: [{ sessionDate: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        select,
      }),
    ]);

    const normalizedItems = items.map((item) => {
      const { records, ...session } = item;
      const normalized: Record<string, unknown> = {
        ...session,
        teacher: session.teacher ?? session.trainingClass.teacher,
        room: session.room ?? session.trainingClass.room,
      };
      if (actor.role === UserRole.ADMIN || actor.role === UserRole.TRAINING_STAFF) {
        const statuses = (records ?? []) as { status: AttendanceStatus | null }[];
        normalized.attendance = {
          total: statuses.length,
          present: statuses.filter(({ status }) => status === AttendanceStatus.PRESENT).length,
          late: statuses.filter(({ status }) => status === AttendanceStatus.LATE).length,
          absent: statuses.filter(({ status }) => status === AttendanceStatus.ABSENT).length,
          excused: statuses.filter(({ status }) => status === AttendanceStatus.EXCUSED).length,
          unmarked: statuses.filter(({ status }) => status === null).length,
        };
      } else if (actor.role === UserRole.PARENT) {
        normalized.studentIds = [...new Set(
          (records ?? []).map((record) => record.enrollment.studentId),
        )];
      }
      return normalized;
    });

    return {
      items: normalizedItems,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  async listManaged(query: ClassSessionsQueryDto) {
    const { from, to } = this.parseRange(query);
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 100;
    const where: Prisma.ClassSessionWhereInput = {
      sessionDate: { gte: from, lte: to },
      trainingClass: { status: { not: TrainingClassStatus.CANCELLED } },
    };
    const [total, sessions] = await this.prisma.$transaction([
      this.prisma.classSession.count({ where }),
      this.prisma.classSession.findMany({
        where,
        orderBy: [{ sessionDate: 'asc' }, { startsAt: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: sessionInclude,
      }),
    ]);

    return {
      items: sessions.map((session) => this.toManagedSession(session)),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  async create(actor: ClassSessionActor, dto: CreateManagedClassSessionDto) {
    this.assertManager(actor);
    const sessionDate = this.parseDate(dto.sessionDate);
    const dateKey = dto.sessionDate;
    const sessionType = dto.sessionType ?? ClassSessionType.REGULAR;

    const result = await this.withSerializableRetry(async (transaction) => {
      const trainingClass = await transaction.trainingClass.findUnique({
        where: { id: dto.trainingClassId },
        select: {
          id: true,
          startDate: true,
          endDate: true,
          weekday: true,
          startTime: true,
          endTime: true,
          teacherId: true,
          roomId: true,
          roomName: true,
          capacity: true,
          status: true,
        },
      });
      if (!trainingClass) throw new NotFoundException('Không tìm thấy lớp học');
      this.assertClassCanReceiveSession(trainingClass, dateKey);

      if (
        sessionType === ClassSessionType.REGULAR &&
        trainingClass.weekday !== null &&
        this.toWeekday(sessionDate) !== trainingClass.weekday
      ) {
        throw new BadRequestException('Ngày buổi học không khớp với lịch tuần của lớp');
      }

      const startTime = dto.startTime ?? trainingClass.startTime ?? undefined;
      const endTime = dto.endTime ?? trainingClass.endTime ?? undefined;
      if (sessionType !== ClassSessionType.REGULAR && (!startTime || !endTime)) {
        throw new BadRequestException('Buổi bổ sung cần có giờ bắt đầu và kết thúc');
      }
      const interval = startTime && endTime
        ? this.makeInterval(dateKey, startTime, endTime)
        : null;

      const duplicate = await transaction.classSession.findFirst({
        where: { trainingClassId: trainingClass.id, sessionDate },
        select: { id: true },
      });
      if (duplicate) throw new ConflictException('Lớp đã có buổi học vào ngày này');

      const teacherId = dto.teacherId ?? trainingClass.teacherId;
      const roomId = dto.roomId ?? trainingClass.roomId;
      await this.validateResources(transaction, teacherId, roomId, trainingClass.capacity);
      if (interval) {
        await this.assertNoConflict(transaction, {
          trainingClassId: trainingClass.id,
          sessionDate,
          startsAt: interval.startsAt,
          endsAt: interval.endsAt,
          teacherId,
          roomId,
          roomName: roomId ? null : trainingClass.roomName,
        });
      }

      const enrollments = await transaction.enrollment.findMany({
        where: {
          trainingClassId: trainingClass.id,
          status: EnrollmentStatus.CONFIRMED,
        },
        select: { id: true },
      });
      if (enrollments.length === 0) {
        throw new BadRequestException('Cần có học viên đã xác nhận trước khi tạo buổi học');
      }

      const created = await transaction.classSession.create({
        data: {
          trainingClassId: trainingClass.id,
          sessionDate,
          recurrenceDate: sessionType === ClassSessionType.REGULAR ? sessionDate : null,
          startsAt: interval?.startsAt ?? null,
          endsAt: interval?.endsAt ?? null,
          topic: dto.topic?.trim() || null,
          sessionType,
          status: ClassSessionStatus.SCHEDULED,
          teacherId: dto.teacherId ?? null,
          roomId: dto.roomId ?? null,
          createdById: actor.userId,
          records: { create: enrollments.map(({ id }) => ({ enrollmentId: id })) },
        },
        include: sessionInclude,
      });
      const change = await transaction.classSessionChange.create({
        data: {
          sessionId: created.id,
          actorId: actor.userId,
          action: ClassSessionChangeAction.CREATED,
          reason: 'Tạo buổi học thực tế',
          afterState: this.snapshot(created),
        },
        select: { id: true },
      });
      return { session: created, changeId: change.id };
    });
    await this.notifySessionChange(result.session, result.changeId, ClassSessionChangeAction.CREATED);
    return this.toManagedSession(result.session);
  }

  async update(
    actor: ClassSessionActor,
    sessionId: string,
    dto: UpdateClassSessionDto,
    isAdminAdjustment = false,
  ) {
    if (isAdminAdjustment) {
      if (actor.role !== UserRole.ADMIN) throw new ForbiddenException('Chỉ ADMIN được điều chỉnh lịch sử buổi học');
    } else {
      this.assertManager(actor);
    }

    const result = await this.withSerializableRetry((transaction) =>
      this.updateInTransaction(transaction, actor, sessionId, dto, isAdminAdjustment),
    );
    await this.notifySessionChange(result.session, result.changeId, result.action);
    return this.toManagedSession(result.session);
  }

  async history(actor: ClassSessionActor, sessionId: string) {
    this.assertManager(actor);
    const session = await this.prisma.classSession.findUnique({
      where: { id: sessionId },
      select: { id: true },
    });
    if (!session) throw new NotFoundException('Không tìm thấy buổi học');
    return this.prisma.classSessionChange.findMany({
      where: { sessionId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: {
        id: true,
        action: true,
        reason: true,
        beforeState: true,
        afterState: true,
        createdAt: true,
        actor: { select: { id: true, fullName: true, role: true } },
      },
    });
  }

  async listMyRequests(actor: ClassSessionActor) {
    if (actor.role !== UserRole.TEACHER) throw new ForbiddenException();
    return this.prisma.sessionChangeRequest.findMany({
      where: { requesterId: actor.userId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 100,
      include: {
        session: {
          select: {
            id: true,
            sessionDate: true,
            startsAt: true,
            endsAt: true,
            status: true,
            topic: true,
            trainingClass: { select: { code: true, name: true } },
          },
        },
        decidedBy: { select: { fullName: true } },
      },
    });
  }

  async listPendingRequests(actor: ClassSessionActor) {
    this.assertManager(actor);
    return this.prisma.sessionChangeRequest.findMany({
      where: { status: SessionChangeRequestStatus.PENDING },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: 200,
      include: {
        requester: { select: { id: true, fullName: true, email: true } },
        session: {
          select: {
            id: true,
            sessionDate: true,
            startsAt: true,
            endsAt: true,
            topic: true,
            status: true,
            trainingClass: { select: { id: true, code: true, name: true } },
          },
        },
      },
    });
  }

  async createChangeRequest(
    actor: ClassSessionActor,
    sessionId: string,
    dto: CreateSessionChangeRequestDto,
  ) {
    if (actor.role !== UserRole.TEACHER) throw new ForbiddenException();
    if (dto.type === SessionChangeRequestType.RESCHEDULE) {
      if (!dto.proposedDate || !dto.proposedStartTime || !dto.proposedEndTime) {
        throw new BadRequestException('Đề xuất đổi lịch cần ngày, giờ bắt đầu và giờ kết thúc');
      }
      this.makeInterval(dto.proposedDate, dto.proposedStartTime, dto.proposedEndTime);
    } else if (dto.proposedDate || dto.proposedStartTime || dto.proposedEndTime) {
      throw new BadRequestException('Chỉ yêu cầu đổi lịch mới nhận thời gian đề xuất');
    }

    const request = await this.withSerializableRetry(async (transaction) => {
      const session = await transaction.classSession.findUnique({
        where: { id: sessionId },
        include: {
          trainingClass: { select: { id: true, teacherId: true, status: true } },
          records: { select: { status: true } },
        },
      });
      if (!session) throw new NotFoundException('Không tìm thấy buổi học');
      const effectiveTeacherId = session.teacherId ?? session.trainingClass.teacherId;
      if (effectiveTeacherId !== actor.userId) {
        throw new NotFoundException('Không tìm thấy buổi học');
      }
      if (session.trainingClass.status === TrainingClassStatus.CANCELLED ||
          session.status === ClassSessionStatus.CANCELLED ||
          session.status === ClassSessionStatus.COMPLETED) {
        throw new ConflictException('Không thể đề xuất thay đổi cho buổi học đã kết thúc hoặc bị hủy');
      }
      if (session.records.some(({ status }) => status !== null)) {
        throw new ConflictException('Không thể thay đổi buổi đã có dữ liệu điểm danh');
      }
      const pending = await transaction.sessionChangeRequest.findFirst({
        where: { sessionId, status: SessionChangeRequestStatus.PENDING },
        select: { id: true },
      });
      if (pending) throw new ConflictException('Buổi học đã có yêu cầu thay đổi đang chờ xử lý');

      return transaction.sessionChangeRequest.create({
        data: {
          sessionId,
          requesterId: actor.userId,
          type: dto.type,
          reason: dto.reason.trim(),
          proposedDate: dto.proposedDate ? this.parseDate(dto.proposedDate) : null,
          proposedStartTime: dto.proposedStartTime ?? null,
          proposedEndTime: dto.proposedEndTime ?? null,
        },
        include: {
          session: { select: { trainingClass: { select: { code: true, name: true } } } },
        },
      });
    });

    await this.notifications.notifyRoles([UserRole.ADMIN, UserRole.TRAINING_STAFF], {
      type: NotificationType.SESSION_CHANGE_REQUESTED,
      sourceType: NotificationSource.SESSION_CHANGE_REQUEST,
      sourceId: request.id,
      dedupeKey: `session-change:${request.id}:requested`,
      title: 'Có đề xuất thay đổi buổi học',
      message: `${request.session.trainingClass.code} · ${request.session.trainingClass.name}: ${dto.reason.trim()}`,
      hrefByRole: {
        [UserRole.ADMIN]: '#session-operations',
        [UserRole.TRAINING_STAFF]: '#session-operations',
      },
    });
    return request;
  }

  async decideChangeRequest(
    actor: ClassSessionActor,
    requestId: string,
    dto: DecideSessionChangeRequestDto,
  ) {
    this.assertManager(actor);
    const result = await this.withSerializableRetry(async (transaction) => {
      const request = await transaction.sessionChangeRequest.findUnique({
        where: { id: requestId },
        include: {
          session: {
            include: {
              trainingClass: {
                select: {
                  id: true, code: true, name: true, startDate: true, endDate: true,
                  weekday: true, startTime: true, endTime: true, teacherId: true,
                  roomId: true, roomName: true, status: true,
                },
              },
              records: { select: { status: true, enrollmentId: true, enrollment: { select: { studentId: true } } } },
            },
          },
        },
      });
      if (!request) throw new NotFoundException('Không tìm thấy yêu cầu thay đổi');
      if (request.status !== SessionChangeRequestStatus.PENDING) {
        throw new ConflictException('Yêu cầu đã được xử lý');
      }

      let session: SessionWithRelations | null = null;
      let changeId: string | null = null;
      let action: ClassSessionChangeAction | null = null;
      if (dto.decision === SessionChangeRequestStatus.APPROVED) {
        if (request.type === SessionChangeRequestType.RESCHEDULE) {
          if (!request.proposedDate || !request.proposedStartTime || !request.proposedEndTime) {
            throw new ConflictException('Yêu cầu đổi lịch thiếu thông tin thời gian');
          }
          const dateKey = this.toDateKey(request.proposedDate);
          const updateDto: UpdateClassSessionDto = {
            reason: `Đã duyệt đề xuất giáo viên: ${request.reason}`.slice(0, 500),
            sessionDate: dateKey,
            startTime: request.proposedStartTime,
            endTime: request.proposedEndTime,
            status: ClassSessionStatus.RESCHEDULED,
          };
          const updated = await this.updateInTransaction(transaction, actor, request.sessionId, updateDto, false);
          session = updated.session;
          changeId = updated.changeId;
          action = updated.action;
        } else {
          const status = request.type === SessionChangeRequestType.CANCEL
            ? ClassSessionStatus.CANCELLED
            : ClassSessionStatus.POSTPONED;
          const updated = await this.updateInTransaction(transaction, actor, request.sessionId, {
            reason: `Đã duyệt báo cáo giáo viên: ${request.reason}`.slice(0, 500),
            status,
          }, false);
          session = updated.session;
          changeId = updated.changeId;
          action = updated.action;
        }
      }

      const changed = await transaction.sessionChangeRequest.updateMany({
        where: { id: requestId, status: SessionChangeRequestStatus.PENDING },
        data: {
          status: dto.decision,
          decisionNote: dto.decisionNote?.trim() || null,
          decidedById: actor.userId,
          decidedAt: new Date(),
        },
      });
      if (changed.count !== 1) throw new ConflictException('Yêu cầu đã được xử lý đồng thời');
      return { request, session, changeId, action };
    });

    if (result.session && result.changeId && result.action) {
      await this.notifySessionChange(result.session, result.changeId, result.action);
    }
    await this.notifications.notifyUsers([result.request.requesterId], {
      type: NotificationType.SESSION_CHANGE_DECIDED,
      sourceType: NotificationSource.SESSION_CHANGE_REQUEST,
      sourceId: result.request.id,
      dedupeKey: `session-change:${result.request.id}:${dto.decision.toLowerCase()}`,
      title: dto.decision === SessionChangeRequestStatus.APPROVED
        ? 'Đề xuất buổi học đã được duyệt'
        : 'Đề xuất buổi học đã bị từ chối',
      message: dto.decisionNote?.trim() || 'Trung tâm đã xử lý đề xuất của bạn.',
      hrefByRole: { [UserRole.TEACHER]: '#teacher-session-requests' },
    });
    return {
      id: result.request.id,
      status: dto.decision,
      decisionNote: dto.decisionNote?.trim() || null,
      decidedAt: new Date(),
    };
  }

  private async updateInTransaction(
    transaction: Prisma.TransactionClient,
    actor: ClassSessionActor,
    sessionId: string,
    dto: UpdateClassSessionDto,
    isAdminAdjustment: boolean,
  ) {
    const session = await transaction.classSession.findUnique({
      where: { id: sessionId },
      include: sessionInclude,
    });
    if (!session) throw new NotFoundException('Không tìm thấy buổi học');

    const markedRecords = session.records.filter(({ status }) => status !== null);
    if (!isAdminAdjustment && (markedRecords.length > 0 || session.status === ClassSessionStatus.COMPLETED)) {
      throw new ConflictException('Buổi đã có điểm danh; chỉ ADMIN mới được điều chỉnh có ghi lý do');
    }
    if (!isAdminAdjustment && session.status === ClassSessionStatus.CANCELLED) {
      throw new ConflictException('Buổi đã hủy không thể mở lại');
    }

    const dateKey = dto.sessionDate ?? this.toDateKey(session.sessionDate);
    const sessionDate = this.parseDate(dateKey);
    const timeChanged = dto.startTime !== undefined || dto.endTime !== undefined;
    if (timeChanged && (!dto.startTime || !dto.endTime)) {
      throw new BadRequestException('Cần nhập cả giờ bắt đầu và giờ kết thúc');
    }
    const oldStartTime = session.startsAt
      ? this.toLocalTime(session.startsAt)
      : session.trainingClass.startTime ?? undefined;
    const oldEndTime = session.endsAt
      ? this.toLocalTime(session.endsAt)
      : session.trainingClass.endTime ?? undefined;
    const startTime = dto.startTime ?? oldStartTime;
    const endTime = dto.endTime ?? oldEndTime;
    const scheduleChanged = dateKey !== this.toDateKey(session.sessionDate) ||
      (timeChanged && (dto.startTime !== oldStartTime || dto.endTime !== oldEndTime));
    const interval = startTime && endTime ? this.makeInterval(dateKey, startTime, endTime) : null;

    this.assertClassCanReceiveSession(session.trainingClass, dateKey, isAdminAdjustment);
    if (interval && scheduleChanged) {
      const duplicate = await transaction.classSession.findFirst({
        where: {
          trainingClassId: session.trainingClassId,
          sessionDate,
          id: { not: session.id },
        },
        select: { id: true },
      });
      if (duplicate) throw new ConflictException('Lớp đã có buổi học vào ngày này');
    }

    const teacherId = Object.prototype.hasOwnProperty.call(dto, 'teacherId')
      ? dto.teacherId ?? null
      : session.teacherId;
    const roomId = Object.prototype.hasOwnProperty.call(dto, 'roomId')
      ? dto.roomId ?? null
      : session.roomId;
    const classCapacityRow = await transaction.trainingClass.findUnique({
      where: { id: session.trainingClassId },
      select: { capacity: true },
    });
    await this.validateResources(transaction, teacherId, roomId, classCapacityRow?.capacity);

    if (interval && (scheduleChanged || teacherId !== session.teacherId || roomId !== session.roomId)) {
      const effectiveTeacher = teacherId ?? session.trainingClass.teacherId;
      const effectiveRoom = roomId ?? session.trainingClass.roomId;
      const roomName = effectiveRoom === session.trainingClass.roomId
        ? session.trainingClass.roomName
        : null;
      await this.assertNoConflict(transaction, {
        trainingClassId: session.trainingClassId,
        excludeSessionId: session.id,
        sessionDate,
        startsAt: interval.startsAt,
        endsAt: interval.endsAt,
        teacherId: effectiveTeacher,
        roomId: effectiveRoom,
        roomName,
      });
    }

    const nextStatus = dto.status ?? (scheduleChanged ? ClassSessionStatus.RESCHEDULED : session.status);
    if (nextStatus === ClassSessionStatus.COMPLETED && session.records.some(({ status }) => status === null)) {
      throw new ConflictException('Chỉ hoàn thành buổi học sau khi đã ghi nhận toàn bộ điểm danh');
    }
    if (session.status === ClassSessionStatus.COMPLETED && !isAdminAdjustment && nextStatus !== session.status) {
      throw new ConflictException('Buổi đã hoàn thành không thể đổi trạng thái');
    }
    const action = isAdminAdjustment
      ? ClassSessionChangeAction.ADMIN_ADJUSTMENT
      : nextStatus === ClassSessionStatus.CANCELLED
        ? ClassSessionChangeAction.CANCELLED
        : nextStatus === ClassSessionStatus.POSTPONED
          ? ClassSessionChangeAction.POSTPONED
          : nextStatus === ClassSessionStatus.COMPLETED
            ? ClassSessionChangeAction.COMPLETED
            : scheduleChanged
              ? ClassSessionChangeAction.RESCHEDULED
              : ClassSessionChangeAction.UPDATED;
    const beforeState = this.snapshot(session);
    const updated = await transaction.classSession.update({
      where: { id: session.id },
      data: {
        sessionDate,
        ...(session.recurrenceDate === null && scheduleChanged && {
          recurrenceDate: session.sessionDate,
        }),
        ...(interval && { startsAt: interval.startsAt, endsAt: interval.endsAt }),
        ...(dto.topic !== undefined && { topic: dto.topic?.trim() || null }),
        ...(dto.sessionType !== undefined && { sessionType: dto.sessionType }),
        ...(Object.prototype.hasOwnProperty.call(dto, 'teacherId') && { teacherId }),
        ...(Object.prototype.hasOwnProperty.call(dto, 'roomId') && { roomId }),
        status: nextStatus,
      },
      include: sessionInclude,
    });
    const change = await transaction.classSessionChange.create({
      data: {
        sessionId: session.id,
        actorId: actor.userId,
        action,
        reason: dto.reason.trim(),
        beforeState,
        afterState: this.snapshot(updated),
      },
      select: { id: true },
    });
    return { session: updated, changeId: change.id, action };
  }

  private async assertNoConflict(
    transaction: Prisma.TransactionClient,
    candidate: {
      trainingClassId: string;
      excludeSessionId?: string;
      sessionDate: Date;
      startsAt: Date;
      endsAt: Date;
      teacherId: string | null;
      roomId: string | null;
      roomName: string | null;
    },
  ) {
    const dayKey = this.toDateKey(candidate.sessionDate);
    const classes = await transaction.trainingClass.findMany({
      where: {
        id: { not: candidate.trainingClassId },
        status: { not: TrainingClassStatus.CANCELLED },
        startDate: { lte: candidate.sessionDate },
        endDate: { gte: candidate.sessionDate },
      },
      select: {
        id: true,
        code: true,
        name: true,
        weekday: true,
        startTime: true,
        endTime: true,
        teacherId: true,
        roomId: true,
        roomName: true,
        classSessions: {
          where: { sessionDate: candidate.sessionDate },
          select: { id: true, status: true, startsAt: true, endsAt: true, teacherId: true, roomId: true },
        },
      },
    });

    for (const trainingClass of classes) {
      const occurrences = trainingClass.classSessions.length > 0
        ? trainingClass.classSessions
          .filter((session) => session.id !== candidate.excludeSessionId)
          .filter((session) => session.status !== ClassSessionStatus.CANCELLED &&
            session.status !== ClassSessionStatus.POSTPONED && session.status !== ClassSessionStatus.COMPLETED)
        : this.toWeekday(candidate.sessionDate) === trainingClass.weekday
          ? [null]
          : [];
      for (const session of occurrences) {
        const start = session?.startsAt ?? (trainingClass.startTime
          ? this.combineDateAndTime(dayKey, trainingClass.startTime)
          : null);
        const end = session?.endsAt ?? (trainingClass.endTime
          ? this.combineDateAndTime(dayKey, trainingClass.endTime)
          : null);
        if (!start || !end || start >= candidate.endsAt || candidate.startsAt >= end) continue;
        const teacherId = session?.teacherId ?? trainingClass.teacherId;
        const roomId = session?.roomId ?? trainingClass.roomId;
        const roomName = trainingClass.roomName?.trim().toLocaleLowerCase('vi') ?? '';
        const candidateRoomName = candidate.roomName?.trim().toLocaleLowerCase('vi') ?? '';
        const sameTeacher = candidate.teacherId !== null && candidate.teacherId === teacherId;
        const sameRoom = (candidate.roomId !== null && candidate.roomId === roomId) ||
          (candidateRoomName !== '' && candidateRoomName === roomName);
        if (sameTeacher || sameRoom) {
          const reason = sameTeacher && sameRoom
            ? 'giáo viên và phòng học bị trùng'
            : sameTeacher ? 'giáo viên bị trùng' : 'phòng học bị trùng';
          throw new ConflictException(
            `Lịch bị xung đột với lớp ${trainingClass.code} (${trainingClass.name}): ${reason}`,
          );
        }
      }
    }
  }

  private async validateResources(
    transaction: Prisma.TransactionClient,
    teacherId: string | null,
    roomId: string | null,
    requiredCapacity?: number,
  ) {
    if (teacherId) {
      const teacher = await transaction.user.findFirst({
        where: { id: teacherId, role: UserRole.TEACHER, isActive: true },
        select: { id: true },
      });
      if (!teacher) throw new BadRequestException('Giáo viên không tồn tại hoặc đã ngừng hoạt động');
    }
    if (roomId) {
      const room = await transaction.room.findFirst({
        where: { id: roomId, isActive: true },
        select: { id: true, name: true, capacity: true },
      });
      if (!room) throw new BadRequestException('Phòng học không tồn tại hoặc đã ngừng hoạt động');
      if (requiredCapacity !== undefined && room.capacity < requiredCapacity) {
        throw new BadRequestException(
          `Sức chứa phòng ${room.name} (${room.capacity} chỗ) nhỏ hơn sĩ số lớp (${requiredCapacity} học viên)`,
        );
      }
    }
  }

  private async notifySessionChange(
    session: SessionWithRelations,
    changeId: string,
    action: ClassSessionChangeAction,
  ) {
    const studentIds = [...new Set(session.records.map(({ enrollment }) => enrollment.studentId))];
    const relatedUsers = [
      ...studentIds,
      session.teacherId,
      session.trainingClass.teacherId,
    ].filter((id): id is string => Boolean(id));
    const cancelled = action === ClassSessionChangeAction.CANCELLED ||
      session.status === ClassSessionStatus.CANCELLED;
    const event = {
      type: cancelled ? NotificationType.CLASS_SESSION_CANCELLED : NotificationType.CLASS_SESSION_UPDATED,
      sourceType: NotificationSource.CLASS_SESSION,
      sourceId: session.id,
      dedupeKey: `class-session:${session.id}:${changeId}`,
      title: cancelled ? 'Buổi học đã bị hủy' : 'Lịch buổi học đã thay đổi',
      message: `${session.trainingClass.code} · ${session.trainingClass.name}: ${this.toDateKey(session.sessionDate)}.`,
      hrefByRole: {
        [UserRole.ADMIN]: '#session-operations',
        [UserRole.TRAINING_STAFF]: '#session-operations',
        [UserRole.TEACHER]: '#teacher-session-requests',
        [UserRole.STUDENT]: '#schedule-calendar',
        [UserRole.PARENT]: '#schedule-calendar',
      },
    };
    await Promise.all([
      this.notifications.notifyUsers(relatedUsers, event),
      this.notifications.notifyRoles([UserRole.ADMIN, UserRole.TRAINING_STAFF], event),
      ...studentIds.map((studentId) => this.notifications.notifyStudentAndParents(studentId, event)),
    ]);
  }

  private toManagedSession(session: SessionWithRelations) {
    return {
      ...session,
      attendance: {
        total: session.records.length,
        present: session.records.filter(({ status }) => status === AttendanceStatus.PRESENT).length,
        late: session.records.filter(({ status }) => status === AttendanceStatus.LATE).length,
        absent: session.records.filter(({ status }) => status === AttendanceStatus.ABSENT).length,
        excused: session.records.filter(({ status }) => status === AttendanceStatus.EXCUSED).length,
        unmarked: session.records.filter(({ status }) => status === null).length,
      },
      records: undefined,
      effectiveTeacher: session.teacher ?? session.trainingClass.teacher,
      effectiveRoom: session.room ?? session.trainingClass.room,
    };
  }

  private snapshot(session: Pick<SessionWithRelations,
    'sessionDate' | 'recurrenceDate' | 'startsAt' | 'endsAt' | 'topic' | 'status' | 'sessionType' | 'teacherId' | 'roomId'>) {
    return {
      sessionDate: this.toDateKey(session.sessionDate),
      recurrenceDate: session.recurrenceDate ? this.toDateKey(session.recurrenceDate) : null,
      startsAt: session.startsAt?.toISOString() ?? null,
      endsAt: session.endsAt?.toISOString() ?? null,
      topic: session.topic,
      status: session.status,
      sessionType: session.sessionType,
      teacherId: session.teacherId,
      roomId: session.roomId,
    } as Prisma.InputJsonValue;
  }

  private parseRange(query: ClassSessionsQueryDto) {
    const from = this.parseDate(query.from);
    const to = this.parseDate(query.to);
    if (from > to) throw new BadRequestException('Ngày bắt đầu phải trước ngày kết thúc');
    const days = Math.floor((to.getTime() - from.getTime()) / 86_400_000) + 1;
    if (days > 62) throw new BadRequestException('Khoảng ngày không được vượt quá 62 ngày');
    return { from, to };
  }

  private assertManager(actor: ClassSessionActor) {
    if (actor.role !== UserRole.ADMIN && actor.role !== UserRole.TRAINING_STAFF) {
      throw new ForbiddenException('Chỉ nhân viên đào tạo được quản lý lịch buổi học');
    }
  }

  private assertClassCanReceiveSession(
    trainingClass: { startDate: Date; endDate: Date; status: TrainingClassStatus },
    dateKey: string,
    adminAdjustment = false,
  ) {
    if (trainingClass.status === TrainingClassStatus.CANCELLED ||
      trainingClass.status === TrainingClassStatus.COMPLETED) {
      throw new ConflictException('Không thể lên lịch cho lớp đã kết thúc hoặc bị hủy');
    }
    if (!adminAdjustment && (dateKey < this.toDateKey(trainingClass.startDate) ||
      dateKey > this.toDateKey(trainingClass.endDate))) {
      throw new BadRequestException('Ngày buổi học phải nằm trong thời gian diễn ra lớp');
    }
  }

  private makeInterval(dateKey: string, startTime: string, endTime: string) {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime) ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(endTime) || startTime >= endTime) {
      throw new BadRequestException('Khung giờ buổi học không hợp lệ');
    }
    return {
      startsAt: this.combineDateAndTime(dateKey, startTime),
      endsAt: this.combineDateAndTime(dateKey, endTime),
    };
  }

  private combineDateAndTime(dateKey: string, time: string) {
    return new Date(`${dateKey}T${time}:00+07:00`);
  }

  private toLocalTime(value: Date) {
    const local = new Date(value.getTime() + 7 * 60 * 60 * 1000);
    return `${String(local.getUTCHours()).padStart(2, '0')}:${String(local.getUTCMinutes()).padStart(2, '0')}`;
  }

  private parseDate(value: string): Date {
    const date = new Date(`${value}T00:00:00.000Z`);
    if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
      throw new BadRequestException('Ngày buổi học không hợp lệ');
    }
    return date;
  }

  private toDateKey(value: Date) {
    return value.toISOString().slice(0, 10);
  }

  private toWeekday(value: Date) {
    const day = value.getUTCDay();
    return day === 0 ? 7 : day;
  }

  async remove(actor: ClassSessionActor, id: string) {
    this.assertManager(actor);
    return this.withSerializableRetry(async (transaction) => {
      const session = await transaction.classSession.findUnique({
        where: { id },
        select: {
          id: true,
          _count: {
            select: {
              leaveRequests: true,
              makeupRequestsAsSource: true,
              makeupRequestsAsTarget: true,
              makeupAttendances: true,
            },
          },
        },
      });
      if (!session) throw new NotFoundException('Không tìm thấy buổi học');
      const markedAttendance = await transaction.attendanceRecord.count({
        where: { sessionId: id, status: { not: null } },
      });
      const linked =
        markedAttendance +
        session._count.leaveRequests +
        session._count.makeupRequestsAsSource +
        session._count.makeupRequestsAsTarget +
        session._count.makeupAttendances;
      if (linked > 0) {
        throw new ConflictException(
          'Không thể xóa buổi học đã có điểm danh hoặc đơn nghỉ/học bù. Hãy chuyển trạng thái sang Đã hủy để bảo toàn lịch sử.',
        );
      }
      await transaction.sessionChangeRequest.deleteMany({ where: { sessionId: id } });
      await transaction.classSessionChange.deleteMany({ where: { sessionId: id } });
      await transaction.classSession.delete({ where: { id } });
      return { id, deleted: true };
    });
  }

  private async withSerializableRetry<T>(operation: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      try {
        return await this.prisma.$transaction(operation, {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        });
      } catch (error) {
        const code = typeof error === 'object' && error !== null && 'code' in error
          ? String(error.code)
          : '';
        if (code === 'P2002') throw new ConflictException('Yêu cầu hoặc lịch buổi học vừa được tạo đồng thời');
        if (code !== 'P2034') throw error;
        if (attempt === 3) throw new ConflictException('Lịch vừa thay đổi đồng thời. Hãy tải lại và thử lại.');
      }
    }
    throw new ConflictException('Không thể lưu thay đổi lịch buổi học');
  }
}
