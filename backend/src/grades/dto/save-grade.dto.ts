import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNumber, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export class SaveGradeDto {
  @ApiProperty({ example: 8.5, minimum: 0, maximum: 10 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(10)
  score!: number;

  @ApiPropertyOptional({ example: 'Nắm vững nội dung khóa học.' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  feedback?: string;
}
