import { IsIn, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export const VNPAY_BANK_CODES = ['VNPAYQR', 'VNBANK', 'INTCARD'] as const;
export type VnpayBankCode = (typeof VNPAY_BANK_CODES)[number];

export class CreateVnpayPaymentDto {
  @IsString()
  @IsNotEmpty()
  enrollmentId: string;

  @IsOptional()
  @IsIn(VNPAY_BANK_CODES)
  bankCode?: VnpayBankCode;
}
