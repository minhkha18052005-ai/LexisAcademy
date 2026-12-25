import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsEnum,
  IsString,
  ValidateNested,
} from 'class-validator';
import { AttendanceStatus } from '../../generated/prisma/enums';

export class AttendanceRecordInputDto {
  @ApiProperty({ description: 'ID ghi danh đã được xác nhận' })
  @IsString()
  enrollmentId!: string;

  @ApiProperty({ enum: AttendanceStatus })
  @IsEnum(AttendanceStatus)
  status!: AttendanceStatus;
}

export class UpdateSingleAttendanceRecordDto {
  @ApiProperty({ enum: AttendanceStatus })
  @IsEnum(AttendanceStatus)
  status!: AttendanceStatus;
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
