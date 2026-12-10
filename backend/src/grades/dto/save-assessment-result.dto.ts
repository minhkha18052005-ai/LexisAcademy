import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class SaveAssessmentResultDto {
  @ApiProperty({ example: 8.5, minimum: 0, maximum: 10000 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(10000)
  score!: number;

  @ApiPropertyOptional({ example: 'Nắm vững nội dung bài đánh giá.' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  feedback?: string;
}
