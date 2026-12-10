import { Transform, Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class VnpayPaymentsQueryDto {
  @ApiPropertyOptional({ description: 'Lọc theo trạng thái giao dịch' })
  @IsOptional()
  @IsIn(['PENDING', 'SUCCESS', 'FAILED'])
  status?: 'PENDING' | 'SUCCESS' | 'FAILED';

  @ApiPropertyOptional({ description: 'Tìm theo học viên, lớp hoặc khóa học' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(100)
  q?: string;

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
