import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsInt, IsString, IsUUID, Matches, Max, MaxLength, Min } from 'class-validator';

export class AdjustTuitionDto {
  @ApiProperty({ enum: ['VERIFY', 'DISCOUNT'] })
  @IsIn(['VERIFY', 'DISCOUNT'])
  kind!: 'VERIFY' | 'DISCOUNT';

  @ApiProperty({ description: 'Số tiền VND đã đối chiếu hoặc số VND được giảm' })
  @IsInt()
  @Min(0)
  @Max(9999999999)
  amount!: number;

  @ApiProperty({ description: 'Căn cứ xác minh hoặc quyết định ưu đãi' })
  @IsString()
  @Matches(/\S/)
  @MaxLength(300)
  reason!: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  requestKey!: string;
}
