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
  PaymentStatus,
  UserRole,
} from '../generated/prisma/enums';
import { Prisma } from '../generated/prisma/client';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { applicableTuition, requireTuitionAmount } from './tuition-amount';
import { AdjustTuitionDto } from './dto/adjust-tuition.dto';
import { PendingOfflinePaymentsQueryDto } from './dto/pending-offline-payments-query.dto';
import { VnpayPaymentsQueryDto } from './dto/vnpay-payments-query.dto';

const OFFLINE_PAYMENT_PROVIDERS = ['OFFLINE', 'CASH', 'BANK_TRANSFER'] as const;

@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly notifications?: NotificationsService,
  ) {}

  async create(
    payerId: string,
    dto: CreatePaymentDto,
    payerRole?: UserRole,
  ) {
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      try {
        const payment = await this.prisma.$transaction(
          async (transaction) => {
            const enrollment = await transaction.enrollment.findFirst({
              where:
                payerRole === UserRole.PARENT
                  ? {
                      id: dto.enrollmentId,
                      student: {
                        is: {
                          studentParentLinks: { some: { parentId: payerId } },
                        },
                      },
                    }
                  : {
                      id: dto.enrollmentId,
                      studentId: payerId,
                    },
              include: { tuitionAdjustments: { select: { amount: true } } },
            });

            if (!enrollment) {
              throw new NotFoundException('Không tìm thấy đăng ký của học viên');
            }

            if (enrollment.status !== EnrollmentStatus.CONFIRMED) {
              throw new BadRequestException(
                'Chỉ đăng ký đã được trung tâm xác nhận mới có thể thanh toán',
              );
            }

            const existingPayment = await transaction.payment.findFirst({
              where: {
                enrollmentId: enrollment.id,
                status: { in: [PaymentStatus.PENDING, PaymentStatus.SUCCESS] },
              },
              orderBy: { createdAt: 'desc' },
            });

            if (existingPayment?.status === PaymentStatus.SUCCESS) {
              throw new ConflictException('Đăng ký này đã được thanh toán');
            }

            if (existingPayment) {
              const isExpiredVnpay =
                existingPayment.provider === 'VNPAY' &&
                existingPayment.status === PaymentStatus.PENDING &&
                Date.now() - existingPayment.createdAt.getTime() >= 15 * 60_000;
              if (isExpiredVnpay) {
                const cancelled = await transaction.payment.updateMany({
                  where: {
                    id: existingPayment.id,
                    status: PaymentStatus.PENDING,
                    provider: 'VNPAY',
                  },
                  data: { status: PaymentStatus.CANCELLED },
                });
                if (cancelled.count !== 1) {
                  throw new ConflictException(
                    'Phiếu học phí vừa được xử lý đồng thời. Vui lòng tải lại trang.',
                  );
                }
              } else {
                throw new ConflictException(
                  'Đăng ký này đã có giao dịch đang chờ thanh toán',
                );
              }
            }

            return transaction.payment.create({
              data: {
                enrollmentId: enrollment.id,
                amount: requireTuitionAmount(enrollment),
                provider: 'OFFLINE',
              },
              include: {
                enrollment: {
                  include: {
                    trainingClass: {
                      include: {
                        course: {
                          select: { code: true, name: true },
                        },
                      },
                    },
                  },
                },
              },
            });
          },
          { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
        );
        await this.notifications?.notifyRoles(
          [UserRole.ADMIN, UserRole.TRAINING_STAFF],
          {
            type: NotificationType.PAYMENT_REQUESTED,
            sourceType: NotificationSource.PAYMENT,
            sourceId: payment.id,
            dedupeKey: `payment:${payment.id}:requested`,
            title: 'Phiếu học phí mới',
            message: 'Có phiếu học phí ngoại tuyến đang chờ trung tâm ghi nhận.',
            hrefByRole: {
              [UserRole.ADMIN]: '#staff-payments',
              [UserRole.TRAINING_STAFF]: '#staff-payments',
            },
          },
        );
        return payment;
      } catch (error) {
        if (!this.hasPrismaCode(error, 'P2034')) {
          throw error;
        }

        if (attempt === 3) {
          throw new ConflictException(
            'Phiếu học phí vừa có thay đổi đồng thời. Vui lòng tải lại và thử lại.',
          );
        }
      }
    }

    throw new ConflictException('Không thể tạo phiếu học phí. Vui lòng thử lại.');
  }

  findPendingForStaff() {
    return this.prisma.payment.findMany({
      where: {
        status: PaymentStatus.PENDING,
        provider: { in: [...OFFLINE_PAYMENT_PROVIDERS] },
      },
      orderBy: { createdAt: 'asc' },
      include: {
        enrollment: {
          include: {
            student: {
              select: { id: true, fullName: true, email: true },
            },
            trainingClass: {
              include: {
                course: {
                  select: { code: true, name: true },
                },
              },
            },
          },
        },
      },
    });
  }

  async adjustTuition(enrollmentId: string, actorId: string, dto: AdjustTuitionDto) {
    const reason = dto.reason.trim();
    try {
      return await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "Enrollment" WHERE "id" = ${enrollmentId} FOR UPDATE`;
        const enrollment = await tx.enrollment.findUnique({
          where: { id: enrollmentId },
          include: { tuitionAdjustments: true },
        });
        if (!enrollment) throw new NotFoundException('Không tìm thấy ghi danh.');
        const replay = await tx.tuitionAdjustment.findUnique({ where: { requestKey: dto.requestKey } });
        if (replay) {
          const recorded = replay.kind === 'VERIFY' ? enrollment.tuitionAtEnrollment : replay.amount.negated();
          if (replay.enrollmentId === enrollmentId && replay.actorId === actorId && replay.kind === dto.kind &&
              replay.reason === reason && recorded?.equals(dto.amount)) return { id: replay.id };
          throw new ConflictException('Mã yêu cầu đã được sử dụng cho một quyết định khác.');
        }
        if (enrollment.status !== EnrollmentStatus.CONFIRMED && enrollment.status !== EnrollmentStatus.COMPLETED) {
          throw new BadRequestException('Chỉ điều chỉnh ghi danh đã xác nhận hoặc hoàn tất.');
        }
        if (dto.kind === 'VERIFY') {
          if (enrollment.tuitionAtEnrollment !== null) throw new ConflictException('Mức học phí gốc đã được ghi nhận.');
          await tx.enrollment.update({ where: { id: enrollmentId }, data: { tuitionAtEnrollment: dto.amount } });
        } else {
          const tuition = applicableTuition(enrollment);
          if (tuition === null) throw new ConflictException('Cần xác minh mức học phí gốc trước.');
          if (dto.amount <= 0 || tuition.lessThan(dto.amount)) throw new BadRequestException('Mức ưu đãi phải lớn hơn 0 và không vượt học phí còn áp dụng.');
          const issued = await tx.payment.findFirst({
            where: { enrollmentId, status: { in: [PaymentStatus.PENDING, PaymentStatus.SUCCESS, PaymentStatus.REFUNDED] } },
            select: { id: true },
          });
          if (issued) throw new ConflictException('Ghi danh đã có phiếu đang chờ, đã thu hoặc đã hoàn tiền.');
        }
        return tx.tuitionAdjustment.create({
          data: { requestKey: dto.requestKey, enrollmentId, actorId, reason, kind: dto.kind, amount: dto.kind === 'DISCOUNT' ? -dto.amount : 0 },
          select: { id: true },
        });
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if (this.hasPrismaCode(error, 'P2034') || this.hasPrismaCode(error, 'P2002')) {
        throw new ConflictException('Có cập nhật đồng thời. Vui lòng thử lại yêu cầu.');
      }
      throw error;
    }
  }

  async findPendingForStaffPage(query: PendingOfflinePaymentsQueryDto) {
    const pageSize = query.pageSize ?? 20;
    const requestedPage = query.page ?? 1;
    const createdAt = this.getCreatedAtFilter(query.createdFrom, query.createdTo);
    const where: Prisma.PaymentWhereInput = {
      status: PaymentStatus.PENDING,
      provider: { in: [...OFFLINE_PAYMENT_PROVIDERS] },
      ...(createdAt && { createdAt }),
      ...(query.q && {
        enrollment: {
          is: {
            OR: [
              { student: { is: { fullName: { contains: query.q, mode: 'insensitive' } } } },
              { student: { is: { email: { contains: query.q, mode: 'insensitive' } } } },
              { trainingClass: { is: { code: { contains: query.q, mode: 'insensitive' } } } },
              { trainingClass: { is: { name: { contains: query.q, mode: 'insensitive' } } } },
              { trainingClass: { is: { course: { is: { code: { contains: query.q, mode: 'insensitive' } } } } } },
              { trainingClass: { is: { course: { is: { name: { contains: query.q, mode: 'insensitive' } } } } } },
            ],
          },
        },
      }),
    };
    const total = await this.prisma.payment.count({ where });
    const totalPages = Math.ceil(total / pageSize);
    const page = totalPages === 0 ? 1 : Math.min(requestedPage, totalPages);
    const items = await this.prisma.payment.findMany({
      where,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        enrollment: {
          include: {
            student: { select: { id: true, fullName: true, email: true } },
            trainingClass: {
              include: { course: { select: { code: true, name: true } } },
            },
          },
        },
      },
    });

    return { items, total, page, pageSize, totalPages };
  }

  async findVnpayAttemptsForStaffPage(query: VnpayPaymentsQueryDto) {
    const pageSize = query.pageSize ?? 20;
    const requestedPage = query.page ?? 1;
    const where: Prisma.PaymentWhereInput = {
      provider: 'VNPAY',
      ...(query.status && { status: query.status }),
      ...(query.q && {
        enrollment: {
          is: {
            OR: [
              { student: { is: { fullName: { contains: query.q, mode: 'insensitive' } } } },
              { student: { is: { email: { contains: query.q, mode: 'insensitive' } } } },
              { trainingClass: { is: { code: { contains: query.q, mode: 'insensitive' } } } },
              { trainingClass: { is: { name: { contains: query.q, mode: 'insensitive' } } } },
              { trainingClass: { is: { course: { is: { code: { contains: query.q, mode: 'insensitive' } } } } } },
              { trainingClass: { is: { course: { is: { name: { contains: query.q, mode: 'insensitive' } } } } } },
            ],
          },
        },
      }),
    };
    const total = await this.prisma.payment.count({ where });
    const totalPages = Math.ceil(total / pageSize);
    const page = totalPages === 0 ? 1 : Math.min(requestedPage, totalPages);
    const items = await this.prisma.payment.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        amount: true,
        currency: true,
        provider: true,
        status: true,
        createdAt: true,
        paidAt: true,
        enrollment: {
          select: {
            student: { select: { id: true, fullName: true, email: true } },
            trainingClass: {
              select: {
                code: true,
                name: true,
                course: { select: { code: true, name: true } },
              },
            },
          },
        },
      },
    });

    return { items, total, page, pageSize, totalPages };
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

  async recordOfflinePayment(id: string) {
    const recorded = await this.prisma.$transaction(
      async (transaction) => {
        const payment = await transaction.payment.findUnique({
          where: { id },
          select: { id: true, enrollmentId: true, provider: true, status: true },
        });

        if (!payment) {
          throw new NotFoundException('Không tìm thấy phiếu thanh toán');
        }

        if (
          !OFFLINE_PAYMENT_PROVIDERS.includes(payment.provider as (typeof OFFLINE_PAYMENT_PROVIDERS)[number]) ||
          payment.status !== PaymentStatus.PENDING
        ) {
          throw new BadRequestException(
            'Chỉ có thể ghi nhận phiếu ngoại tuyến đang chờ thanh toán',
          );
        }

        await transaction.$queryRaw(
          Prisma.sql`SELECT "id" FROM "Enrollment" WHERE "id" = ${payment.enrollmentId} FOR UPDATE`,
        );

        const enrollment = await transaction.enrollment.findUnique({
          where: { id: payment.enrollmentId },
          select: {
            id: true,
            status: true,
            tuitionAtEnrollment: true,
            tuitionAdjustments: { select: { amount: true } },
          },
        });

        if (
          !enrollment ||
          (enrollment.status !== EnrollmentStatus.CONFIRMED &&
            enrollment.status !== EnrollmentStatus.COMPLETED)
        ) {
          throw new ConflictException(
            'Chỉ có thể ghi nhận thanh toán cho ghi danh đang có hiệu lực.',
          );
        }

        const tuitionDue = applicableTuition(enrollment);
        if (tuitionDue !== null) {
          const paidAggregate = await transaction.payment.aggregate({
            where: {
              enrollmentId: enrollment.id,
              status: PaymentStatus.SUCCESS,
            },
            _sum: { amount: true },
          });
          const paidTotal = new Prisma.Decimal(
            paidAggregate._sum.amount?.toString() ?? '0',
          );
          if (tuitionDue.minus(paidTotal).lte(0)) {
            throw new ConflictException('Ghi danh này đã được thanh toán đầy đủ.');
          }
        }

        const result = await transaction.payment.updateMany({
          where: {
            id,
            provider: { in: [...OFFLINE_PAYMENT_PROVIDERS] },
            status: PaymentStatus.PENDING,
          },
          data: {
            status: PaymentStatus.SUCCESS,
            paidAt: new Date(),
          },
        });

        if (result.count !== 1) {
          throw new ConflictException(
            'Phiếu thanh toán vừa được xử lý. Vui lòng tải lại danh sách.',
          );
        }

        return transaction.payment.findUniqueOrThrow({
          where: { id },
          include: {
            enrollment: {
              select: {
                studentId: true,
                trainingClass: { select: { code: true, name: true } },
              },
            },
          },
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
    await this.notifications?.notifyStudentAndParents(
      recorded.enrollment.studentId,
      {
        type: NotificationType.PAYMENT_RECORDED,
        sourceType: NotificationSource.PAYMENT,
        sourceId: recorded.id,
        dedupeKey: `payment:${recorded.id}:recorded`,
        title: 'Học phí đã được ghi nhận',
        message: `Trung tâm đã ghi nhận học phí lớp ${recorded.enrollment.trainingClass.code}.`,
        hrefByRole: {
          [UserRole.STUDENT]: '#student-payments',
          [UserRole.PARENT]: '#parent-payments',
        },
      },
    );
    return recorded;
  }

  findAll(studentId: string) {
    return this.prisma.payment.findMany({
      where: {
        enrollment: { studentId },
      },
      orderBy: { createdAt: 'desc' },
      include: {
        enrollment: {
          include: {
            trainingClass: {
              include: {
                course: {
                  select: { code: true, name: true },
                },
              },
            },
          },
        },
      },
    });
  }

  async findOne(id: string, studentId: string) {
    const payment = await this.prisma.payment.findFirst({
      where: {
        id,
        enrollment: { studentId },
      },
      include: {
        enrollment: {
          include: {
            trainingClass: {
              include: {
                course: {
                  select: { code: true, name: true },
                },
              },
            },
          },
        },
      },
    });

    if (!payment) {
      throw new NotFoundException('Không tìm thấy giao dịch của học viên');
    }

    return payment;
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
