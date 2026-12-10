import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class SubmitAssignmentDto {
  @ApiPropertyOptional({ maxLength: 20000, description: 'Phần trả lời dạng văn bản; có thể gửi kèm một tệp.' })
  @IsOptional()
  @IsString()
  @MaxLength(20000)
  content?: string;
}
