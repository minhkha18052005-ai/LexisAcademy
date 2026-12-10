import { PartialType } from '@nestjs/swagger';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional } from 'class-validator';
import { CreateTrainingProgramDto } from './create-training-program.dto';

export class UpdateTrainingProgramDto extends PartialType(CreateTrainingProgramDto) {
  @ApiPropertyOptional({ description: 'Bật hoặc tạm ngừng chương trình' })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
