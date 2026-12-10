import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateTrainingProgramDto } from './dto/create-training-program.dto';
import { UpdateTrainingProgramDto } from './dto/update-training-program.dto';

@Injectable()
export class ProgramsService {
  constructor(private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.trainingProgram.findMany({
      orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
      include: { _count: { select: { courses: true } } },
    });
  }

  async create(dto: CreateTrainingProgramDto) {
    try {
      return await this.prisma.trainingProgram.create({
        data: {
          code: dto.code.trim().toUpperCase(),
          name: dto.name.trim(),
          description: dto.description?.trim() || null,
        },
        include: { _count: { select: { courses: true } } },
      });
    } catch (error) {
      if (this.hasPrismaCode(error, 'P2002')) {
        throw new ConflictException('Mã chương trình đã tồn tại');
      }
      throw error;
    }
  }

  async update(id: string, dto: UpdateTrainingProgramDto) {
    try {
      return await this.prisma.trainingProgram.update({
        where: { id },
        data: {
          ...(dto.code !== undefined && { code: dto.code.trim().toUpperCase() }),
          ...(dto.name !== undefined && { name: dto.name.trim() }),
          ...(dto.description !== undefined && {
            description: dto.description.trim() || null,
          }),
          ...(dto.isActive !== undefined && { isActive: dto.isActive }),
        },
        include: { _count: { select: { courses: true } } },
      });
    } catch (error) {
      if (this.hasPrismaCode(error, 'P2025')) {
        throw new NotFoundException('Không tìm thấy chương trình đào tạo');
      }
      if (this.hasPrismaCode(error, 'P2002')) {
        throw new ConflictException('Mã chương trình đã tồn tại');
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
