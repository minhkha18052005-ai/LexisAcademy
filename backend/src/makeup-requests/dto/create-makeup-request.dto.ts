import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class CreateMakeupRequestDto {
  @ApiProperty()
  @IsString()
  @MaxLength(64)
  enrollmentId!: string;

  @ApiProperty()
  @IsString()
  @MaxLength(64)
  sourceSessionId!: string;

  @ApiProperty()
  @IsString()
  @MaxLength(64)
  targetSessionId!: string;

  @ApiProperty({ minLength: 3, maxLength: 500 })
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string;
}
