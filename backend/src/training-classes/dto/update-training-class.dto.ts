import { PartialType } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';
import { TrainingClassStatus } from '../../generated/prisma/enums';
import { CreateTrainingClassDto } from './create-training-class.dto';

export class UpdateTrainingClassDto extends PartialType(CreateTrainingClassDto) {
  @IsOptional()
  @IsEnum(TrainingClassStatus)
  status?: TrainingClassStatus;
}