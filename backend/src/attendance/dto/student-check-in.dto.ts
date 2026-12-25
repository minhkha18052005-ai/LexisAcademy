import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class StudentCheckInDto {
  @ApiProperty({
    description: 'Mã điểm danh 6 ký tự (chữ hoa + số) hoặc chuỗi QR LEXIS-ATT:<sessionId>:<code>',
    example: 'K7M4P9',
  })
  @IsString()
  @MinLength(6, { message: 'Mã điểm danh phải có ít nhất 6 ký tự' })
  @MaxLength(120, { message: 'Mã điểm danh không hợp lệ' })
  code!: string;
}
