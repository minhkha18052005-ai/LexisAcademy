import { createHmac, timingSafeEqual } from 'node:crypto';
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
    const result = await this.withSerializableRetry(async (transaction) => {
      const session = await transaction.classSession.findUnique({
        where: { id: sessionId },
        select: {
          id: true,
          trainingClass: { select: { id: true, teacherId: true } },
          records: { select: { enrollmentId: true, status: true } },
        },
      });

      if (!session) {
        throw new NotFoundException('Không tìm thấy buổi học');
      }

      this.assertClassAccess(session.trainingClass, actor);

      const expectedEnrollmentIds = new Set(
        session.records.map(({ enrollmentId }) => enrollmentId),
      );
      const submittedEnrollmentIds = dto.records.map(
        ({ enrollmentId }) => enrollmentId,
      );
      const submittedUniqueIds = new Set(submittedEnrollmentIds);

      if (
        submittedUniqueIds.size !== submittedEnrollmentIds.length ||
        submittedUniqueIds.size !== expectedEnrollmentIds.size ||
        [...expectedEnrollmentIds].some((id) => !submittedUniqueIds.has(id))
      ) {
        throw new BadRequestException(
          'Cần gửi trạng thái cho toàn bộ học viên của buổi học',
        );
      }

      const priorStatus = new Map(
        session.records.map(({ enrollmentId, status }) => [enrollmentId, status]),
      );

      for (const { enrollmentId, status } of dto.records) {
        await transaction.attendanceRecord.update({
          where: {
            sessionId_enrollmentId: { sessionId, enrollmentId },
          },
          data: { status },
        });
      }

      const updated = await transaction.classSession.findUnique({
        where: { id: sessionId },
        include: sessionInclude,
      });
      return {
        updated,
        changes: dto.records.filter(
          ({ enrollmentId, status }) => priorStatus.get(enrollmentId) !== status,
        ),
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

  async getSessionCheckInCode(sessionId: string, actor: AttendanceActor) {
    const session = await this.prisma.classSession.findUnique({
      where: { id: sessionId },
      include: {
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
      throw new ForbiddenException('Bạn không có quyền tạo mã điểm danh cho lớp này');
    }
    if (session.status === ClassSessionStatus.CANCELLED) {
      throw new BadRequestException('Không thể tạo mã điểm danh cho buổi học đã hủy');
    }

    const now = Date.now();
    const windowMs = 60_000;
    const windowIdx = Math.floor(now / windowMs);
    const expiresAtMs = (windowIdx + 1) * windowMs;
    const code = this.computeSessionCode(session.id, windowIdx);
    const qrPayload = `LEXIS-ATT:${session.id}:${code}`;
    const qrDataUrl = await QRCode.toDataURL(qrPayload, {
      width: 200,
      margin: 2,
      errorCorrectionLevel: 'M',
    });

    return {
      sessionId: session.id,
      classCode: session.trainingClass.code,
      className: session.trainingClass.name,
      sessionDate: session.sessionDate,
      topic: session.topic,
      code,
      qrPayload,
      qrDataUrl,
      serverTime: new Date(now).toISOString(),
      expiresAt: new Date(expiresAtMs).toISOString(),
      remainingSeconds: Math.max(1, Math.ceil((expiresAtMs - now) / 1000)),
      rotationSeconds: 60,
    };
  }

  async studentCheckIn(studentId: string, rawInput: string) {
    const trimmed = rawInput.trim();
    const upper = trimmed.toUpperCase();
    let targetSessionId: string | null = null;
    let submittedCode = trimmed.replace(/[\s-]+/g, '');

    if (upper.startsWith('LEXIS-ATT:')) {
      const parts = trimmed.split(':');
      if (parts.length === 3 && parts[1].trim() && /^\d{6}$/.test(parts[2].trim())) {
        targetSessionId = parts[1].trim();
        submittedCode = parts[2].trim();
      } else {
        throw new BadRequestException('Định dạng mã QR điểm danh không hợp lệ');
      }
    }

    if (!/^\d{6}$/.test(submittedCode)) {
      throw new BadRequestException('Mã điểm danh phải gồm đúng 6 chữ số hoặc mã QR hợp lệ');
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

    // If QR explicitly targets a sessionId, verify existence, cancellation, and student's access (403)
    if (targetSessionId) {
      const targetSession = await this.prisma.classSession.findUnique({
        where: { id: targetSessionId },
        select: { id: true, trainingClassId: true, status: true },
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
    }

    const sessions = await this.prisma.classSession.findMany({
      where: {
        trainingClassId: { in: classIds },
        status: { not: ClassSessionStatus.CANCELLED },
        ...(targetSessionId ? { id: targetSessionId } : {}),
      },
      select: {
        id: true,
        trainingClassId: true,
        sessionDate: true,
        topic: true,
      },
    });

    const now = Date.now();
    const windowMs = 60_000;
    const currentWindow = Math.floor(now / windowMs);
    const elapsedInWindowMs = now - currentWindow * windowMs;
    const candidateWindows =
      elapsedInWindowMs <= 5_000 ? [currentWindow, currentWindow - 1] : [currentWindow];

    let matchedSession: (typeof sessions)[number] | null = null;
    for (const session of sessions) {
      for (const win of candidateWindows) {
        const expected = this.computeSessionCode(session.id, win);
        if (this.safeEqualCode(expected, submittedCode)) {
          matchedSession = session;
          break;
        }
      }
      if (matchedSession) break;
    }

    if (!matchedSession) {
      throw new BadRequestException(
        'Mã điểm danh không đúng hoặc đã hết hạn (mã tự làm mới mỗi 60 giây theo giờ máy chủ).',
      );
    }

    const enrollment = enrollments.find(
      (e) => e.trainingClassId === matchedSession.trainingClassId,
    )!;

    const checkedInAt = new Date(now).toISOString();

    // Concurrency-safe idempotent upsert (handles simultaneous double-submit / P2002 race)
    let alreadyCheckedIn = false;
    let finalStatus: AttendanceStatus = AttendanceStatus.PRESENT;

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

        if (existing?.status === AttendanceStatus.EXCUSED) {
          return { status: AttendanceStatus.EXCUSED, already: true };
        }
        if (existing?.status === AttendanceStatus.PRESENT) {
          return { status: AttendanceStatus.PRESENT, already: true };
        }

        await tx.attendanceRecord.upsert({
          where: {
            sessionId_enrollmentId: {
              sessionId: matchedSession.id,
              enrollmentId: enrollment.id,
            },
          },
          update: { status: AttendanceStatus.PRESENT },
          create: {
            sessionId: matchedSession.id,
            enrollmentId: enrollment.id,
            status: AttendanceStatus.PRESENT,
          },
        });
        return { status: AttendanceStatus.PRESENT, already: false };
      });
      finalStatus = result.status;
      alreadyCheckedIn = result.already;
    } catch (caught) {
      if (this.hasPrismaCode(caught, 'P2002')) {
        alreadyCheckedIn = true;
        finalStatus = AttendanceStatus.PRESENT;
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
        checkedInAt,
        message: 'Buổi học này đã được ghi nhận vắng có phép.',
      };
    }

    return {
      status: AttendanceStatus.PRESENT,
      alreadyCheckedIn,
      sessionId: matchedSession.id,
      classCode: enrollment.trainingClass.code,
      className: enrollment.trainingClass.name,
      sessionDate: matchedSession.sessionDate,
      topic: matchedSession.topic,
      checkedInAt,
      message: alreadyCheckedIn
        ? `Bạn đã điểm danh có mặt lớp ${enrollment.trainingClass.code} trước đó.`
        : `Điểm danh thành công lớp ${enrollment.trainingClass.code}!`,
    };
  }

  private computeSessionCode(sessionId: string, windowIdx: number): string {
    const secret = `${process.env.JWT_SECRET || 'lexis-attendance-secret'}:attendance-qr-v1`;
    const digest = createHmac('sha256', secret)
      .update(`${sessionId}:${windowIdx}`)
      .digest();
    const numeric = digest.readUInt32BE(0) % 1_000_000;
    return numeric.toString().padStart(6, '0');
  }

  private safeEqualCode(a: string, b: string): boolean {
    const ba = Buffer.from(a, 'utf8');
    const bb = Buffer.from(b, 'utf8');
    return ba.length === bb.length && timingSafeEqual(ba, bb);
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
