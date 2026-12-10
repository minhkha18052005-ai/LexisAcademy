import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { UserRole } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { RegisterUserDto } from './dto/register-user.dto';
import { CreateParentAccountDto } from './dto/create-parent-account.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { UpdateMyProfileDto } from './dto/update-my-profile.dto';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async register(dto: RegisterUserDto) {
    const email = dto.email.trim().toLowerCase();

    const existingUser = await this.prisma.user.findUnique({
      where: { email },
    });

    if (existingUser) {
      throw new ConflictException('Email đã được sử dụng');
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);

    try {
      const user = await this.prisma.user.create({
        data: {
          fullName: dto.fullName.trim(),
          email,
          passwordHash,
          phone: dto.phone?.trim() || null,
          role: UserRole.STUDENT,
        },
      });

      return {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        phone: user.phone,
        role: user.role,
        isActive: user.isActive,
        createdAt: user.createdAt,
      };
    } catch (error) {
      if (this.hasPrismaCode(error, 'P2002')) {
        throw new ConflictException('Email đã được sử dụng');
      }
      throw error;
    }
  }

  async createTeacher(dto: RegisterUserDto) {
    const email = dto.email.trim().toLowerCase();
    const existingUser = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });

    if (existingUser) {
      throw new ConflictException('Email đã được sử dụng');
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);

    try {
      const user = await this.prisma.user.create({
        data: {
          fullName: dto.fullName.trim(),
          email,
          passwordHash,
          phone: dto.phone?.trim() || null,
          role: UserRole.TEACHER,
        },
        select: { id: true, fullName: true, email: true },
      });

      return user;
    } catch (error) {
      if (this.hasPrismaCode(error, 'P2002')) {
        throw new ConflictException('Email đã được sử dụng');
      }
      throw error;
    }
  }

  async findByEmailForAuth(email: string) {
    return this.prisma.user.findUnique({
      where: { email: email.trim().toLowerCase() },
    });
  }

  findActiveByIdForAuth(id: string) {
    return this.prisma.user.findFirst({
      where: { id, isActive: true },
      select: { id: true, email: true, role: true },
    });
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, passwordHash: true, isActive: true },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException('Phiên đăng nhập không còn hợp lệ');
    }

    const currentPasswordMatches = await bcrypt.compare(
      dto.currentPassword,
      user.passwordHash,
    );
    if (!currentPasswordMatches) {
      throw new UnauthorizedException('Mật khẩu hiện tại không chính xác');
    }

    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException('Mật khẩu mới phải khác mật khẩu hiện tại');
    }

    const passwordHash = await bcrypt.hash(dto.newPassword, 12);
    await this.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash },
    });

    return { message: 'Đã đổi mật khẩu thành công' };
  }

  async updateMyProfile(userId: string, dto: UpdateMyProfileDto) {
    const fullName = dto.fullName.trim();
    if (!fullName) {
      throw new BadRequestException('Họ tên không được để trống');
    }

    const user = await this.prisma.user.findFirst({
      where: { id: userId, isActive: true },
      select: { id: true },
    });
    if (!user) {
      throw new UnauthorizedException('Phiên đăng nhập không còn hợp lệ');
    }

    return this.prisma.user.update({
      where: { id: user.id },
      data: {
        fullName,
        phone: dto.phone?.trim() || null,
      },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        role: true,
      },
    });
  }

  findActiveTeachers() {
    return this.prisma.user.findMany({
      where: { role: UserRole.TEACHER, isActive: true },
      orderBy: { fullName: 'asc' },
      select: { id: true, fullName: true, email: true },
    });
  }

  findActiveStudents() {
    return this.prisma.user.findMany({
      where: { role: UserRole.STUDENT, isActive: true },
      orderBy: { fullName: 'asc' },
      select: { id: true, fullName: true, email: true },
    });
  }

  findActiveParents() {
    return this.prisma.user.findMany({
      where: { role: UserRole.PARENT, isActive: true },
      orderBy: { fullName: 'asc' },
      select: {
        id: true,
        fullName: true,
        email: true,
        parentLinks: { select: { studentId: true } },
      },
    });
  }

  async linkStudentsToParent(parentId: string, studentIds: string[]) {
    const parent = await this.prisma.user.findFirst({
      where: { id: parentId, role: UserRole.PARENT, isActive: true },
      select: { id: true },
    });

    if (!parent) {
      throw new NotFoundException('Không tìm thấy tài khoản phụ huynh đang hoạt động');
    }

    const students = await this.prisma.user.findMany({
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

    const existingLinks = await this.prisma.parentStudent.findMany({
      where: { parentId, studentId: { in: studentIds } },
      select: { studentId: true },
    });
    const existingStudentIds = new Set(
      existingLinks.map(({ studentId }) => studentId),
    );
    const newLinks = students
      .filter(({ id }) => !existingStudentIds.has(id))
      .map(({ id }) => ({ parentId, studentId: id }));

    if (newLinks.length === 0) {
      throw new ConflictException('Các học viên đã được liên kết với phụ huynh này');
    }

    const result = await this.prisma.parentStudent.createMany({
      data: newLinks,
      skipDuplicates: true,
    });

    if (result.count === 0) {
      throw new ConflictException('Các học viên đã được liên kết với phụ huynh này');
    }

    return { linkedCount: result.count };
  }

  async createParentAccount(dto: CreateParentAccountDto) {
    const email = dto.email.trim().toLowerCase();
    const students = await this.prisma.user.findMany({
      where: {
        id: { in: dto.studentIds },
        role: UserRole.STUDENT,
        isActive: true,
      },
      select: { id: true },
    });

    if (students.length !== dto.studentIds.length) {
      throw new BadRequestException(
        'Chỉ có thể liên kết với các tài khoản học viên đang hoạt động',
      );
    }

    const existingUser = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });

    if (existingUser) {
      throw new ConflictException('Email đã được sử dụng');
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);

    try {
      return await this.prisma.user.create({
        data: {
          fullName: dto.fullName.trim(),
          email,
          passwordHash,
          phone: dto.phone?.trim() || null,
          role: UserRole.PARENT,
          parentLinks: {
            create: students.map(({ id }) => ({ studentId: id })),
          },
        },
        select: { id: true, fullName: true, email: true },
      });
    } catch (error) {
      if (this.hasPrismaCode(error, 'P2002')) {
        throw new ConflictException('Email đã được sử dụng');
      }
      throw error;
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
}
