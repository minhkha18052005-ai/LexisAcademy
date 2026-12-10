import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateTrainingProgramDto {
  @ApiProperty({ example: 'GENERAL-ENGLISH', description: 'Mã chương trình đào tạo' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  code!: string;

  @ApiProperty({ example: 'Tiếng Anh giao tiếp', description: 'Tên chương trình đào tạo' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name!: string;

  @ApiPropertyOptional({ example: 'Lộ trình tiếng Anh giao tiếp từ cơ bản đến nâng cao' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;
}
