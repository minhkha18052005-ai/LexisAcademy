import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { LeaveRequestStatus } from '../../generated/prisma/enums';

export class DecideLeaveRequestDto {
  @ApiProperty({ enum: [LeaveRequestStatus.APPROVED, LeaveRequestStatus.REJECTED] })
  @IsEnum([LeaveRequestStatus.APPROVED, LeaveRequestStatus.REJECTED])
  decision!: 'APPROVED' | 'REJECTED';

  @ApiPropertyOptional({ example: 'Đã xác nhận và ghi nhận nghỉ có phép.' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  decisionNote?: string;
}
