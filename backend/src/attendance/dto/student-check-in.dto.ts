import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class StudentCheckInDto {
  @ApiProperty({
    description: 'Mã điểm danh 6 chữ số hoặc chuỗi QR LEXIS-ATT:<sessionId>:<code>',
    example: '482915',
  })
  @IsString()
  @MinLength(6, { message: 'Mã điểm danh phải có ít nhất 6 ký tự' })
  @MaxLength(120, { message: 'Mã điểm danh không hợp lệ' })
  code!: string;
}
