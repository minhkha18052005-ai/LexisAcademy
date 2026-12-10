import {
  Body,
  Controller,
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
import { CreateMakeupRequestDto } from './dto/create-makeup-request.dto';
import { DecideMakeupRequestDto } from './dto/decide-makeup-request.dto';
import { MakeupRequestsQueryDto } from './dto/makeup-requests-query.dto';
import { RecordMakeupAttendanceDto } from './dto/record-makeup-attendance.dto';
import { MakeupRequestsService, type MakeupActor } from './makeup-requests.service';

type AuthenticatedRequest = { user?: Partial<MakeupActor> };

@ApiTags('Makeup Requests')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Controller('makeup-requests')
export class MakeupRequestsController {
  constructor(private readonly makeupRequests: MakeupRequestsService) {}

  @Get('options')
  @Roles(UserRole.STUDENT, UserRole.PARENT)
  @ApiOperation({ summary: 'Các buổi vắng và buổi nhận học bù đủ điều kiện' })
  listOptions(@Req() request: AuthenticatedRequest) {
    return this.makeupRequests.listOptions(this.getActor(request));
  }

  @Get('mine')
  @Roles(UserRole.STUDENT, UserRole.PARENT)
  @ApiOperation({ summary: 'Lịch sử yêu cầu học bù của học viên hoặc con được liên kết' })
  listMine(@Req() request: AuthenticatedRequest) {
    return this.makeupRequests.listMine(this.getActor(request));
  }

  @Post()
  @Roles(UserRole.STUDENT, UserRole.PARENT)
  @ApiOperation({ summary: 'Gửi yêu cầu học bù cho buổi vắng hợp lệ' })
  create(@Req() request: AuthenticatedRequest, @Body() dto: CreateMakeupRequestDto) {
    return this.makeupRequests.create(this.getActor(request), dto);
  }

  @Patch(':id/cancel')
  @Roles(UserRole.STUDENT, UserRole.PARENT)
  @ApiOperation({ summary: 'Hủy yêu cầu học bù đang chờ duyệt của chính mình hoặc con được liên kết' })
  cancel(@Req() request: AuthenticatedRequest, @Param('id') id: string) {
    return this.makeupRequests.cancel(this.getActor(request), id);
  }

  @Get('pending')
  @Roles(UserRole.ADMIN, UserRole.TRAINING_STAFF)
  @ApiOperation({ summary: 'Hàng đợi yêu cầu học bù chờ xử lý' })
  listPending(@Query() query: MakeupRequestsQueryDto) {
    return this.makeupRequests.listPending(query.page, query.pageSize);
  }

  @Patch(':id/decision')
  @Roles(UserRole.ADMIN, UserRole.TRAINING_STAFF)
  @ApiOperation({ summary: 'Duyệt hoặc từ chối yêu cầu; chỉ ADMIN được ghi nhận ngoại lệ chính sách' })
  decide(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: DecideMakeupRequestDto,
  ) {
    return this.makeupRequests.decide(this.getActor(request), id, dto);
  }

  @Get('assigned')
  @Roles(UserRole.TEACHER)
  @ApiOperation({ summary: 'Buổi học bù được duyệt thuộc lịch giảng dạy của giáo viên' })
  listAssigned(@Req() request: AuthenticatedRequest) {
    return this.makeupRequests.listAssigned(this.getActor(request));
  }

  @Post(':id/attendance')
  @Roles(UserRole.TEACHER)
  @ApiOperation({ summary: 'Ghi nhận điểm danh riêng cho buổi học bù được phân công' })
  recordAttendance(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: RecordMakeupAttendanceDto,
  ) {
    return this.makeupRequests.recordAttendance(this.getActor(request), id, dto);
  }

  @Get(':id/history')
  @Roles(UserRole.ADMIN, UserRole.TRAINING_STAFF)
  @ApiOperation({ summary: 'Nhật ký bất biến của yêu cầu học bù' })
  history(@Req() request: AuthenticatedRequest, @Param('id') id: string) {
    return this.makeupRequests.history(this.getActor(request), id);
  }

  private getActor(request: AuthenticatedRequest): MakeupActor {
    const { userId, role } = request.user ?? {};
    if (!userId || !role) throw new UnauthorizedException('Token không chứa thông tin tài khoản');
    return { userId, role };
  }
}
