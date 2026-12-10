import { AdmissionActivityType } from '../../generated/prisma/enums';
import { IsDateString, IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateAdmissionActivityDto {
  @IsEnum(AdmissionActivityType)
  type!: AdmissionActivityType;

  @IsString()
  @MaxLength(2000)
  details!: string;

  @IsOptional()
  @IsDateString()
  scheduledAt?: string;

  @IsOptional()
  @IsString()
  trialClassId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  placementLevel?: string;
}
