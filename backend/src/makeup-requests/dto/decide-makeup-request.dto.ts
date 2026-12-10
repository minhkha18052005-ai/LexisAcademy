import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export class DecideMakeupRequestDto {
  @ApiProperty({ enum: ['APPROVED', 'REJECTED'] })
  @IsIn(['APPROVED', 'REJECTED'])
  decision!: 'APPROVED' | 'REJECTED';

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  decisionNote?: string;

  @ApiPropertyOptional({ description: 'ADMIN-only documented exception', maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  exceptionReason?: string;
}
