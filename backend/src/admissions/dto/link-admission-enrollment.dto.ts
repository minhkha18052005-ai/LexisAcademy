import { IsString, MinLength } from 'class-validator';

export class LinkAdmissionEnrollmentDto {
  @IsString()
  @MinLength(1)
  enrollmentId!: string;
}
