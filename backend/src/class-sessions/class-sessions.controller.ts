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
import { ClassSessionsQueryDto } from './dto/class-sessions-query.dto';
import { CreateManagedClassSessionDto } from './dto/create-class-session.dto';
import { CreateSessionChangeRequestDto } from './dto/create-session-change-request.dto';
import { DecideSessionChangeRequestDto } from './dto/decide-session-change-request.dto';
import { UpdateClassSessionDto } from './dto/update-class-session.dto';
import { ClassSessionsService, type ClassSessionActor } from './class-sessions.service';

const allRoles = [
  UserRole.ADMIN,
  UserRole.TRAINING_STAFF,
  UserRole.TEACHER,
  UserRole.STUDENT,
  UserRole.PARENT,
];
const managementRoles = [UserRole.ADMIN, UserRole.TRAINING_STAFF];

@ApiTags('Class Sessions')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles(...allRoles)
@Controller('class-sessions')
export class ClassSessionsController {
  constructor(private readonly classSessions: ClassSessionsService) {}

  @Get('calendar')
  @ApiOperation({ summary: 'Lịch buổi học thực tế trong phạm vi tài khoản' })
  listCalendar(
    @Req() request: { user?: Partial<ClassSessionActor> },
    @Query() query: ClassSessionsQueryDto,
  ) {
    return this.classSessions.listCalendar(this.getActor(request), query);
  }

  @Get('managed')
  @Roles(...managementRoles)
  @ApiOperation({ summary: 'Danh sách buổi học thực tế cho nhân viên điều hành' })
  listManaged(@Query() query: ClassSessionsQueryDto) {
    return this.classSessions.listManaged(query);
  }

  @Get('change-requests/mine')
  @Roles(UserRole.TEACHER)
  @ApiOperation({ summary: 'Lịch sử đề xuất thay đổi của giáo viên hiện tại' })
  listMyRequests(@Req() request: { user?: Partial<ClassSessionActor> }) {
    return this.classSessions.listMyRequests(this.getActor(request));
  }

  @Get('change-requests/pending')
  @Roles(...managementRoles)
  @ApiOperation({ summary: 'Yêu cầu thay đổi buổi học đang chờ xử lý' })
  listPendingRequests(@Req() request: { user?: Partial<ClassSessionActor> }) {
    return this.classSessions.listPendingRequests(this.getActor(request));
  }

  @Get(':id/history')
  @Roles(...managementRoles)
  @ApiOperation({ summary: 'Lịch sử thay đổi của một buổi học' })
  history(
    @Req() request: { user?: Partial<ClassSessionActor> },
    @Param('id') id: string,
  ) {
    return this.classSessions.history(this.getActor(request), id);
  }

  @Post()
  @Roles(...managementRoles)
  @ApiOperation({ summary: 'Lên lịch một buổi học thực tế' })
  create(
    @Req() request: { user?: Partial<ClassSessionActor> },
    @Body() dto: CreateManagedClassSessionDto,
  ) {
    return this.classSessions.create(this.getActor(request), dto);
  }

  @Patch(':id')
  @Roles(...managementRoles)
  @ApiOperation({ summary: 'Đổi lịch, phòng, giáo viên hoặc trạng thái buổi học' })
  update(
    @Req() request: { user?: Partial<ClassSessionActor> },
    @Param('id') id: string,
    @Body() dto: UpdateClassSessionDto,
  ) {
    return this.classSessions.update(this.getActor(request), id, dto);
  }

  @Delete(':id')
  @Roles(...managementRoles)
  @ApiOperation({ summary: 'Xóa buổi học thực tế khi chưa phát sinh điểm danh hoặc đơn học vụ' })
  remove(
    @Req() request: { user?: Partial<ClassSessionActor> },
    @Param('id') id: string,
  ) {
    return this.classSessions.remove(this.getActor(request), id);
  }

  @Patch(':id/adjustment')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'ADMIN điều chỉnh buổi đã điểm danh kèm lý do audit' })
  adjust(
    @Req() request: { user?: Partial<ClassSessionActor> },
    @Param('id') id: string,
    @Body() dto: UpdateClassSessionDto,
  ) {
    return this.classSessions.update(this.getActor(request), id, dto, true);
  }

  @Post(':id/change-requests')
  @Roles(UserRole.TEACHER)
  @ApiOperation({ summary: 'Giáo viên báo vắng hoặc đề xuất đổi lịch buổi học' })
  createChangeRequest(
    @Req() request: { user?: Partial<ClassSessionActor> },
    @Param('id') id: string,
    @Body() dto: CreateSessionChangeRequestDto,
  ) {
    return this.classSessions.createChangeRequest(this.getActor(request), id, dto);
  }

  @Patch('change-requests/:id')
  @Roles(...managementRoles)
  @ApiOperation({ summary: 'Nhân viên duyệt hoặc từ chối đề xuất thay đổi' })
  decideChangeRequest(
    @Req() request: { user?: Partial<ClassSessionActor> },
    @Param('id') id: string,
    @Body() dto: DecideSessionChangeRequestDto,
  ) {
    return this.classSessions.decideChangeRequest(this.getActor(request), id, dto);
  }

  private getActor(request: { user?: Partial<ClassSessionActor> }): ClassSessionActor {
    if (!request.user?.userId || !request.user.role) {
      throw new UnauthorizedException('Token không chứa thông tin tài khoản');
    }
    return { userId: request.user.userId, role: request.user.role };
  }
}
