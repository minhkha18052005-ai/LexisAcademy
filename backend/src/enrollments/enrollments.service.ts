import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  AdmissionLeadStatus,
  EnrollmentStatus,
  NotificationSource,
  NotificationType,
  TrainingClassStatus,
  UserRole,
} from '../generated/prisma/enums';
import { Prisma } from '../generated/prisma/client';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateEnrollmentDto } from './dto/create-enrollment.dto';
import { PendingEnrollmentsQueryDto } from './dto/pending-enrollments-query.dto';

@Injectable()
export class EnrollmentsService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly notifications?: NotificationsService,
  ) {}

  async create(studentId: string, dto: CreateEnrollmentDto) {
    const maxAttempts = 3;

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        const created = await this.prisma.$transaction(
          async (transaction) => {
            // Serialize seat allocation per class so simultaneous requests
            // cannot jump the FIFO queue or oversubscribe capacity.
            await transaction.$queryRaw(
              Prisma.sql`SELECT "id" FROM "TrainingClass" WHERE "id" = ${dto.trainingClassId} FOR UPDATE`,
            );
            const trainingClass = await transaction.trainingClass.findUnique({
              where: { id: dto.trainingClassId },
              select: {
                id: true,
                status: true,
                capacity: true,
                course: { select: { tuitionFee: true } },
                startDate: true,
                endDate: true,
                weekday: true,
                startTime: true,
                endTime: true,
              },
            });

            if (!trainingClass) {
              throw new NotFoundException('Không tìm thấy lớp học');
            }

            if (trainingClass.status !== TrainingClassStatus.OPEN) {
              throw new BadRequestException('Lớp học chưa mở đăng ký');
            }

            const existing = await transaction.enrollment.findUnique({
              where: {
                studentId_trainingClassId: {
                  studentId,
                  trainingClassId: dto.trainingClassId,
                },
              },
            });

            if (existing) {
              throw new ConflictException('Học viên đã đăng ký lớp này');
            }

            if (
              trainingClass.weekday &&
              trainingClass.startTime &&
              trainingClass.endTime
            ) {
              const conflictingEnrollment = await transaction.enrollment.findFirst({
                where: {
                  studentId,
                  status: {
                    in: [EnrollmentStatus.PENDING, EnrollmentStatus.CONFIRMED],
                  },
                  trainingClassId: { not: dto.trainingClassId },
                  trainingClass: {
                    is: {
                      status: {
                        notIn: [
                          TrainingClassStatus.CANCELLED,
                          TrainingClassStatus.COMPLETED,
                        ],
                      },
                      weekday: trainingClass.weekday,
                      startDate: { lte: trainingClass.endDate },
                      endDate: { gte: trainingClass.startDate },
                      startTime: { lt: trainingClass.endTime },
                      endTime: { gt: trainingClass.startTime },
                    },
                  },
                },
                select: { id: true },
              });

              if (conflictingEnrollment) {
                throw new ConflictException(
                  'Lịch học bị trùng với lớp đã đăng ký của bạn',
                );
              }
            }

            const enrolledCount = await transaction.enrollment.count({
              where: {
                trainingClassId: dto.trainingClassId,
                status: {
                  in: [EnrollmentStatus.PENDING, EnrollmentStatus.CONFIRMED],
                },
              },
            });

            const earlierWaitlist = await transaction.enrollment.findFirst({
              where: {
                trainingClassId: dto.trainingClassId,
                status: EnrollmentStatus.WAITLISTED,
              },
              select: { id: true },
            });
            const status =
              enrolledCount >= trainingClass.capacity || earlierWaitlist
                ? EnrollmentStatus.WAITLISTED
                : EnrollmentStatus.PENDING;

            return transaction.enrollment.create({
              data: {
                studentId,
                trainingClassId: dto.trainingClassId,
                status,
                tuitionAtEnrollment: trainingClass.course.tuitionFee,
              },
              include: {
                trainingClass: {
                  include: {
                    course: {
                      select: { code: true, name: true },
                    },
                  },
                },
              },
            });
          },
          { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
        );
        if (created.status === EnrollmentStatus.WAITLISTED) {
          const waitlistEvent = {
            type: NotificationType.ENROLLMENT_REQUESTED,
            sourceType: NotificationSource.ENROLLMENT,
            sourceId: created.id,
            dedupeKey: `enrollment:${created.id}:waitlisted`,
            title: 'Đã vào danh sách chờ',
            message: 'Lớp đã đủ chỗ hoặc đang có người chờ trước bạn. Yêu cầu được xếp theo thứ tự gửi.',
            hrefByRole: {
              [UserRole.ADMIN]: '#staff-enrollments',
              [UserRole.TRAINING_STAFF]: '#staff-enrollments',
              [UserRole.STUDENT]: '#student-enrollments',
              [UserRole.PARENT]: '#parent-enrollments',
            },
          };
          await this.notifications?.notifyRoles(
            [UserRole.ADMIN, UserRole.TRAINING_STAFF],
            waitlistEvent,
          );
          await this.notifications?.notifyStudentAndParents(
            created.studentId,
            waitlistEvent,
          );
        } else {
          await this.notifications?.notifyRoles(
            [UserRole.ADMIN, UserRole.TRAINING_STAFF],
            {
              type: NotificationType.ENROLLMENT_REQUESTED,
              sourceType: NotificationSource.ENROLLMENT,
              sourceId: created.id,
              dedupeKey: `enrollment:${created.id}:requested`,
              title: 'Yêu cầu ghi danh mới',
              message: 'Có yêu cầu ghi danh mới đang chờ trung tâm xử lý.',
              hrefByRole: {
                [UserRole.ADMIN]: '#staff-enrollments',
                [UserRole.TRAINING_STAFF]: '#staff-enrollments',
              },
            },
          );
        }
        return created;
      } catch (error) {
        if (this.hasPrismaCode(error, 'P2002')) {
          throw new ConflictException('Học viên đã đăng ký lớp này');
        }

        if (!this.hasPrismaCode(error, 'P2034')) {
          throw error;
        }

        if (attempt === maxAttempts) {
          throw new ConflictException(
            'Lớp học vừa có thay đổi đồng thời. Vui lòng tải lại và thử lại.',
          );
        }
      }
    }

    throw new ConflictException('Không thể hoàn tất ghi danh. Vui lòng thử lại.');
  }

    findPending() {
    return this.prisma.enrollment.findMany({
      where: { status: EnrollmentStatus.PENDING },
      orderBy: { enrolledAt: 'asc' },
      include: {
        student: {
          select: { id: true, fullName: true, email: true },
        },
        trainingClass: {
          include: {
            course: {
              select: { code: true, name: true },
            },
            teacher: { select: { fullName: true } },
          },
        },
      },
    });
  }

  async findPendingPage(query: PendingEnrollmentsQueryDto) {
    const pageSize = query.pageSize ?? 20;
    const requestedPage = query.page ?? 1;
    const createdAt = this.getCreatedAtFilter(query.createdFrom, query.createdTo);
    const where: Prisma.EnrollmentWhereInput = {
      status: EnrollmentStatus.PENDING,
      ...(createdAt && { createdAt }),
      ...(query.q && {
        OR: [
          { student: { is: { fullName: { contains: query.q, mode: 'insensitive' } } } },
          { student: { is: { email: { contains: query.q, mode: 'insensitive' } } } },
          { trainingClass: { is: { code: { contains: query.q, mode: 'insensitive' } } } },
          { trainingClass: { is: { name: { contains: query.q, mode: 'insensitive' } } } },
          { trainingClass: { is: { course: { is: { code: { contains: query.q, mode: 'insensitive' } } } } } },
          { trainingClass: { is: { course: { is: { name: { contains: query.q, mode: 'insensitive' } } } } } },
        ],
      }),
    };
    const total = await this.prisma.enrollment.count({ where });
    const totalPages = Math.ceil(total / pageSize);
    const page = totalPages === 0 ? 1 : Math.min(requestedPage, totalPages);
    const items = await this.prisma.enrollment.findMany({
      where,
      orderBy: [{ enrolledAt: 'asc' }, { id: 'asc' }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        student: { select: { id: true, fullName: true, email: true } },
        trainingClass: {
          include: { course: { select: { code: true, name: true } } },
        },
      },
    });

    return { items, total, page, pageSize, totalPages };
  }

  async findWaitlistedPage(query: PendingEnrollmentsQueryDto) {
    const pageSize = query.pageSize ?? 20;
    const requestedPage = query.page ?? 1;
    const createdAt = this.getCreatedAtFilter(query.createdFrom, query.createdTo);
    const where: Prisma.EnrollmentWhereInput = {
      status: EnrollmentStatus.WAITLISTED,
      ...(createdAt && { createdAt }),
      ...(query.q && {
        OR: [
          { student: { is: { fullName: { contains: query.q, mode: 'insensitive' } } } },
          { student: { is: { email: { contains: query.q, mode: 'insensitive' } } } },
          { trainingClass: { is: { code: { contains: query.q, mode: 'insensitive' } } } },
          { trainingClass: { is: { name: { contains: query.q, mode: 'insensitive' } } } },
          { trainingClass: { is: { course: { is: { code: { contains: query.q, mode: 'insensitive' } } } } } },
          { trainingClass: { is: { course: { is: { name: { contains: query.q, mode: 'insensitive' } } } } } },
        ],
      }),
    };
    const total = await this.prisma.enrollment.count({ where });
    const totalPages = Math.ceil(total / pageSize);
    const page = totalPages === 0 ? 1 : Math.min(requestedPage, totalPages);
    const items = await this.prisma.enrollment.findMany({
      where,
      orderBy: [
        { trainingClassId: 'asc' },
        { enrolledAt: 'asc' },
        { id: 'asc' },
      ],
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        student: { select: { id: true, fullName: true, email: true } },
        trainingClass: {
          include: { course: { select: { code: true, name: true } } },
        },
      },
    });

    return { items, total, page, pageSize, totalPages };
  }

  async promoteNextWaitlisted(trainingClassId: string) {
    const promoted = await this.prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw(
        Prisma.sql`SELECT "id" FROM "TrainingClass" WHERE "id" = ${trainingClassId} FOR UPDATE`,
      );

      const trainingClass = await transaction.trainingClass.findUnique({
        where: { id: trainingClassId },
        select: { id: true, status: true, capacity: true },
      });
      if (!trainingClass) throw new NotFoundException('Không tìm thấy lớp học');
      if (trainingClass.status !== TrainingClassStatus.OPEN) {
        throw new BadRequestException('Lớp học không còn mở ghi danh');
      }

      const next = await transaction.enrollment.findFirst({
        where: {
          trainingClassId,
          status: EnrollmentStatus.WAITLISTED,
        },
        orderBy: [{ enrolledAt: 'asc' }, { id: 'asc' }],
        select: { id: true, studentId: true },
      });
      if (!next) throw new NotFoundException('Lớp hiện không có học viên trong danh sách chờ');

      const activeCount = await transaction.enrollment.count({
        where: {
          trainingClassId,
          status: { in: [EnrollmentStatus.PENDING, EnrollmentStatus.CONFIRMED] },
        },
      });
      if (activeCount >= trainingClass.capacity) {
        throw new ConflictException('Lớp chưa có chỗ trống để mời học viên tiếp theo');
      }

      const result = await transaction.enrollment.updateMany({
        where: { id: next.id, status: EnrollmentStatus.WAITLISTED },
        data: { status: EnrollmentStatus.PENDING },
      });
      if (result.count === 0) {
        throw new ConflictException('Hàng chờ vừa thay đổi. Hãy tải lại danh sách.');
      }

      return transaction.enrollment.findUniqueOrThrow({
        where: { id: next.id },
        select: { id: true, studentId: true, trainingClassId: true },
      });
    });

    const event = {
      type: NotificationType.ENROLLMENT_REQUESTED,
      sourceType: NotificationSource.ENROLLMENT,
      sourceId: promoted.id,
      dedupeKey: `enrollment:${promoted.id}:waitlist-promoted`,
      title: 'Đã đến lượt ghi danh',
      message: 'Lớp đã có chỗ trống. Yêu cầu của bạn đang chờ trung tâm xác nhận.',
      hrefByRole: {
        [UserRole.ADMIN]: '#staff-enrollments',
        [UserRole.TRAINING_STAFF]: '#staff-enrollments',
        [UserRole.STUDENT]: '#student-enrollments',
        [UserRole.PARENT]: '#parent-enrollments',
      },
    };
    await this.notifications?.notifyRoles(
      [UserRole.ADMIN, UserRole.TRAINING_STAFF],
      event,
    );
    await this.notifications?.notifyStudentAndParents(promoted.studentId, event);
    return { id: promoted.id, status: EnrollmentStatus.PENDING };
  }

  private getCreatedAtFilter(createdFrom?: string, createdTo?: string) {
    if (!createdFrom && !createdTo) return undefined;
    const from = createdFrom ? new Date(`${createdFrom}T00:00:00.000Z`) : undefined;
    const to = createdTo ? new Date(`${createdTo}T23:59:59.999Z`) : undefined;
    if (from && to && from > to) {
      throw new BadRequestException('Ngày bắt đầu phải trước hoặc bằng ngày kết thúc');
    }
    return { ...(from && { gte: from }), ...(to && { lte: to }) };
  }

  async confirm(id: string) {
    const enrollmentReference = await this.prisma.enrollment.findUnique({
      where: { id },
      select: { trainingClassId: true },
    });

    if (!enrollmentReference) {
      throw new NotFoundException('Không tìm thấy đăng ký của học viên');
    }

    const confirmed = await this.prisma.$transaction(async (transaction) => {
      // Coordinate confirmation with class state updates so a close/cancel
      // cannot commit between the OPEN check and the enrollment update.
      await transaction.$queryRaw(
        Prisma.sql`SELECT "id" FROM "TrainingClass" WHERE "id" = ${enrollmentReference.trainingClassId} FOR UPDATE`,
      );

      const enrollment = await transaction.enrollment.findUnique({
        where: { id },
        select: {
          id: true,
          status: true,
          trainingClass: { select: { status: true } },
        },
      });

      if (!enrollment) {
        throw new NotFoundException('Không tìm thấy đăng ký của học viên');
      }

      if (enrollment.status !== EnrollmentStatus.PENDING) {
        throw new BadRequestException(
          'Chỉ có thể xác nhận đăng ký đang chờ xử lý',
        );
      }

      if (enrollment.trainingClass.status !== TrainingClassStatus.OPEN) {
        throw new BadRequestException(
          'Không thể xác nhận vì lớp không còn mở ghi danh',
        );
      }

      const result = await transaction.enrollment.updateMany({
        where: {
          id,
          status: EnrollmentStatus.PENDING,
          trainingClass: { is: { status: TrainingClassStatus.OPEN } },
        },
        data: { status: EnrollmentStatus.CONFIRMED },
      });

      if (result.count === 0) {
        const latest = await transaction.enrollment.findUnique({
          where: { id },
          select: {
            status: true,
            trainingClass: { select: { status: true } },
          },
        });

        if (!latest) {
          throw new NotFoundException('Không tìm thấy đăng ký của học viên');
        }
        if (latest.status !== EnrollmentStatus.PENDING) {
          throw new BadRequestException(
            'Yêu cầu ghi danh vừa được xử lý bởi nhân viên khác',
          );
        }
        throw new BadRequestException(
          'Không thể xác nhận vì lớp không còn mở ghi danh',
        );
      }

      await transaction.admissionLead.updateMany({
        where: {
          linkedEnrollmentId: id,
          status: AdmissionLeadStatus.ENROLLMENT_PENDING,
        },
        data: { status: AdmissionLeadStatus.ENROLLED },
      });

      return transaction.enrollment.findUniqueOrThrow({ where: { id } });
    });
    await this.notifications?.notifyStudentAndParents(confirmed.studentId, {
      type: NotificationType.ENROLLMENT_CONFIRMED,
      sourceType: NotificationSource.ENROLLMENT,
      sourceId: confirmed.id,
      dedupeKey: `enrollment:${confirmed.id}:confirmed`,
      title: 'Ghi danh đã được xác nhận',
      message: 'Trung tâm đã xác nhận yêu cầu ghi danh của bạn.',
      hrefByRole: {
        [UserRole.STUDENT]: '#student-enrollments',
        [UserRole.PARENT]: '#parent-enrollments',
      },
    });
    return confirmed;
  }
  
  findAll(studentId: string) {
    return this.prisma.enrollment.findMany({
      where: { studentId },
      orderBy: { enrolledAt: 'desc' },
      include: {
        tuitionAdjustments: {
          orderBy: { createdAt: 'desc' },
          select: { id: true, kind: true, amount: true, reason: true },
        },
        trainingClass: {
          include: {
            course: {
              select: { code: true, name: true },
            },
            teacher: { select: { fullName: true } },
          },
        },
      },
    });
  }

  async findOne(id: string, studentId: string) {
    const enrollment = await this.prisma.enrollment.findFirst({
      where: { id, studentId },
      include: {
        trainingClass: {
          include: {
            course: {
              select: { code: true, name: true },
            },
            teacher: { select: { fullName: true } },
          },
        },
      },
    });

    if (!enrollment) {
      throw new NotFoundException('Không tìm thấy đăng ký của học viên');
    }

    return enrollment;
  }

  async remove(id: string, studentId: string) {
    const enrollment = await this.prisma.enrollment.findFirst({
      where: { id, studentId },
      select: { id: true, trainingClassId: true, status: true },
    });

    if (!enrollment) {
      throw new NotFoundException('Không tìm thấy đăng ký của học viên');
    }

    if (
      enrollment.status !== EnrollmentStatus.PENDING &&
      enrollment.status !== EnrollmentStatus.WAITLISTED
    ) {
      throw new BadRequestException(
        'Chỉ có thể hủy yêu cầu đang chờ xác nhận hoặc trong danh sách chờ',
      );
    }

    const result = await this.prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw(
        Prisma.sql`SELECT "id" FROM "TrainingClass" WHERE "id" = ${enrollment.trainingClassId} FOR UPDATE`,
      );
      return transaction.enrollment.updateMany({
        where: {
          id,
          studentId,
          status: enrollment.status,
        },
        data: { status: EnrollmentStatus.CANCELLED },
      });
    });

    if (result.count === 0) {
      throw new BadRequestException(
        'Yêu cầu ghi danh vừa được xử lý. Hãy tải lại danh sách.',
      );
    }

    const cancelled = await this.findOne(id, studentId);
    await this.notifications?.notifyRoles(
      [UserRole.ADMIN, UserRole.TRAINING_STAFF],
      {
        type: NotificationType.ENROLLMENT_CANCELLED,
        sourceType: NotificationSource.ENROLLMENT,
        sourceId: cancelled.id,
        dedupeKey: `enrollment:${cancelled.id}:cancelled`,
        title: 'Học viên đã rút yêu cầu ghi danh',
        message: 'Một yêu cầu ghi danh đang chờ đã được học viên hủy.',
        hrefByRole: {
          [UserRole.ADMIN]: '#staff-enrollments',
          [UserRole.TRAINING_STAFF]: '#staff-enrollments',
        },
      },
    );
    return cancelled;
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
