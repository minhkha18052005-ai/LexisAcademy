import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class CreateLeaveRequestDto {
  @ApiProperty({ description: 'Mã buổi học thực tế đã có trong lịch' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  sessionId!: string;

  @ApiProperty({ description: 'Mã ghi danh đã được xác nhận' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  enrollmentId!: string;

  @ApiProperty({ example: 'Em có lịch khám bệnh vào ngày học.' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason!: string;
}
