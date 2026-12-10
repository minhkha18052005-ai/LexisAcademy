import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsInt, IsOptional, Max, Min } from 'class-validator';

export class ManagedSessionsQueryDto {
  @ApiProperty({ format: 'date', example: '2026-11-01' })
  @IsDateString({ strict: true })
  from!: string;

  @ApiProperty({ format: 'date', example: '2026-11-30' })
  @IsDateString({ strict: true })
  to!: string;

  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number;
}
