import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ClassSessionStatus,
  ClassSessionType,
} from '../../generated/prisma/enums';
import {
  IsDateString,
  IsEnum,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class UpdateClassSessionDto {
  @ApiProperty({ minLength: 8, maxLength: 500 })
  @IsString()
  @MinLength(8)
  @MaxLength(500)
  reason!: string;

  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @IsDateString({ strict: true })
  sessionDate?: string;

  @ApiPropertyOptional({ example: '09:00' })
  @IsOptional()
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  startTime?: string;

  @ApiPropertyOptional({ example: '10:30' })
  @IsOptional()
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  endTime?: string;

  @ApiPropertyOptional({ maxLength: 120 })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  topic?: string | null;

  @ApiPropertyOptional({ enum: ClassSessionStatus })
  @IsOptional()
  @IsEnum(ClassSessionStatus)
  status?: ClassSessionStatus;

  @ApiPropertyOptional({ enum: ClassSessionType })
  @IsOptional()
  @IsEnum(ClassSessionType)
  sessionType?: ClassSessionType;

  @ApiPropertyOptional({ description: 'Null restores the class-level teacher assignment' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  teacherId?: string | null;

  @ApiPropertyOptional({ description: 'Null restores the class-level room assignment' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  roomId?: string | null;
}
