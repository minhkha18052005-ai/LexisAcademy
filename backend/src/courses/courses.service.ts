import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCourseDto } from './dto/create-course.dto';
import { UpdateCourseDto } from './dto/update-course.dto';

@Injectable()
export class CoursesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateCourseDto) {
    if (dto.programId) {
      await this.ensureActiveProgramExists(dto.programId);
    }

    try {
      return await this.prisma.course.create({
        data: {
          code: dto.code.trim().toUpperCase(),
          name: dto.name.trim(),
          description: dto.description?.trim(),
          level: dto.level.trim(),
          tuitionFee: dto.tuitionFee,
          durationWeeks: dto.durationWeeks,
          ...(dto.programId !== undefined && { programId: dto.programId }),
        },
      });
    } catch (error) {
      if (this.hasPrismaCode(error, 'P2002')) {
        throw new ConflictException('Mã khóa học đã tồn tại');
      }
      throw error;
    }
  }

  findAll() {
    return this.prisma.course.findMany({
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: string) {
    const course = await this.prisma.course.findUnique({
      where: { id },
    });

    if (!course) {
      throw new NotFoundException('Không tìm thấy khóa học');
    }

    return course;
  }

  async update(id: string, dto: UpdateCourseDto) {
    if (dto.programId) {
      await this.ensureActiveProgramExists(dto.programId);
    }

    const data = {
      ...(dto.code !== undefined && {
        code: dto.code.trim().toUpperCase(),
      }),
      ...(dto.name !== undefined && { name: dto.name.trim() }),
      ...(dto.description !== undefined && {
        description: dto.description.trim(),
      }),
      ...(dto.level !== undefined && { level: dto.level.trim() }),
      ...(dto.tuitionFee !== undefined && {
        tuitionFee: dto.tuitionFee,
      }),
      ...(dto.durationWeeks !== undefined && {
        durationWeeks: dto.durationWeeks,
      }),
      ...(dto.isActive !== undefined && { isActive: dto.isActive }),
      ...(dto.programId !== undefined && { programId: dto.programId }),
    };

    try {
      return await this.prisma.course.update({
        where: { id },
        data,
      });
    } catch (error) {
      if (this.hasPrismaCode(error, 'P2025')) {
        throw new NotFoundException('Không tìm thấy khóa học');
      }
      if (this.hasPrismaCode(error, 'P2002')) {
        throw new ConflictException('Mã khóa học đã tồn tại');
      }
      throw error;
    }
  }

  async remove(id: string) {
    await this.findOne(id);

    return this.prisma.course.update({
      where: { id },
      data: { isActive: false },
    });
  }

  private async ensureActiveProgramExists(programId: string) {
    const program = await this.prisma.trainingProgram.findUnique({
      where: { id: programId },
      select: { id: true, isActive: true },
    });

    if (!program || !program.isActive) {
      throw new NotFoundException('Không tìm thấy chương trình đào tạo đang hoạt động');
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
