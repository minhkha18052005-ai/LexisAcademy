import { IsEnum, IsString, MaxLength, MinLength } from 'class-validator';
import { SupportTicketCategory } from '../../generated/prisma/enums';

export class CreateSupportTicketDto {
  @IsString()
  @MinLength(3)
  @MaxLength(160)
  subject!: string;

  @IsEnum(SupportTicketCategory)
  category!: SupportTicketCategory;

  @IsString()
  @MinLength(1)
  @MaxLength(5000)
  body!: string;
}
