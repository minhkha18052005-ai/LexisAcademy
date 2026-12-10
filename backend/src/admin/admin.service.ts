import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { Prisma } from '../generated/prisma/client';
import {
  PaymentStatus,
  EnrollmentStatus,
  TrainingClassStatus,
  UserRole,
} from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { CreateAccountDto } from './dto/create-account.dto';
import { AdminAccountsQueryDto } from './dto/admin-accounts-query.dto';

export type AdminAccountSummary = {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  role: UserRole;
  isActive: boolean;
  createdAt: Date;
};

export type AdminAccountPage = {
  items: AdminAccountSummary[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

const roles = [
  UserRole.ADMIN,
  UserRole.TRAINING_STAFF,
  UserRole.TEACHER,
  UserRole.PARENT,
  UserRole.STUDENT,
];

@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}

  async getOverview() {
    const [
      totalAccounts,
      activeAccounts,
      activeCourses,
      classCounts,
      roleCounts,
      pendingEnrollments,
      pendingPayments,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.user.count({ where: { isActive: true } }),
      this.prisma.course.count({ where: { isActive: true } }),
      this.prisma.trainingClass.groupBy({
        by: ['status'],
        _count: { _all: true },
      }),
      this.prisma.user.groupBy({
        by: ['role', 'isActive'],
        _count: { _all: true },
      }),
      this.prisma.enrollment.count({ where: { status: EnrollmentStatus.PENDING } }),
      this.prisma.payment.count({ where: { status: PaymentStatus.PENDING } }),
    ]);

    const countClassStatus = (status: TrainingClassStatus) =>
      classCounts.find((entry) => entry.status === status)?._count._all ?? 0;
    const countRole = (role: UserRole, isActive?: boolean) =>
      roleCounts
        .filter((entry) => entry.role === role && (isActive === undefined || entry.isActive === isActive))
        .reduce((sum, entry) => sum + entry._count._all, 0);

    return {
      accounts: {
        total: totalAccounts,
        active: activeAccounts,
        inactive: totalAccounts - activeAccounts,
        byRole: roles.map((role) => ({
          role,
          total: countRole(role),
          active: countRole(role, true),
        })),
      },
      activeCourses,
      classes: {
        total: classCounts.reduce((sum, entry) => sum + entry._count._all, 0),
        planned: countClassStatus(TrainingClassStatus.PLANNED),
        open: countClassStatus(TrainingClassStatus.OPEN),
        inProgress: countClassStatus(TrainingClassStatus.IN_PROGRESS),
        completed: countClassStatus(TrainingClassStatus.COMPLETED),
        cancelled: countClassStatus(TrainingClassStatus.CANCELLED),
      },
      operations: { pendingEnrollments, pendingPayments },
    };
  }

  getAccounts() {
    return this.prisma.user.findMany({
      orderBy: [{ fullName: 'asc' }, { email: 'asc' }],
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
    });
  }

  async getAccountsPage(query: AdminAccountsQueryDto): Promise<AdminAccountPage> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const filters: Prisma.UserWhereInput[] = [];
    const search = query.q?.trim();

    if (search) {
      filters.push({
        OR: [
          { fullName: { contains: search, mode: 'insensitive' } },
          { email: { contains: search, mode: 'insensitive' } },
          { phone: { contains: search, mode: 'insensitive' } },
        ],
      });
    }

    if (query.role) {
      filters.push({ role: query.role });
    }

    if (query.status) {
      filters.push({ isActive: query.status === 'active' });
    }

    if (query.createdFrom && query.createdTo && query.createdFrom > query.createdTo) {
      throw new BadRequestException('Ngày bắt đầu không được sau ngày kết thúc');
    }

    if (query.createdFrom || query.createdTo) {
      const createdAt: Prisma.DateTimeFilter = {};
      if (query.createdFrom) {
        createdAt.gte = new Date(`${query.createdFrom}T00:00:00.000Z`);
      }
      if (query.createdTo) {
        const [year, month, day] = query.createdTo.split('-').map(Number);
        createdAt.lt = new Date(Date.UTC(year, month - 1, day + 1));
      }
      filters.push({ createdAt });
    }

    const where: Prisma.UserWhereInput = filters.length > 0 ? { AND: filters } : {};
    const sortBy = query.sortBy ?? 'fullName';
    const sortOrder = query.sortOrder ?? (sortBy === 'createdAt' ? 'desc' : 'asc');
    const sortField: Record<NonNullable<AdminAccountsQueryDto['sortBy']>, string> = {
      fullName: 'fullName',
      email: 'email',
      role: 'role',
      createdAt: 'createdAt',
      isActive: 'isActive',
    };
    const orderBy: Prisma.UserOrderByWithRelationInput[] = [
      { [sortField[sortBy]]: sortOrder },
      { fullName: 'asc' },
      { email: 'asc' },
      { id: 'asc' },
    ];

    const select = {
      id: true,
      fullName: true,
      email: true,
      phone: true,
      role: true,
      isActive: true,
      createdAt: true,
    } as const;

    const [items, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        orderBy,
        skip: (page - 1) * pageSize,
        take: pageSize,
        select,
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      items,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  async createAccount(dto: CreateAccountDto) {
    const email = dto.email.trim().toLowerCase();
    const fullName = dto.fullName.trim();
    const studentIds = dto.studentIds ?? [];

    if (fullName.length < 2) {
      throw new BadRequestException('Họ và tên phải có ít nhất 2 ký tự');
    }

    if (dto.role === UserRole.PARENT && studentIds.length === 0) {
      throw new BadRequestException(
        'Cần liên kết ít nhất một học viên cho tài khoản phụ huynh',
      );
    }

    if (dto.role !== UserRole.PARENT && studentIds.length > 0) {
      throw new BadRequestException(
        'Chỉ tài khoản phụ huynh mới được liên kết với học viên',
      );
    }

    if (new Set(studentIds).size !== studentIds.length) {
      throw new BadRequestException('Danh sách học viên không được trùng lặp');
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);
    const data = {
      fullName,
      email,
      passwordHash,
      phone: dto.phone?.trim() || null,
      role: dto.role,
    };
    const select = {
      id: true,
      fullName: true,
      email: true,
      phone: true,
      role: true,
      isActive: true,
      createdAt: true,
    } as const;

    try {
      if (dto.role === UserRole.PARENT) {
        return await this.prisma.$transaction(async (transaction) => {
          const students = await transaction.user.findMany({
            where: {
              id: { in: studentIds },
              role: UserRole.STUDENT,
              isActive: true,
            },
            select: { id: true },
          });

          if (students.length !== studentIds.length) {
            throw new BadRequestException(
              'Chỉ có thể liên kết với các tài khoản học viên đang hoạt động',
            );
          }

          return transaction.user.create({
            data: {
              ...data,
              parentLinks: {
                create: students.map(({ id }) => ({ studentId: id })),
              },
            },
            select,
          });
        });
      }

      return await this.prisma.user.create({ data, select });
    } catch (error) {
      if (this.hasPrismaCode(error, 'P2002')) {
        throw new ConflictException('Email đã được sử dụng');
      }
      throw error;
    }
  }

  async updateAccountStatus(accountId: string, isActive: boolean, actorId: string) {
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      try {
        return await this.prisma.$transaction(
          async (transaction) => {
            const account = await transaction.user.findUnique({
              where: { id: accountId },
              select: { id: true, role: true, isActive: true },
            });

            if (!account) {
              throw new NotFoundException('Không tìm thấy tài khoản');
            }

            if (account.id === actorId && !isActive) {
              throw new BadRequestException(
                'Bạn không thể tạm khóa tài khoản của chính mình',
              );
            }

            if (
              account.role === UserRole.ADMIN &&
              account.isActive &&
              !isActive
            ) {
              const activeAdmins = await transaction.user.count({
                where: { role: UserRole.ADMIN, isActive: true },
              });

              if (activeAdmins <= 1) {
                throw new BadRequestException(
                  'Không thể tạm khóa quản trị viên đang hoạt động cuối cùng',
                );
              }
            }

            return transaction.user.update({
              where: { id: accountId },
              data: { isActive },
              select: {
                id: true,
                fullName: true,
                email: true,
                phone: true,
                role: true,
                isActive: true,
                createdAt: true,
              },
            });
          },
          { isolationLevel: 'Serializable' },
        );
      } catch (error) {
        if (!this.hasPrismaCode(error, 'P2034')) {
          throw error;
        }

        if (attempt === 3) {
          throw new ConflictException(
            'Tài khoản đang được cập nhật đồng thời. Vui lòng tải lại và thử lại.',
          );
        }
      }
    }

    throw new ConflictException('Không thể cập nhật trạng thái tài khoản. Vui lòng thử lại.');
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
