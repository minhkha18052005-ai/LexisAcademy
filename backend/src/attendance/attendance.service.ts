import { randomBytes } from 'node:crypto';
import * as QRCode from 'qrcode';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import {
  AttendanceStatus,
  ClassSessionStatus,
  ClassSessionType,
  EnrollmentStatus,
  NotificationSource,
  NotificationType,
  TrainingClassStatus,
  UserRole,
} from '../generated/prisma/enums';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateClassSessionDto } from './dto/create-class-session.dto';
import { SaveAttendanceRecordsDto } from './dto/attendance-record.dto';
import { ManagedSessionsQueryDto } from './dto/managed-sessions-query.dto';

interface AttendanceActor {
  userId: string;
  role: UserRole;
}

const sessionInclude = {
  records: {
    orderBy: { createdAt: 'asc' as const },
    include: {
      enrollment: {
        select: {
          id: true,
          student: { select: { id: true, fullName: true, email: true } },
        },
      },
    },
  },
};

@Injectable()
export class AttendanceService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly notifications?: NotificationsService,
  ) {}

  async listManagedSessions(query: ManagedSessionsQueryDto) {
    const from = this.parseDate(query.from);
    const to = this.parseDate(query.to);
    if (from > to) {
      throw new BadRequestException('Ngày bắt đầu phải trước ngày kết thúc');
    }

    const visibleDays = Math.floor((to.getTime() - from.getTime()) / 86_400_000) + 1;
    if (visibleDays > 62) {
      throw new BadRequestException('Khoảng ngày không được vượt quá 62 ngày');
    }

    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 100;
    const where = {
      sessionDate: { gte: from, lte: to },
      trainingClass: { status: { not: TrainingClassStatus.CANCELLED } },
    };
    const [total, sessions] = await this.prisma.$transaction([
      this.prisma.classSession.count({ where }),
      this.prisma.classSession.findMany({
        where,
        orderBy: [{ sessionDate: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          sessionDate: true,
          topic: true,
          trainingClass: {
            select: {
              id: true,
              code: true,
              name: true,
              status: true,
              startTime: true,
              endTime: true,
              roomName: true,
              room: { select: { name: true } },
              teacher: { select: { fullName: true } },
              course: { select: { name: true } },
            },
          },
          records: { select: { status: true } },
        },
      }),
    ]);

    const items = sessions.map(({ records, ...session }) => ({
      ...session,
      attendance: {
        total: records.length,
        present: records.filter(({ status }) => status === AttendanceStatus.PRESENT).length,
        late: records.filter(({ status }) => status === AttendanceStatus.LATE).length,
        absent: records.filter(({ status }) => status === AttendanceStatus.ABSENT).length,
        excused: records.filter(({ status }) => status === AttendanceStatus.EXCUSED).length,
        unmarked: records.filter(({ status }) => status === null).length,
      },
    }));

    return {
      items,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  listMyAttendance(studentId: string) {
    return this.prisma.attendanceRecord.findMany({
      where: { enrollment: { studentId } },
      orderBy: [
        { session: { sessionDate: 'desc' } },
        { createdAt: 'desc' },
      ],
      select: {
        id: true,
        status: true,
        session: {
          select: {
            id: true,
            sessionDate: true,
            topic: true,
            trainingClass: {
              select: {
                id: true,
                code: true,
                name: true,
                course: { select: { code: true, name: true } },
              },
            },
          },
        },
      },
    });
  }

  async listClassAttendanceWarnings(classId: string, actor: AttendanceActor) {
    await this.ensureClassAccess(classId, actor);

    const enrollments = await this.prisma.enrollment.findMany({
      where: {
        trainingClassId: classId,
        status: EnrollmentStatus.CONFIRMED,
      },
      select: {
        id: true,
        student: { select: { fullName: true } },
        attendanceRecords: {
          where: {
            status: { not: null },
            session: {
              is: {
                sessionDate: { lte: new Date() },
                sessionType: ClassSessionType.REGULAR,
                status: {
                  notIn: [
                    ClassSessionStatus.CANCELLED,
                    ClassSessionStatus.POSTPONED,
                  ],
                },
              },
            },
          },
          select: { status: true },
        },
      },
    });

    const thresholdPercent = 20;
    const minMarkedSessions = 3;
    const items = enrollments.flatMap((enrollment) => {
      const markedSessions = enrollment.attendanceRecords.length;
      const absentCount = enrollment.attendanceRecords.filter(
        ({ status }) => status === AttendanceStatus.ABSENT,
      ).length;
      const absentRatePercent = markedSessions
        ? Math.round((absentCount / markedSessions) * 100)
        : 0;

      if (
        markedSessions < minMarkedSessions ||
        absentRatePercent <= thresholdPercent
      ) {
        return [];
      }

      return [{
        enrollmentId: enrollment.id,
        studentName: enrollment.student.fullName,
        markedSessions,
        absentCount,
        absentRatePercent,
      }];
    });

    return { thresholdPercent, minMarkedSessions, items };
  }

  async listClassSessions(classId: string, actor: AttendanceActor) {
    const expiredIds = await this.prisma.classSession.findMany({
      where: {
        trainingClassId: classId,
        checkInStatus: 'OPEN',
        checkInExpiresAt: { lt: new Date() },
      },
      select: { id: true },
    });
    for (const { id } of expiredIds) {
      await this.finalizeCheckInSession(id);
    }

    return this.withSerializableRetry(async (transaction) => {
      await this.ensureClassAccess(classId, actor, transaction);

      return transaction.classSession.findMany({
        where: { trainingClassId: classId },
        orderBy: [{ sessionDate: 'desc' }, { createdAt: 'desc' }],
        include: sessionInclude,
      });
    });
  }

  async createClassSession(
    classId: string,
    actor: AttendanceActor,
    dto: CreateClassSessionDto,
  ) {
    const sessionDate = this.parseDate(dto.sessionDate);
    const sessionDay = dto.sessionDate;

    for (let attempt = 1; attempt <= 3; attempt += 1) {
      try {
        return await this.prisma.$transaction(
          async (transaction) => {
            const trainingClass = await this.ensureClassAccess(
              classId,
              actor,
              transaction,
            );

            if (
              sessionDay < this.toDateOnly(trainingClass.startDate) ||
              sessionDay > this.toDateOnly(trainingClass.endDate)
            ) {
              throw new BadRequestException(
                'Ngày buổi học phải nằm trong thời gian diễn ra lớp',
              );
            }

            const existingSession = await transaction.classSession.findFirst({
              where: { trainingClassId: classId, sessionDate },
              select: { id: true },
            });
            if (existingSession) {
              throw new ConflictException('Lớp đã có buổi học vào ngày này');
            }

            const enrollments = await transaction.enrollment.findMany({
              where: {
                trainingClassId: classId,
                status: EnrollmentStatus.CONFIRMED,
              },
              select: { id: true },
            });

            if (enrollments.length === 0) {
              throw new BadRequestException(
                'Lớp chưa có học viên được xác nhận để điểm danh',
              );
            }

            return transaction.classSession.create({
              data: {
                trainingClassId: classId,
                sessionDate,
                topic: dto.topic?.trim() || null,
                createdById: actor.userId,
                records: {
                  create: enrollments.map(({ id }) => ({ enrollmentId: id })),
                },
              },
              include: sessionInclude,
            });
          },
          { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
        );
      } catch (error) {
        if (this.hasPrismaCode(error, 'P2002')) {
          throw new ConflictException('Lớp đã có buổi học vào ngày này');
        }

        if (!this.hasPrismaCode(error, 'P2034')) {
          throw error;
        }

        if (attempt === 3) {
          throw new ConflictException(
            'Buổi học đang được tạo đồng thời. Vui lòng tải lại và thử lại.',
          );
        }
      }
    }

    throw new ConflictException('Không thể tạo buổi học. Vui lòng thử lại.');
  }

  async saveSessionAttendance(
    sessionId: string,
    actor: AttendanceActor,
    dto: SaveAttendanceRecordsDto,
  ) {
    await this.autoCloseIfExpired(sessionId);

    const result = await this.withSerializableRetry(async (transaction) => {
      const session = await transaction.classSession.findUnique({
        where: { id: sessionId },
        select: {
          id: true,
          checkInStatus: true,
          trainingClass: { select: { id: true, teacherId: true } },
          records: { select: { enrollmentId: true, status: true } },
        },
      });

      if (!session) {
        throw new NotFoundException('Không tìm thấy buổi học');
      }

      this.assertClassAccess(session.trainingClass, actor);

      if (session.checkInStatus === 'OPEN') {
        throw new ConflictException(
          'Phiên điểm danh QR/Mã đang mở. Hãy đóng & chốt phiên trước khi lưu điểm danh hàng loạt, hoặc cập nhật đơn lẻ từng học viên.',
        );
      }

      const expectedEnrollmentIds = new Set(
        session.records.map(({ enrollmentId }) => enrollmentId),
      );
      const submittedEnrollmentIds = dto.records.map(
        ({ enrollmentId }) => enrollmentId,
      );
      const submittedUniqueIds = new Set(submittedEnrollmentIds);

      if (
        submittedUniqueIds.size !== submittedEnrollmentIds.length ||
        submittedEnrollmentIds.some((id) => !expectedEnrollmentIds.has(id))
      ) {
        throw new BadRequestException(
          'Danh sách học viên điểm danh không hợp lệ hoặc bị trùng lặp',
        );
      }

      const priorStatus = new Map(
        session.records.map(({ enrollmentId, status }) => [enrollmentId, status]),
      );

      for (const { enrollmentId, status } of dto.records) {
        const nextStatus = status ?? null;
        if (priorStatus.get(enrollmentId) === nextStatus) continue;
        await transaction.attendanceRecord.update({
          where: {
            sessionId_enrollmentId: { sessionId, enrollmentId },
          },
          data: { status: nextStatus },
        });
      }

      const updated = await transaction.classSession.findUnique({
        where: { id: sessionId },
        include: sessionInclude,
      });
      return {
        updated,
        changes: dto.records.filter(({ enrollmentId, status }) => {
          const nextStatus = status ?? null;
          return nextStatus !== null && priorStatus.get(enrollmentId) !== nextStatus;
        }),
      };
    });
    if (result.updated) {
      const recordsByEnrollment = new Map(
        result.updated.records.map((record) => [record.enrollmentId, record]),
      );
      await Promise.all(result.changes.map(async ({ enrollmentId }) => {
        const record = recordsByEnrollment.get(enrollmentId);
        if (!record) return;
        const studentId = record.enrollment.student.id;
        const changedAt = record.updatedAt.toISOString();
        await this.notifications?.notifyStudentAndParents(studentId, {
          type: NotificationType.ATTENDANCE_UPDATED,
          sourceType: NotificationSource.ATTENDANCE,
          sourceId: record.id,
          dedupeKey: `attendance:${record.id}:${changedAt}`,
          title: 'Điểm danh vừa được cập nhật',
          message: 'Giáo viên đã cập nhật trạng thái điểm danh của buổi học.',
          hrefByRole: {
            [UserRole.STUDENT]: '#student-attendance',
            [UserRole.PARENT]: '#parent-attendance',
          },
        });
      }));
    }
    return result.updated;
  }

  private async ensureClassAccess(
    classId: string,
    actor: AttendanceActor,
    database: Pick<Prisma.TransactionClient, 'trainingClass'> = this.prisma,
  ) {
    const trainingClass = await database.trainingClass.findUnique({
      where: { id: classId },
      select: {
        id: true,
        teacherId: true,
        startDate: true,
        endDate: true,
        weekday: true,
      },
    });

    if (!trainingClass) {
      throw new NotFoundException('Không tìm thấy lớp học');
    }

    this.assertClassAccess(trainingClass, actor);
    return trainingClass;
  }

  private async withSerializableRetry<T>(
    operation: (transaction: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      try {
        return await this.prisma.$transaction(operation, {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        });
      } catch (error) {
        if (!this.hasPrismaCode(error, 'P2034')) throw error;

        if (attempt === 3) {
          throw new ConflictException(
            'Quyền phân công hoặc buổi học vừa thay đổi đồng thời. Vui lòng tải lại và thử lại.',
          );
        }
      }
    }

    throw new ConflictException('Không thể lưu điểm danh. Vui lòng thử lại.');
  }

  private assertClassAccess(
    trainingClass: { id: string; teacherId: string | null },
    actor: AttendanceActor,
  ) {
    if (
      actor.role === UserRole.TEACHER &&
      trainingClass.teacherId !== actor.userId
    ) {
      throw new NotFoundException('Không tìm thấy lớp học');
    }
  }

  private parseDate(value: string): Date {
    const date = new Date(`${value}T00:00:00.000Z`);
    if (
      Number.isNaN(date.getTime()) ||
      date.toISOString().slice(0, 10) !== value
    ) {
      throw new BadRequestException('Ngày buổi học không hợp lệ');
    }
    return date;
  }

  private toDateOnly(value: Date): string {
    return value.toISOString().slice(0, 10);
  }

  private toWeekday(value: Date): number {
    const weekday = value.getUTCDay();
    return weekday === 0 ? 7 : weekday;
  }

  async updateSingleRecord(
    sessionId: string,
    enrollmentId: string,
    actor: AttendanceActor,
    status?: AttendanceStatus | null,
  ) {
    const nextStatus = status ?? null;
    const updated = await this.withSerializableRetry(async (transaction) => {
      const session = await transaction.classSession.findUnique({
        where: { id: sessionId },
        select: {
          id: true,
          trainingClass: { select: { id: true, teacherId: true } },
        },
      });
      if (!session) {
        throw new NotFoundException('Không tìm thấy buổi học');
      }
      this.assertClassAccess(session.trainingClass, actor);

      const enrollment = await transaction.enrollment.findFirst({
        where: {
          id: enrollmentId,
          trainingClassId: session.trainingClass.id,
        },
        select: { id: true },
      });
      if (!enrollment) {
        throw new NotFoundException('Không tìm thấy học viên trong buổi học này');
      }

      await transaction.attendanceRecord.upsert({
        where: { sessionId_enrollmentId: { sessionId, enrollmentId } },
        update: { status: nextStatus },
        create: { sessionId, enrollmentId, status: nextStatus },
      });

      return transaction.classSession.findUniqueOrThrow({
        where: { id: sessionId },
        include: sessionInclude,
      });
    });

    return updated;
  }

  async openSessionCheckIn(
    sessionId: string,
    actor: AttendanceActor,
    options?: { onTimeMinutes?: number; expiresMinutes?: number },
  ) {
    const onTimeMinutes =
      typeof options?.onTimeMinutes === 'number' && Number.isFinite(options.onTimeMinutes)
        ? Math.round(options.onTimeMinutes)
        : 10;
    const expiresMinutes =
      typeof options?.expiresMinutes === 'number' && Number.isFinite(options.expiresMinutes)
        ? Math.round(options.expiresMinutes)
        : 20;

    if (onTimeMinutes < 1 || expiresMinutes < onTimeMinutes || expiresMinutes > 180) {
      throw new BadRequestException(
        'Thời gian đúng giờ và hết hạn không hợp lệ (1 ≤ đúng giờ ≤ hết hạn ≤ 180 phút).',
      );
    }

    const session = await this.withSerializableRetry(async (transaction) => {
      const current = await transaction.classSession.findUnique({
        where: { id: sessionId },
        include: {
          trainingClass: {
            select: { id: true, code: true, name: true, teacherId: true },
          },
        },
      });
      if (!current) {
        throw new NotFoundException('Không tìm thấy buổi học');
      }
      if (
        actor.role === UserRole.TEACHER &&
        current.trainingClass.teacherId !== actor.userId
      ) {
        throw new ForbiddenException('Bạn không có quyền mở điểm danh cho lớp này');
      }
      if (current.status === ClassSessionStatus.CANCELLED) {
        throw new BadRequestException('Không thể mở điểm danh cho buổi học đã hủy');
      }

      // Ensure all CONFIRMED enrollments have a record (status: null, preserving existing EXCUSED/PRESENT/LATE)
      const confirmedEnrollments = await transaction.enrollment.findMany({
        where: {
          trainingClassId: current.trainingClass.id,
          status: EnrollmentStatus.CONFIRMED,
        },
        select: { id: true },
      });
      if (confirmedEnrollments.length > 0) {
        await transaction.attendanceRecord.createMany({
          data: confirmedEnrollments.map(({ id }) => ({
            sessionId: current.id,
            enrollmentId: id,
          })),
          skipDuplicates: true,
        });
      }

      const now = new Date();
      // If already OPEN and not expired, return current active session
      if (
        current.checkInStatus === 'OPEN' &&
        current.checkInCode &&
        current.checkInExpiresAt &&
        current.checkInExpiresAt > now
      ) {
        return transaction.classSession.findUniqueOrThrow({
          where: { id: current.id },
          include: {
            ...sessionInclude,
            trainingClass: {
              select: { id: true, code: true, name: true, teacherId: true },
            },
          },
        });
      }

      // Generate a unique 6-char uppercase code among currently OPEN sessions
      let code = this.generateReadableCode();
      for (let i = 0; i < 8; i += 1) {
        const clash = await transaction.classSession.findFirst({
          where: { checkInStatus: 'OPEN', checkInCode: code, id: { not: current.id } },
          select: { id: true },
        });
        if (!clash) break;
        code = this.generateReadableCode();
      }

      const onTimeUntil = new Date(now.getTime() + onTimeMinutes * 60_000);
      const expiresAt = new Date(now.getTime() + expiresMinutes * 60_000);

      return transaction.classSession.update({
        where: { id: current.id },
        data: {
          checkInStatus: 'OPEN',
          checkInCode: code,
          checkInOpenedAt: now,
          checkInOnTimeUntil: onTimeUntil,
          checkInExpiresAt: expiresAt,
        },
        include: {
          ...sessionInclude,
          trainingClass: {
            select: { id: true, code: true, name: true, teacherId: true },
          },
        },
      });
    });

    return this.buildCheckInPayloadResponse(session);
  }

  async closeSessionCheckIn(sessionId: string, actor: AttendanceActor) {
    const existing = await this.prisma.classSession.findUnique({
      where: { id: sessionId },
      select: {
        id: true,
        trainingClass: { select: { id: true, teacherId: true } },
      },
    });
    if (!existing) {
      throw new NotFoundException('Không tìm thấy buổi học');
    }
    if (
      actor.role === UserRole.TEACHER &&
      existing.trainingClass.teacherId !== actor.userId
    ) {
      throw new ForbiddenException('Bạn không có quyền chốt điểm danh cho lớp này');
    }

    return this.finalizeCheckInSession(sessionId);
  }

  async getSessionCheckInCode(sessionId: string, actor: AttendanceActor) {
    await this.autoCloseIfExpired(sessionId);

    const session = await this.prisma.classSession.findUnique({
      where: { id: sessionId },
      include: {
        ...sessionInclude,
        trainingClass: {
          select: { id: true, code: true, name: true, teacherId: true },
        },
      },
    });
    if (!session) {
      throw new NotFoundException('Không tìm thấy buổi học');
    }
    if (
      actor.role === UserRole.TEACHER &&
      session.trainingClass.teacherId !== actor.userId
    ) {
      throw new ForbiddenException('Bạn không có quyền xem mã điểm danh cho lớp này');
    }
    if (session.status === ClassSessionStatus.CANCELLED) {
      throw new BadRequestException('Không thể tạo mã điểm danh cho buổi học đã hủy');
    }
    if (session.checkInStatus !== 'OPEN' || !session.checkInCode || !session.checkInExpiresAt) {
      throw new ConflictException('Phiên điểm danh QR/Mã chưa được mở hoặc đã đóng.');
    }

    return this.buildCheckInPayloadResponse(session);
  }

  async studentCheckIn(studentId: string, rawInput: string) {
    const trimmed = rawInput.trim();
    const upper = trimmed.toUpperCase();
    let targetSessionId: string | null = null;
    let submittedCode = upper.replace(/[\s-]+/g, '');

    if (upper.startsWith('LEXIS-ATT:')) {
      const parts = trimmed.split(':');
      const codePart = (parts[2] ?? '').trim().toUpperCase();
      if (parts.length === 3 && parts[1].trim() && /^[A-Z0-9]{6}$/.test(codePart)) {
        targetSessionId = parts[1].trim();
        submittedCode = codePart;
      } else {
        throw new BadRequestException('Định dạng mã QR điểm danh không hợp lệ');
      }
    }

    if (!/^[A-Z0-9]{6}$/.test(submittedCode)) {
      throw new BadRequestException('Mã điểm danh phải gồm đúng 6 ký tự (chữ hoa hoặc số) hoặc mã QR hợp lệ');
    }

    const enrollments = await this.prisma.enrollment.findMany({
      where: {
        studentId,
        status: EnrollmentStatus.CONFIRMED,
      },
      select: {
        id: true,
        trainingClassId: true,
        trainingClass: { select: { code: true, name: true } },
      },
    });
    if (enrollments.length === 0) {
      throw new ForbiddenException('Bạn chưa có lớp học đang theo học để điểm danh');
    }

    const classIds = enrollments.map((e) => e.trainingClassId);

    // If QR explicitly targets a sessionId, verify existence, cancellation, expiry, and student's class membership (403)
    if (targetSessionId) {
      await this.autoCloseIfExpired(targetSessionId);
      const targetSession = await this.prisma.classSession.findUnique({
        where: { id: targetSessionId },
        select: {
          id: true,
          trainingClassId: true,
          status: true,
          checkInStatus: true,
          checkInCode: true,
        },
      });
      if (!targetSession) {
        throw new BadRequestException('Buổi học của mã QR không tồn tại hoặc đã bị xóa');
      }
      if (targetSession.status === ClassSessionStatus.CANCELLED) {
        throw new BadRequestException('Buổi học này đã bị hủy, không thể điểm danh');
      }
      if (!classIds.includes(targetSession.trainingClassId)) {
        throw new ForbiddenException('Bạn không thuộc lớp học của buổi điểm danh này');
      }
      if (targetSession.checkInStatus !== 'OPEN') {
        throw new BadRequestException('Phiên điểm danh của buổi học này đã đóng hoặc hết hạn.');
      }
    }

    const now = new Date();
    const matchedSession = await this.prisma.classSession.findFirst({
      where: {
        trainingClassId: { in: classIds },
        status: { not: ClassSessionStatus.CANCELLED },
        checkInStatus: 'OPEN',
        checkInCode: submittedCode,
        ...(targetSessionId ? { id: targetSessionId } : {}),
      },
      select: {
        id: true,
        trainingClassId: true,
        sessionDate: true,
        topic: true,
        checkInOnTimeUntil: true,
        checkInExpiresAt: true,
      },
    });

    if (!matchedSession) {
      throw new BadRequestException(
        'Mã điểm danh không đúng, chưa được mở hoặc phiên điểm danh đã kết thúc.',
      );
    }

    if (matchedSession.checkInExpiresAt && now > matchedSession.checkInExpiresAt) {
      await this.finalizeCheckInSession(matchedSession.id);
      throw new BadRequestException('Phiên điểm danh đã hết hạn theo giờ máy chủ.');
    }

    const enrollment = enrollments.find(
      (e) => e.trainingClassId === matchedSession.trainingClassId,
    )!;

    const computedStatus: AttendanceStatus =
      matchedSession.checkInOnTimeUntil && now > matchedSession.checkInOnTimeUntil
        ? AttendanceStatus.LATE
        : AttendanceStatus.PRESENT;

    // Concurrency-safe idempotent upsert (preserves PRESENT / LATE / EXCUSED)
    let alreadyCheckedIn = false;
    let finalStatus: AttendanceStatus = computedStatus;
    let recordedAt = now.toISOString();

    try {
      const result = await this.prisma.$transaction(async (tx) => {
        const existing = await tx.attendanceRecord.findUnique({
          where: {
            sessionId_enrollmentId: {
              sessionId: matchedSession.id,
              enrollmentId: enrollment.id,
            },
          },
        });

        if (
          existing?.status === AttendanceStatus.EXCUSED ||
          existing?.status === AttendanceStatus.PRESENT ||
          existing?.status === AttendanceStatus.LATE
        ) {
          return {
            status: existing.status,
            already: true,
            recordedAt: existing.updatedAt.toISOString(),
          };
        }

        const saved = await tx.attendanceRecord.upsert({
          where: {
            sessionId_enrollmentId: {
              sessionId: matchedSession.id,
              enrollmentId: enrollment.id,
            },
          },
          update: { status: computedStatus },
          create: {
            sessionId: matchedSession.id,
            enrollmentId: enrollment.id,
            status: computedStatus,
          },
        });
        return {
          status: computedStatus,
          already: false,
          recordedAt: saved.updatedAt.toISOString(),
        };
      });
      finalStatus = result.status;
      alreadyCheckedIn = result.already;
      recordedAt = result.recordedAt;
    } catch (caught) {
      if (this.hasPrismaCode(caught, 'P2002')) {
        const existing = await this.prisma.attendanceRecord.findUnique({
          where: {
            sessionId_enrollmentId: {
              sessionId: matchedSession.id,
              enrollmentId: enrollment.id,
            },
          },
        });
        alreadyCheckedIn = true;
        finalStatus = existing?.status ?? computedStatus;
        recordedAt = (existing?.updatedAt ?? now).toISOString();
      } else {
        throw caught;
      }
    }

    if (finalStatus === AttendanceStatus.EXCUSED) {
      return {
        status: AttendanceStatus.EXCUSED,
        alreadyCheckedIn: true,
        sessionId: matchedSession.id,
        classCode: enrollment.trainingClass.code,
        className: enrollment.trainingClass.name,
        sessionDate: matchedSession.sessionDate,
        topic: matchedSession.topic,
        checkedInAt: recordedAt,
        message: 'Buổi học này bạn đã có đơn xin nghỉ được duyệt.',
      };
    }

    const hhmm = new Intl.DateTimeFormat('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
      timeZone: 'Asia/Ho_Chi_Minh',
    }).format(new Date(recordedAt));

    return {
      status: finalStatus,
      alreadyCheckedIn,
      sessionId: matchedSession.id,
      classCode: enrollment.trainingClass.code,
      className: enrollment.trainingClass.name,
      sessionDate: matchedSession.sessionDate,
      topic: matchedSession.topic,
      checkedInAt: recordedAt,
      message: alreadyCheckedIn
        ? `Bạn đã điểm danh lúc ${hhmm}.`
        : finalStatus === AttendanceStatus.LATE
          ? `Đã ghi nhận điểm danh đi muộn lớp ${enrollment.trainingClass.code}.`
          : `Điểm danh đúng giờ thành công lớp ${enrollment.trainingClass.code}!`,
    };
  }

  private async autoCloseIfExpired(sessionId: string) {
    const check = await this.prisma.classSession.findUnique({
      where: { id: sessionId },
      select: { id: true, checkInStatus: true, checkInExpiresAt: true },
    });
    if (
      check?.checkInStatus === 'OPEN' &&
      check.checkInExpiresAt &&
      check.checkInExpiresAt < new Date()
    ) {
      await this.finalizeCheckInSession(sessionId);
    }
  }

  private async finalizeCheckInSession(sessionId: string) {
    const result = await this.withSerializableRetry(async (transaction) => {
      const session = await transaction.classSession.findUnique({
        where: { id: sessionId },
        select: {
          id: true,
          trainingClassId: true,
          checkInStatus: true,
        },
      });
      if (!session) {
        throw new NotFoundException('Không tìm thấy buổi học');
      }

      const confirmedEnrollments = await transaction.enrollment.findMany({
        where: {
          trainingClassId: session.trainingClassId,
          status: EnrollmentStatus.CONFIRMED,
        },
        select: { id: true },
      });
      if (confirmedEnrollments.length > 0) {
        await transaction.attendanceRecord.createMany({
          data: confirmedEnrollments.map(({ id }) => ({
            sessionId,
            enrollmentId: id,
          })),
          skipDuplicates: true,
        });
      }

      const wasOpen = session.checkInStatus === 'OPEN';
      await transaction.classSession.update({
        where: { id: sessionId },
        data: { checkInStatus: 'CLOSED' },
      });

      // Only mark unmarked (status = null) records of CONFIRMED students as ABSENT; preserve PRESENT/LATE/EXCUSED
      const confirmedIds = confirmedEnrollments.map(({ id }) => id);
      const markedAbsent = confirmedIds.length > 0
        ? await transaction.attendanceRecord.updateMany({
            where: {
              sessionId,
              enrollmentId: { in: confirmedIds },
              status: null,
            },
            data: { status: AttendanceStatus.ABSENT },
          })
        : { count: 0 };

      const updated = await transaction.classSession.findUniqueOrThrow({
        where: { id: sessionId },
        include: sessionInclude,
      });

      return { updated, wasOpen, markedAbsentCount: markedAbsent.count };
    });

    if (result.wasOpen || result.markedAbsentCount > 0) {
      await Promise.all(
        result.updated.records.map(async (record) => {
          if (!record.status) return;
          await this.notifications?.notifyStudentAndParents(
            record.enrollment.student.id,
            {
              type: NotificationType.ATTENDANCE_UPDATED,
              sourceType: NotificationSource.ATTENDANCE,
              sourceId: record.id,
              dedupeKey: `attendance-close:${sessionId}:${record.id}`,
              title: 'Điểm danh buổi học đã được chốt',
              message: 'Giáo viên đã đóng và chốt kết quả điểm danh buổi học.',
              hrefByRole: {
                [UserRole.STUDENT]: '#student-attendance',
                [UserRole.PARENT]: '#parent-attendance',
              },
            },
          );
        }),
      );
    }

    return result.updated;
  }

  private async buildCheckInPayloadResponse(session: {
    id: string;
    sessionDate: Date;
    topic: string | null;
    checkInStatus: string | null;
    checkInCode: string | null;
    checkInOpenedAt: Date | null;
    checkInOnTimeUntil: Date | null;
    checkInExpiresAt: Date | null;
    trainingClass: { code: string; name: string };
    records: { status: AttendanceStatus | null }[];
  }) {
    const code = session.checkInCode ?? '';
    const qrPayload = `LEXIS-ATT:${session.id}:${code}`;
    const qrDataUrl = await QRCode.toDataURL(qrPayload, {
      width: 200,
      margin: 2,
      errorCorrectionLevel: 'M',
    });
    const nowMs = Date.now();
    const expiresAtMs = session.checkInExpiresAt?.getTime() ?? nowMs;
    const onTimeUntilMs = session.checkInOnTimeUntil?.getTime() ?? expiresAtMs;
    const checkedInCount = session.records.filter(
      (r) => r.status === AttendanceStatus.PRESENT || r.status === AttendanceStatus.LATE,
    ).length;

    return {
      sessionId: session.id,
      classCode: session.trainingClass.code,
      className: session.trainingClass.name,
      sessionDate: session.sessionDate,
      topic: session.topic,
      status: session.checkInStatus ?? 'CLOSED',
      code,
      qrPayload,
      qrDataUrl,
      serverTime: new Date(nowMs).toISOString(),
      openedAt: session.checkInOpenedAt?.toISOString() ?? null,
      onTimeUntil: session.checkInOnTimeUntil?.toISOString() ?? null,
      expiresAt: new Date(expiresAtMs).toISOString(),
      remainingSeconds: Math.max(0, Math.ceil((expiresAtMs - nowMs) / 1000)),
      onTimeRemainingSeconds: Math.max(0, Math.ceil((onTimeUntilMs - nowMs) / 1000)),
      checkedInCount,
      totalCount: session.records.length,
    };
  }

  private generateReadableCode(): string {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const bytes = randomBytes(6);
    let code = '';
    for (let i = 0; i < 6; i += 1) {
      code += alphabet[bytes[i] % alphabet.length];
    }
    return code;
  }

  private hasPrismaCode(error: unknown, code: string): boolean {
    return (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === code
    );
  }
}
