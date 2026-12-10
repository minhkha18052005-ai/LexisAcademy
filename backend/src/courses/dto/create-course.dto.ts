import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateCourseDto {
  @ApiProperty({ example: 'ENG-A1', description: 'Mã khóa học' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  code!: string;

  @ApiProperty({ example: 'Tiếng Anh giao tiếp A1' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name!: string;

  @ApiPropertyOptional({ example: 'Khóa học dành cho người mới bắt đầu' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @ApiProperty({ example: 'Beginner', description: 'Trình độ khóa học' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  level!: string;

  @ApiPropertyOptional({ description: 'Chương trình đào tạo chứa khóa học' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  programId?: string | null;

  @ApiProperty({ example: 2500000, description: 'Học phí tính bằng đồng Việt Nam' })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  tuitionFee!: number;

  @ApiProperty({ example: 12, description: 'Thời lượng tính theo tuần' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  durationWeeks!: number;
}
