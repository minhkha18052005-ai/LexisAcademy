import { ApiProperty } from '@nestjs/swagger';
import { IsIn } from 'class-validator';

export class RecordMakeupAttendanceDto {
  @ApiProperty({ enum: ['PRESENT', 'LATE'] })
  @IsIn(['PRESENT', 'LATE'])
  status!: 'PRESENT' | 'LATE';
}
