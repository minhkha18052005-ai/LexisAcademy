import { IsDateString } from 'class-validator';

export class PaymentReportQueryDto {
  @IsDateString({ strict: true })
  from!: string;

  @IsDateString({ strict: true })
  to!: string;
}
