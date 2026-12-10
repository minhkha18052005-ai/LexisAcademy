import { Transform, Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { TrainingClassStatus } from '../../generated/prisma/enums';

export class ManagedTrainingClassesQueryDto {
  @ApiPropertyOptional({ description: 'Tìm theo mã/tên lớp, khóa học hoặc giáo viên' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ enum: TrainingClassStatus })
  @IsOptional()
  @IsEnum(TrainingClassStatus)
  status?: TrainingClassStatus;

  @ApiPropertyOptional({ format: 'date', description: 'Lọc theo ngày bắt đầu lớp, từ ngày' })
  @IsOptional()
  @IsDateString({ strict: true })
  startFrom?: string;

  @ApiPropertyOptional({ format: 'date', description: 'Lọc theo ngày bắt đầu lớp, đến ngày' })
  @IsOptional()
  @IsDateString({ strict: true })
  startTo?: string;

  @ApiPropertyOptional({ enum: ['startDate', 'code', 'name', 'status'] })
  @IsOptional()
  @IsIn(['startDate', 'code', 'name', 'status'])
  sortBy?: 'startDate' | 'code' | 'name' | 'status';

  @ApiPropertyOptional({ enum: ['asc', 'desc'] })
  @IsOptional()
  @IsIn(['asc', 'desc'])
  sortOrder?: 'asc' | 'desc';

  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number;
}
