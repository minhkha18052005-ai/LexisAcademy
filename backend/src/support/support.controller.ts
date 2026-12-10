import { Body, Controller, Get, Param, Patch, Post, Query, Req, UnauthorizedException, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { UserRole } from '../generated/prisma/enums';
import { CreateSupportMessageDto } from './dto/create-support-message.dto';
import { CreateSupportTicketDto } from './dto/create-support-ticket.dto';
import { ListSupportTicketsDto } from './dto/list-support-tickets.dto';
import { UpdateSupportStatusDto } from './dto/update-support-status.dto';
import { SupportActor, SupportService } from './support.service';

type AuthenticatedRequest = { user?: Partial<SupportActor> };
const portalRoles = [UserRole.ADMIN, UserRole.TRAINING_STAFF, UserRole.TEACHER, UserRole.STUDENT, UserRole.PARENT];

@ApiTags('Support')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles(...portalRoles)
@Controller('support/tickets')
export class SupportController {
  constructor(private readonly support: SupportService) {}

  @Get()
  @ApiOperation({ summary: 'Tra cứu yêu cầu hỗ trợ; người dùng thường chỉ xem phiếu của mình' })
  list(@Query() query: ListSupportTicketsDto, @Req() request: AuthenticatedRequest) {
    return this.support.list(query, this.actor(request));
  }

  @Post()
  @ApiOperation({ summary: 'Tạo yêu cầu hỗ trợ và lưu trao đổi đầu tiên' })
  create(@Body() dto: CreateSupportTicketDto, @Req() request: AuthenticatedRequest) {
    return this.support.create(dto, this.actor(request));
  }

  @Get(':ticketId')
  @ApiOperation({ summary: 'Xem chi tiết và lịch sử trao đổi theo quyền sở hữu' })
  get(@Param('ticketId') ticketId: string, @Req() request: AuthenticatedRequest) {
    return this.support.get(ticketId, this.actor(request));
  }

  @Post(':ticketId/messages')
  @ApiOperation({ summary: 'Phản hồi yêu cầu hỗ trợ hoặc thêm ghi chú nội bộ dành cho nhân viên' })
  addMessage(@Param('ticketId') ticketId: string, @Body() dto: CreateSupportMessageDto, @Req() request: AuthenticatedRequest) {
    return this.support.addMessage(ticketId, dto, this.actor(request));
  }

  @Patch(':ticketId/status')
  @ApiOperation({ summary: 'Cập nhật trạng thái yêu cầu hỗ trợ; chỉ nhân viên đào tạo/quản trị viên' })
  updateStatus(@Param('ticketId') ticketId: string, @Body() dto: UpdateSupportStatusDto, @Req() request: AuthenticatedRequest) {
    return this.support.updateStatus(ticketId, dto, this.actor(request));
  }

  private actor(request: AuthenticatedRequest): SupportActor {
    const user = request.user;
    if (!user?.userId || !user.role) throw new UnauthorizedException('Token không chứa thông tin tài khoản');
    return { userId: user.userId, role: user.role };
  }
}
