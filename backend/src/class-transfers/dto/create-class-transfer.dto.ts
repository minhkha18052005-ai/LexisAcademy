import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class CreateClassTransferDto {
  @ApiProperty({ description: 'Ghi danh hiện tại đã được xác nhận' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  sourceEnrollmentId!: string;

  @ApiProperty({ description: 'Lớp đích trong danh sách đủ điều kiện' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  targetClassId!: string;

  @ApiProperty({ example: 'Gia đình chuyển sang lịch học buổi tối.' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason!: string;
}
