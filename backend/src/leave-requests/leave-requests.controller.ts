import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '../generated/prisma/enums';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { CreateLeaveRequestDto } from './dto/create-leave-request.dto';
import { DecideLeaveRequestDto } from './dto/decide-leave-request.dto';
import { LeaveRequestsQueryDto } from './dto/leave-requests-query.dto';
import { LeaveRequestsService, type LeaveRequestActor } from './leave-requests.service';

type AuthenticatedRequest = { user?: Partial<LeaveRequestActor> };

@ApiTags('Leave Requests')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Controller('leave-requests')
export class LeaveRequestsController {
  constructor(private readonly leaveRequestsService: LeaveRequestsService) {}

  @Get('sessions')
  @Roles(UserRole.STUDENT, UserRole.PARENT)
  @ApiOperation({ summary: 'Liệt kê buổi học thật có thể gửi đơn nghỉ' })
  listAvailableSessions(@Req() request: AuthenticatedRequest) {
    return this.leaveRequestsService.listAvailableSessions(this.getActor(request));
  }

  @Get('mine')
  @Roles(UserRole.STUDENT, UserRole.PARENT)
  @ApiOperation({ summary: 'Xem lịch sử đơn nghỉ của tài khoản hoặc các con được liên kết' })
  listMine(@Req() request: AuthenticatedRequest) {
    return this.leaveRequestsService.listMine(this.getActor(request));
  }

  @Post()
  @Roles(UserRole.STUDENT, UserRole.PARENT)
  @ApiOperation({ summary: 'Gửi đơn xin nghỉ cho buổi học thực tế' })
  create(@Req() request: AuthenticatedRequest, @Body() dto: CreateLeaveRequestDto) {
    return this.leaveRequestsService.create(this.getActor(request), dto);
  }

  @Delete(':id')
  @Roles(UserRole.STUDENT, UserRole.PARENT)
  @ApiOperation({ summary: 'Xóa đơn xin nghỉ đang chờ duyệt của bản thân hoặc của con' })
  remove(@Req() request: AuthenticatedRequest, @Param('id') id: string) {
    return this.leaveRequestsService.remove(this.getActor(request), id);
  }

  @Get('pending')
  @Roles(UserRole.ADMIN, UserRole.TRAINING_STAFF)
  @ApiOperation({ summary: 'Liệt kê đơn nghỉ đang chờ phê duyệt' })
  listPending(@Query() query: LeaveRequestsQueryDto) {
    return this.leaveRequestsService.listPending(query);
  }

  @Patch(':id/decision')
  @Roles(UserRole.ADMIN, UserRole.TRAINING_STAFF)
  @ApiOperation({ summary: 'Duyệt hoặc từ chối đơn nghỉ học' })
  decide(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: DecideLeaveRequestDto,
  ) {
    return this.leaveRequestsService.decide(this.getActor(request), id, dto);
  }

  private getActor(request: AuthenticatedRequest): LeaveRequestActor {
    const { userId, role } = request.user ?? {};
    if (!userId || !role) throw new UnauthorizedException('Token không chứa thông tin tài khoản');
    return { userId, role };
  }
}
