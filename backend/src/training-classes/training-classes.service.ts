import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  EnrollmentStatus,
  NotificationSource,
  NotificationType,
  TrainingClassStatus,
  UserRole,
} from '../generated/prisma/enums';
import { NotificationsService } from '../notifications/notifications.service';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { LEXIS_CENTER_CONFIG } from '../common/center.config';
import { CreateTrainingClassDto } from './dto/create-training-class.dto';
import { UpdateTrainingClassDto } from './dto/update-training-class.dto';
import { ManagedTrainingClassesQueryDto } from './dto/managed-training-classes-query.dto';

const publicCatalogSelect = {
  id: true,
  code: true,
  name: true,
  startDate: true,
  endDate: true,
  weekday: true,
  startTime: true,
  endTime: true,
  roomName: true,
  capacity: true,
  status: true,
  course: { select: { id: true, code: true, name: true, level: true } },
  _count: {
    select: {
      enrollments: {
        where: {
          status: {
            in: [EnrollmentStatus.PENDING, EnrollmentStatus.CONFIRMED],
          },
        },
      },
    },
  },
} satisfies Prisma.TrainingClassSelect;

@Injectable()
export class TrainingClassesService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly notifications?: NotificationsService,
  ) {}

  async create(dto: CreateTrainingClassDto) {
    const startDate = new Date(dto.startDate);
    const endDate = new Date(dto.endDate);

    this.validateDateRange(startDate, endDate);
    const requestedCapacity = dto.capacity ?? LEXIS_CENTER_CONFIG.defaultClassCapacity;
    if (requestedCapacity > LEXIS_CENTER_CONFIG.maxClassCapacity) {
      throw new BadRequestException(
        `Sĩ số tối đa của mỗi lớp tại trung tâm không vượt quá ${LEXIS_CENTER_CONFIG.maxClassCapacity} học viên`,
      );
    }

    const extraSlots = this.validateWeeklySlots(dto.weeklySlots);
    const primaryScheduleInput =
      extraSlots.length > 0 && (dto.weekday === undefined || dto.weekday === null)
        ? {
            weekday: extraSlots[0].weekday,
            startTime: extraSlots[0].startTime,
            endTime: extraSlots[0].endTime,
            roomId: dto.roomId,
            roomName: dto.roomName,
          }
        : dto;

    const schedule = this.validateSchedule(primaryScheduleInput);
    const allSlots =
      extraSlots.length > 0
        ? extraSlots
        : schedule
          ? [
              {
                weekday: schedule.weekday,
                startTime: schedule.startTime,
                endTime: schedule.endTime,
              },
            ]
          : [];

    try {
      const created = await this.withSerializableRetry(async (transaction) => {
        await this.ensureCourseExists(dto.courseId, transaction);

        if (dto.teacherId) {
          await this.ensureActiveTeacherExists(dto.teacherId, transaction);
        }

        const transactionSchedule = schedule ? { ...schedule } : null;
        if (transactionSchedule?.roomId) {
          const room = await this.ensureActiveRoomExists(
            transactionSchedule.roomId,
            requestedCapacity,
            transaction,
          );
          transactionSchedule.roomName = room.name;
        }

        if (transactionSchedule) {
          for (const slot of allSlots) {
            await this.ensureNoScheduleConflict(
              {
                schedule: {
                  ...transactionSchedule,
                  weekday: slot.weekday,
                  startTime: slot.startTime,
                  endTime: slot.endTime,
                },
                startDate,
                endDate,
                teacherId: dto.teacherId ?? null,
              },
              transaction,
            );
          }
        }

        const createdClass = await transaction.trainingClass.create({
          data: {
            code: dto.code.trim().toUpperCase(),
            name: dto.name.trim(),
            courseId: dto.courseId,
            startDate,
            endDate,
            ...(dto.capacity !== undefined && { capacity: dto.capacity }),
            ...(dto.teacherId !== undefined && {
              teacherId: dto.teacherId,
            }),
            ...(transactionSchedule && {
              weekday: transactionSchedule.weekday,
              startTime: transactionSchedule.startTime,
              endTime: transactionSchedule.endTime,
              roomName: transactionSchedule.roomName ?? null,
              roomId: transactionSchedule.roomId ?? null,
            }),
          },
          include: {
            course: { select: { id: true, code: true, name: true } },
            teacher: { select: { id: true, fullName: true, email: true } },
            room: { select: { id: true, code: true, name: true, capacity: true } },
          },
        });

        if (
          dto.weeklySlots &&
          dto.weeklySlots.length > 0 &&
          transactionSchedule &&
          'classSession' in transaction &&
          typeof transaction.classSession?.createMany === 'function'
        ) {
          const generatedSessions = this.expandWeeklySlotsToSessions({
            trainingClassId: createdClass.id,
            startDate,
            endDate,
            slots: extraSlots,
            teacherId: dto.teacherId ?? null,
            roomId: transactionSchedule.roomId,
            roomName: transactionSchedule.roomName,
          });
          if (generatedSessions.length > 0) {
            await transaction.classSession.createMany({
              data: generatedSessions,
              skipDuplicates: true,
            });
          }
        }

        return createdClass;
      });
      if (created.teacher?.id) {
        await this.notifications?.notifyUsers([created.teacher.id], {
          type: NotificationType.CLASS_ASSIGNMENT_UPDATED,
          sourceType: NotificationSource.TRAINING_CLASS,
          sourceId: created.id,
          dedupeKey: `training-class:${created.id}:teacher-assigned:${created.teacher.id}`,
          title: 'Bạn được phân công lớp mới',
          message: `Bạn đã được phân công giảng dạy lớp ${created.code}.`,
          hrefByRole: { [UserRole.TEACHER]: '#teacher-classes' },
        });
      }
      return created;
    } catch (error) {
      if (this.hasPrismaCode(error, 'P2002')) {
        throw new ConflictException('Mã lớp học đã tồn tại');
      }
      throw error;
    }
  }

  findAll() {
    return this.prisma.trainingClass
      .findMany({
        where: { status: TrainingClassStatus.OPEN },
        orderBy: { startDate: 'asc' },
        select: publicCatalogSelect,
      })
      .then((trainingClasses) =>
        trainingClasses
          .map(({ _count, id, code, name, startDate, endDate, weekday, startTime, endTime, roomName, capacity, status, course }) => ({
            id,
            code,
            name,
            startDate,
            endDate,
            weekday,
            startTime,
            endTime,
            roomName,
            capacity,
            status,
            course,
            availableSeats: Math.max(0, capacity - _count.enrollments),
          })),
      );
  }

  async findPublicById(id: string) {
    const trainingClass = await this.prisma.trainingClass.findFirst({
      where: { id, status: TrainingClassStatus.OPEN },
      select: publicCatalogSelect,
    });

    if (!trainingClass) {
      throw new NotFoundException('Không tìm thấy lớp đang mở ghi danh');
    }

    const {
      _count,
      id: classId,
      code,
      name,
      startDate,
      endDate,
      weekday,
      startTime,
      endTime,
      roomName,
      capacity,
      status,
      course,
    } = trainingClass;

    return {
      id: classId,
      code,
      name,
      startDate,
      endDate,
      weekday,
      startTime,
      endTime,
      roomName,
      capacity,
      status,
      course,
      availableSeats: Math.max(0, capacity - _count.enrollments),
    };
  }

  findManaged() {
    return this.prisma.trainingClass.findMany({
      orderBy: { startDate: 'asc' },
      include: {
        course: { select: { id: true, code: true, name: true } },
        room: { select: { id: true, code: true, name: true, capacity: true } },
        teacher: { select: { id: true, fullName: true, email: true } },
      },
    });
  }

  async findManagedPage(query: ManagedTrainingClassesQueryDto) {
    if (query.startFrom && query.startTo && query.startFrom > query.startTo) {
      throw new BadRequestException('Ngày bắt đầu không được sau ngày kết thúc');
    }

    const pageSize = query.pageSize ?? 20;
    const search = query.q?.trim();
    const filters: Prisma.TrainingClassWhereInput[] = [];
    if (search) {
      filters.push({
        OR: [
          { code: { contains: search, mode: 'insensitive' } },
          { name: { contains: search, mode: 'insensitive' } },
          { course: { is: { code: { contains: search, mode: 'insensitive' } } } },
          { course: { is: { name: { contains: search, mode: 'insensitive' } } } },
          { teacher: { is: { fullName: { contains: search, mode: 'insensitive' } } } },
        ],
      });
    }
    if (query.status) filters.push({ status: query.status });
    if (query.startFrom || query.startTo) {
      const startDate: Prisma.DateTimeFilter = {};
      if (query.startFrom) {
        startDate.gte = new Date(`${query.startFrom}T00:00:00.000Z`);
      }
      if (query.startTo) {
        const [year, month, day] = query.startTo.split('-').map(Number);
        startDate.lt = new Date(Date.UTC(year, month - 1, day + 1));
      }
      filters.push({ startDate });
    }
    const where: Prisma.TrainingClassWhereInput = filters.length
      ? { AND: filters }
      : {};

    const sortBy = query.sortBy ?? 'startDate';
    const sortOrder = query.sortOrder ?? 'asc';
    const orderBy: Prisma.TrainingClassOrderByWithRelationInput[] = [
      { [sortBy]: sortOrder },
      { id: 'asc' },
    ];
    const total = await this.prisma.trainingClass.count({ where });
    const totalPages = Math.ceil(total / pageSize);
    const page = Math.min(query.page ?? 1, Math.max(totalPages, 1));
    const items = await this.prisma.trainingClass.findMany({
      where,
      orderBy,
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        course: { select: { id: true, code: true, name: true } },
        room: { select: { id: true, code: true, name: true, capacity: true } },
        teacher: { select: { id: true, fullName: true, email: true } },
      },
    });

    return { items, total, page, pageSize, totalPages };
  }

  findAssignedToTeacher(teacherId: string) {
    return this.prisma.trainingClass.findMany({
      where: { teacherId },
      orderBy: { startDate: 'asc' },
      include: {
        course: { select: { id: true, code: true, name: true } },
        room: { select: { id: true, code: true, name: true, capacity: true } },
        teacher: { select: { fullName: true } },
        enrollments: {
          where: { status: EnrollmentStatus.CONFIRMED },
          orderBy: { enrolledAt: 'asc' },
          select: {
            id: true,
            enrolledAt: true,
            student: {
              select: { id: true, fullName: true, email: true },
            },
          },
        },
      },
    });
  }

  async findOne(id: string) {
    const trainingClass = await this.prisma.trainingClass.findUnique({
      where: { id },
      include: {
        course: { select: { id: true, code: true, name: true } },
        room: { select: { id: true, code: true, name: true, capacity: true } },
      },
    });

    if (!trainingClass) {
      throw new NotFoundException('Không tìm thấy lớp học');
    }

    return trainingClass;
  }

  async update(id: string, dto: UpdateTrainingClassDto) {
    try {
      const updateResult = await this.withSerializableRetry(async (transaction) => {
        const current = await transaction.trainingClass.findUnique({
          where: { id },
          select: {
            id: true,
            startDate: true,
            endDate: true,
            capacity: true,
            teacherId: true,
            weekday: true,
            startTime: true,
            endTime: true,
            roomName: true,
            roomId: true,
          },
        });
        if (!current) {
          throw new NotFoundException('Không tìm thấy lớp học');
        }

        const startDate = dto.startDate
          ? new Date(dto.startDate)
          : current.startDate;
        const endDate = dto.endDate ? new Date(dto.endDate) : current.endDate;
        this.validateDateRange(startDate, endDate);

        const clearsSchedule =
          dto.weekday === null &&
          dto.startTime === null &&
          dto.endTime === null &&
          (dto.roomId === null || dto.roomName === null);
        const schedule = this.validateSchedule({
          weekday: dto.weekday !== undefined ? dto.weekday : current.weekday,
          startTime: dto.startTime !== undefined ? dto.startTime : current.startTime,
          endTime: dto.endTime !== undefined ? dto.endTime : current.endTime,
          roomName: clearsSchedule
            ? null
            : dto.roomName !== undefined
              ? dto.roomName
              : current.roomName,
          roomId: clearsSchedule
            ? null
            : dto.roomId !== undefined
              ? dto.roomId
              : current.roomId,
        });

        if (dto.courseId !== undefined) {
          await this.ensureCourseExists(dto.courseId, transaction);
        }

        const data = {
          ...(dto.code !== undefined && {
            code: dto.code.trim().toUpperCase(),
          }),
          ...(dto.name !== undefined && { name: dto.name.trim() }),
          ...(dto.courseId !== undefined && { courseId: dto.courseId }),
          ...(dto.startDate !== undefined && { startDate }),
          ...(dto.endDate !== undefined && { endDate }),
          ...(dto.capacity !== undefined && { capacity: dto.capacity }),
          ...(dto.status !== undefined && { status: dto.status }),
          ...(dto.teacherId !== undefined && { teacherId: dto.teacherId }),
          ...(dto.weekday !== undefined && { weekday: dto.weekday }),
          ...(dto.startTime !== undefined && { startTime: dto.startTime }),
          ...(dto.endTime !== undefined && { endTime: dto.endTime }),
          ...(dto.roomName !== undefined && {
            roomName: dto.roomName?.trim() || null,
          }),
          ...(dto.roomId !== undefined && { roomId: dto.roomId }),
          ...(clearsSchedule && { roomName: null }),
        };

        if (dto.teacherId) {
          await this.ensureActiveTeacherExists(dto.teacherId, transaction);
        }

        const transactionSchedule = schedule ? { ...schedule } : null;
        if (
          transactionSchedule?.roomId &&
          dto.status !== TrainingClassStatus.CANCELLED
        ) {
          const room = await this.ensureActiveRoomExists(
            transactionSchedule.roomId,
            dto.capacity ?? current.capacity,
            transaction,
          );
          transactionSchedule.roomName = room.name;
        }

        if (
          transactionSchedule &&
          dto.status !== TrainingClassStatus.CANCELLED
        ) {
          await this.ensureNoScheduleConflict(
            {
              schedule: transactionSchedule,
              startDate,
              endDate,
              teacherId:
                dto.teacherId !== undefined ? dto.teacherId : current.teacherId,
              excludeClassId: id,
            },
            transaction,
          );
        }

        if (dto.capacity !== undefined) {
          const activeEnrollmentCount = await transaction.enrollment.count({
            where: {
              trainingClassId: id,
              status: {
                in: [EnrollmentStatus.PENDING, EnrollmentStatus.CONFIRMED],
              },
            },
          });

          if (dto.capacity < activeEnrollmentCount) {
            throw new ConflictException(
              `Không thể đặt sĩ số lớp thấp hơn số học viên đang chờ hoặc đã xác nhận (${activeEnrollmentCount})`,
            );
          }
        }

        const trainingClass = await transaction.trainingClass.update({
          where: { id },
          data: {
            ...data,
            ...(transactionSchedule && dto.roomId !== undefined && {
              roomName: transactionSchedule.roomName ?? null,
            }),
          },
          include: {
            course: { select: { id: true, code: true, name: true } },
            teacher: { select: { id: true, fullName: true, email: true } },
            room: { select: { id: true, code: true, name: true, capacity: true } },
          },
        });
        return {
          trainingClass,
          assignmentChanged:
            dto.teacherId !== undefined && dto.teacherId !== current.teacherId,
        };
      });
      const { trainingClass: updated, assignmentChanged } = updateResult;
      if (assignmentChanged) {
        const assignedTeacher = updated.teacher;
        if (assignedTeacher?.id) {
          await this.notifications?.notifyUsers([assignedTeacher.id], {
            type: NotificationType.CLASS_ASSIGNMENT_UPDATED,
            sourceType: NotificationSource.TRAINING_CLASS,
            sourceId: updated.id,
            dedupeKey: `training-class:${updated.id}:teacher-assigned:${updated.updatedAt.toISOString()}`,
            title: 'Phân công lớp đã được cập nhật',
            message: `Bạn đã được phân công giảng dạy lớp ${updated.code}.`,
            hrefByRole: { [UserRole.TEACHER]: '#teacher-classes' },
          });
        }
      }
      return updated;
    } catch (error) {
      if (this.hasPrismaCode(error, 'P2002')) {
        throw new ConflictException('Mã lớp học đã tồn tại');
      }
      if (this.hasPrismaCode(error, 'P2025')) {
        throw new NotFoundException('Không tìm thấy lớp học');
      }
      throw error;
    }
  }

  async remove(id: string) {
    await this.findOne(id);

    return this.prisma.trainingClass.update({
      where: { id },
      data: { status: TrainingClassStatus.CANCELLED },
      include: {
        course: { select: { id: true, code: true, name: true } },
        room: { select: { id: true, code: true, name: true, capacity: true } },
      },
    });
  }

  private async ensureCourseExists(
    courseId: string,
    database: Pick<Prisma.TransactionClient, 'course'> = this.prisma,
  ) {
    const course = await database.course.findUnique({
      where: { id: courseId },
      select: { id: true },
    });

    if (!course) {
      throw new NotFoundException('Không tìm thấy khóa học được liên kết');
    }
  }

  private async ensureActiveTeacherExists(
    teacherId: string,
    database: Pick<Prisma.TransactionClient, 'user'> = this.prisma,
  ) {
    const teacher = await database.user.findUnique({
      where: { id: teacherId },
      select: { id: true, role: true, isActive: true },
    });

    if (!teacher || teacher.role !== UserRole.TEACHER || !teacher.isActive) {
      throw new BadRequestException(
        'Chỉ có thể phân công tài khoản giáo viên đang hoạt động',
      );
    }
  }

  private async ensureActiveRoomExists(
    roomId: string,
    classCapacity: number,
    database: Pick<Prisma.TransactionClient, 'room'> = this.prisma,
  ) {
    const room = await database.room.findUnique({
      where: { id: roomId },
      select: { id: true, name: true, capacity: true, isActive: true },
    });
    if (!room || !room.isActive) {
      throw new BadRequestException('Chỉ có thể xếp lịch vào phòng đang hoạt động');
    }
    if (classCapacity > room.capacity) {
      throw new BadRequestException(
        `Sĩ số lớp (${classCapacity}) vượt sức chứa phòng ${room.name} (${room.capacity})`,
      );
    }
    return room;
  }

  private validateWeeklySlots(
    slots?: Array<{ weekday: number; startTime: string; endTime: string }>,
  ): Array<{ weekday: number; startTime: string; endTime: string }> {
    if (!slots || slots.length === 0) return [];
    const normalized: Array<{ weekday: number; startTime: string; endTime: string }> = [];
    for (const slot of slots) {
      if (
        !Number.isInteger(slot.weekday) ||
        slot.weekday < 1 ||
        slot.weekday > 7 ||
        !/^([01]\d|2[0-3]):[0-5]\d$/.test(slot.startTime) ||
        !/^([01]\d|2[0-3]):[0-5]\d$/.test(slot.endTime) ||
        slot.startTime >= slot.endTime
      ) {
        throw new BadRequestException('Một khung giờ trong lịch học hằng tuần không hợp lệ');
      }
      const overlaps = normalized.some(
        (existing) =>
          existing.weekday === slot.weekday &&
          existing.startTime < slot.endTime &&
          slot.startTime < existing.endTime,
      );
      if (overlaps) {
        throw new BadRequestException('Các buổi học trong cùng một lớp bị trùng khung giờ');
      }
      normalized.push({
        weekday: slot.weekday,
        startTime: slot.startTime,
        endTime: slot.endTime,
      });
    }
    return normalized;
  }

  private expandWeeklySlotsToSessions(input: {
    trainingClassId: string;
    startDate: Date;
    endDate: Date;
    slots: Array<{ weekday: number; startTime: string; endTime: string }>;
    teacherId: string | null;
    roomId: string | null;
    roomName: string | null;
  }) {
    const result: Array<{
      trainingClassId: string;
      sessionDate: Date;
      recurrenceDate: Date;
      startsAt: Date;
      endsAt: Date;
      roomId: string | null;
      teacherId: string | null;
    }> = [];
    const cursor = new Date(
      Date.UTC(
        input.startDate.getUTCFullYear(),
        input.startDate.getUTCMonth(),
        input.startDate.getUTCDate(),
      ),
    );
    const endUtc = new Date(
      Date.UTC(
        input.endDate.getUTCFullYear(),
        input.endDate.getUTCMonth(),
        input.endDate.getUTCDate(),
      ),
    );
    const maxSessions = 180;
    while (cursor <= endUtc && result.length < maxSessions) {
      const jsDay = cursor.getUTCDay();
      const isoWeekday = jsDay === 0 ? 7 : jsDay;
      const dateKey = cursor.toISOString().slice(0, 10);
      for (const slot of input.slots) {
        if (slot.weekday === isoWeekday && result.length < maxSessions) {
          const sessionDate = new Date(cursor.getTime());
          result.push({
            trainingClassId: input.trainingClassId,
            sessionDate,
            recurrenceDate: sessionDate,
            startsAt: new Date(`${dateKey}T${slot.startTime}:00+07:00`),
            endsAt: new Date(`${dateKey}T${slot.endTime}:00+07:00`),
            roomId: input.roomId,
            teacherId: input.teacherId,
          });
        }
      }
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    return result;
  }

  private validateDateRange(startDate: Date, endDate: Date) {
    if (
      Number.isNaN(startDate.getTime()) ||
      Number.isNaN(endDate.getTime()) ||
      startDate >= endDate
    ) {
      throw new BadRequestException(
        'Ngày kết thúc phải sau ngày bắt đầu',
      );
    }
  }

  private validateSchedule(input: {
    weekday?: number | null;
    startTime?: string | null;
    endTime?: string | null;
    roomName?: string | null;
    roomId?: string | null;
  }): {
    weekday: number;
    startTime: string;
    endTime: string;
    roomName: string | null;
    roomId: string | null;
  } | null {
    const values = [input.weekday, input.startTime, input.endTime, input.roomId, input.roomName];
    if (
      values.every(
        (value) => value === undefined || value === null || value === '',
      )
    ) {
      return null;
    }

    if (
      typeof input.weekday !== 'number' ||
      input.weekday < 1 ||
      input.weekday > 7 ||
      !input.startTime ||
      !input.endTime ||
      (!input.roomId && !input.roomName?.trim())
    ) {
      throw new BadRequestException(
        'Lịch học cần có đầy đủ thứ, giờ bắt đầu, giờ kết thúc và phòng học',
      );
    }

    if (
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(input.startTime) ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(input.endTime) ||
      input.startTime >= input.endTime
    ) {
      throw new BadRequestException('Khung giờ học không hợp lệ');
    }

    return {
      weekday: input.weekday,
      startTime: input.startTime,
      endTime: input.endTime,
      roomName: input.roomName?.trim() || null,
      roomId: input.roomId ?? null,
    };
  }

  private async ensureNoScheduleConflict(input: {
    schedule: {
      weekday: number;
      startTime: string;
      endTime: string;
      roomName: string | null;
      roomId: string | null;
    };
    startDate: Date;
    endDate: Date;
    teacherId: string | null;
    excludeClassId?: string;
  }, database: Pick<Prisma.TransactionClient, 'trainingClass'> = this.prisma) {
    const classes = await database.trainingClass.findMany({
      where: {
        weekday: input.schedule.weekday,
        status: { not: TrainingClassStatus.CANCELLED },
        startDate: { lte: input.endDate },
        endDate: { gte: input.startDate },
        ...(input.excludeClassId && { id: { not: input.excludeClassId } }),
      },
      select: {
        id: true,
        code: true,
        name: true,
        teacherId: true,
        roomId: true,
        startTime: true,
        endTime: true,
        roomName: true,
      },
    });

    const roomName = (input.schedule.roomName ?? '')
      .trim()
      .toLocaleLowerCase('vi');
    const conflict = classes.find((trainingClass) => {
      if (!trainingClass.startTime || !trainingClass.endTime) {
        return false;
      }
      const timeOverlaps =
        input.schedule.startTime < trainingClass.endTime &&
        trainingClass.startTime < input.schedule.endTime;
      if (!timeOverlaps) return false;

      const sameTeacher =
        input.teacherId !== null && trainingClass.teacherId === input.teacherId;
      const existingRoomName = trainingClass.roomName
        ?.trim()
        .toLocaleLowerCase('vi');
      const sameRoom =
        (input.schedule.roomId !== null &&
          trainingClass.roomId === input.schedule.roomId) ||
        (roomName !== '' && existingRoomName === roomName);
      return sameTeacher || sameRoom;
    });

    if (conflict) {
      const sameTeacher =
        input.teacherId !== null && conflict.teacherId === input.teacherId;
      const sameRoom =
        (input.schedule.roomId !== null &&
          conflict.roomId === input.schedule.roomId) ||
        (roomName !== '' &&
          conflict.roomName?.trim().toLocaleLowerCase('vi') === roomName);
      const reason =
        sameTeacher && sameRoom
          ? 'giáo viên và phòng học đều đã được xếp lịch'
          : sameTeacher
            ? 'giáo viên đã được xếp lịch'
            : 'phòng học đã được sử dụng';
      throw new ConflictException(
        `Lịch học bị trùng với lớp ${conflict.code} (${conflict.name}): ${reason}`,
      );
    }
  }

  private hasPrismaCode(error: unknown, code: string): boolean {
    return (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === code
    );
  }

  private async withSerializableRetry<T>(
    operation: (transaction: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    const maxAttempts = 3;

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        return await this.prisma.$transaction(operation, {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        });
      } catch (error) {
        if (!this.hasPrismaCode(error, 'P2034')) {
          throw error;
        }

        if (attempt === maxAttempts) {
          throw new ConflictException(
            'Lịch lớp vừa thay đổi đồng thời. Vui lòng tải lại và thử lại.',
          );
        }
      }
    }

    throw new ConflictException('Không thể cập nhật lịch lớp. Vui lòng thử lại.');
  }
}
