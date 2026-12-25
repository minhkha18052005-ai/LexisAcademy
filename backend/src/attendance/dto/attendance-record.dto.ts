import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsEnum,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { AttendanceStatus } from '../../generated/prisma/enums';

export class AttendanceRecordInputDto {
  @ApiProperty({ description: 'ID ghi danh đã được xác nhận' })
  @IsString()
  enrollmentId!: string;

  @ApiPropertyOptional({ enum: AttendanceStatus, nullable: true })
  @IsOptional()
  @IsEnum(AttendanceStatus)
  status?: AttendanceStatus | null;
}

export class UpdateSingleAttendanceRecordDto {
  @ApiPropertyOptional({ enum: AttendanceStatus, nullable: true })
  @IsOptional()
  @IsEnum(AttendanceStatus)
  status?: AttendanceStatus | null;
}

export class SaveAttendanceRecordsDto {
  @ApiProperty({ type: [AttendanceRecordInputDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique((record: AttendanceRecordInputDto) => record.enrollmentId)
  @ValidateNested({ each: true })
  @Type(() => AttendanceRecordInputDto)
  records!: AttendanceRecordInputDto[];
}
