import { IsString, MaxLength, MinLength } from 'class-validator';

export class CloseAdmissionLeadDto {
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string;
}
