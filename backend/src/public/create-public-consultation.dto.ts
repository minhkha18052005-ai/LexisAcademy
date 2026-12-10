import { IsEmail, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class CreatePublicConsultationDto {
  @IsString()
  @MinLength(2, { message: 'Họ và tên cần ít nhất 2 ký tự.' })
  @MaxLength(150, { message: 'Họ và tên không vượt quá 150 ký tự.' })
  fullName: string;

  @IsString()
  @Matches(/^[0-9+\s().-]{9,20}$/, { message: 'Số điện thoại không đúng định dạng.' })
  @MaxLength(30)
  phone: string;

  @IsOptional()
  @IsEmail({}, { message: 'Email không hợp lệ.' })
  @MaxLength(254)
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  interestCourseId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  desiredLevel?: string;

  @IsOptional()
  @IsString()
  @MaxLength(600)
  note?: string;
}
