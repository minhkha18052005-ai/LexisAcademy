import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';

export enum ClassTransferDecision {
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
}

export class DecideClassTransferDto {
  @ApiProperty({ enum: ClassTransferDecision })
  @IsEnum(ClassTransferDecision)
  decision!: ClassTransferDecision;

  @ApiPropertyOptional({ example: 'Đã kiểm tra lịch và điều kiện chuyển lớp.' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  decisionNote?: string;

  @ApiPropertyOptional({ description: 'ADMIN xác nhận lớp cùng chương trình và cấp độ tương đương' })
  @IsOptional()
  @IsBoolean()
  equivalenceReviewed?: boolean;

  @ApiPropertyOptional({ description: 'ADMIN ghi nhận đã xem xét học phí; không tự chuyển khoản thu' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  tuitionReviewNote?: string;
}
