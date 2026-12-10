import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { TrainingClassStatus } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { CreateRoomDto } from './dto/create-room.dto';
import { UpdateRoomDto } from './dto/update-room.dto';

@Injectable()
export class RoomsService {
  constructor(private readonly prisma: PrismaService) {}

  findManaged() {
    return this.prisma.room.findMany({
      orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
    });
  }

  async create(dto: CreateRoomDto) {
    const code = dto.code.trim().toUpperCase();
    const name = dto.name.trim();
    if (!code || !name) {
      throw new BadRequestException('Mã phòng và tên phòng không được để trống');
    }
    try {
      return await this.withSerializableRetry(async (transaction) => {
        const existingName = await transaction.room.findFirst({
          where: { name: { equals: name, mode: 'insensitive' } },
          select: { id: true },
        });
        if (existingName) {
          throw new ConflictException('Tên phòng học đã tồn tại');
        }

        return transaction.room.create({
          data: {
            code,
            name,
            ...(dto.capacity !== undefined && { capacity: dto.capacity }),
          },
        });
      });
    } catch (error) {
      if (this.hasPrismaCode(error, 'P2002')) {
        throw new ConflictException('Mã hoặc tên phòng học đã tồn tại');
      }
      throw error;
    }
  }

  async update(id: string, dto: UpdateRoomDto) {
    return this.withSerializableRetry(async (transaction) => {
      const current = await transaction.room.findUnique({ where: { id } });
      if (!current) throw new NotFoundException('Không tìm thấy phòng học');

      if (dto.capacity !== undefined) {
        const oversizedClass = await transaction.trainingClass.findFirst({
          where: {
            roomId: id,
            status: { not: TrainingClassStatus.CANCELLED },
            capacity: { gt: dto.capacity },
          },
          select: { code: true, capacity: true },
        });
        if (oversizedClass) {
          throw new ConflictException(
            `Không thể giảm sức chứa: lớp ${oversizedClass.code} đang cần ${oversizedClass.capacity} chỗ`,
          );
        }
      }

      if (dto.isActive === false && current.isActive) {
        const assignedClass = await transaction.trainingClass.findFirst({
          where: {
            roomId: id,
            status: { not: TrainingClassStatus.CANCELLED },
          },
          select: { code: true },
        });
        if (assignedClass) {
          throw new ConflictException(
            `Hãy hủy hoặc xếp lại lớp ${assignedClass.code} trước khi ngừng sử dụng phòng`,
          );
        }
      }

      return transaction.room.update({
        where: { id },
        data: {
          ...(dto.capacity !== undefined && { capacity: dto.capacity }),
          ...(dto.isActive !== undefined && { isActive: dto.isActive }),
        },
      });
    });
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
        if (!this.hasPrismaCode(error, 'P2034')) {
          throw error;
        }

        if (attempt === 3) {
          throw new ConflictException(
            'Phòng học vừa được thay đổi đồng thời. Vui lòng tải lại và thử lại.',
          );
        }
      }
    }

    throw new ConflictException('Không thể cập nhật phòng học. Vui lòng thử lại.');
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
