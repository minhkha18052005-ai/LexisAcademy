import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ClassSessionType } from '../../generated/prisma/enums';
import {
  IsDateString,
  IsEnum,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

export class CreateManagedClassSessionDto {
  @ApiProperty()
  @IsString()
  @MaxLength(64)
  trainingClassId!: string;

  @ApiProperty({ format: 'date' })
  @IsDateString({ strict: true })
  sessionDate!: string;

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

  @ApiPropertyOptional({ example: 'Unit 1: Introductions' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  topic?: string;

  @ApiPropertyOptional({ enum: ClassSessionType, default: ClassSessionType.REGULAR })
  @IsOptional()
  @IsEnum(ClassSessionType)
  sessionType?: ClassSessionType;

  @ApiPropertyOptional({ description: 'Override a class-level teacher assignment' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  teacherId?: string | null;

  @ApiPropertyOptional({ description: 'Override a class-level room assignment' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  roomId?: string | null;
}
