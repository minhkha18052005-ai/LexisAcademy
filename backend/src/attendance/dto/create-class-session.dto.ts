import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';

export class CreateClassSessionDto {
  @ApiProperty({ example: '2026-11-02', description: 'Ngày diễn ra buổi học' })
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  sessionDate!: string;

  @ApiPropertyOptional({ example: 'Unit 1: Introductions' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  topic?: string;
}
