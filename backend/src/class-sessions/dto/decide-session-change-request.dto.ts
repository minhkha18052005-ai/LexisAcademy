import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SessionChangeRequestStatus } from '../../generated/prisma/enums';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export class DecideSessionChangeRequestDto {
  @ApiProperty({ enum: [SessionChangeRequestStatus.APPROVED, SessionChangeRequestStatus.REJECTED] })
  @IsIn([SessionChangeRequestStatus.APPROVED, SessionChangeRequestStatus.REJECTED])
  decision!: 'APPROVED' | 'REJECTED';

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  decisionNote?: string;
}
