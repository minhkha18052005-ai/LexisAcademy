import { IsEnum } from 'class-validator';
import { SupportTicketStatus } from '../../generated/prisma/enums';

export class UpdateSupportStatusDto {
  @IsEnum(SupportTicketStatus)
  status!: SupportTicketStatus;
}
