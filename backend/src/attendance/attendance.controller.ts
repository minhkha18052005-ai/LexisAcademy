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
import { AttendanceService } from './attendance.service';
import { CreateClassSessionDto } from './dto/create-class-session.dto';
import { SaveAttendanceRecordsDto } from './dto/attendance-record.dto';
import { ManagedSessionsQueryDto } from './dto/managed-sessions-query.dto';

interface AuthenticatedActor {
  userId: string;
  role: UserRole;
}

@ApiTags('Attendance')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles(UserRole.ADMIN, UserRole.TRAINING_STAFF, UserRole.TEACHER)
@Controller('attendance')
export class AttendanceController {
  constructor(private readonly attendanceService: AttendanceService) {}

  @Get('managed-sessions')
  @Roles(UserRole.ADMIN, UserRole.TRAINING_STAFF)
  @ApiOperation({ summary: 'Xem buổi học đã ghi nhận trong khoảng ngày' })
  listManagedSessions(@Query() query: ManagedSessionsQueryDto) {
    return this.attendanceService.listManagedSessions(query);
  }

  @Get('mine')
  @ApiOperation({ summary: 'Xem lịch sử điểm danh của học viên hiện tại' })
  @Roles(UserRole.STUDENT)
  listMyAttendance(
    @Req() req: { user?: Partial<AuthenticatedActor> },
  ) {
    return this.attendanceService.listMyAttendance(
      this.getActor(req.user).userId,
    );
  }

  @Get('classes/:classId/sessions')
  @ApiOperation({ summary: 'Liệt kê buổi học và điểm danh của một lớp' })
  listClassSessions(
    @Param('classId') classId: string,
    @Req() req: { user?: Partial<AuthenticatedActor> },
  ) {
    return this.attendanceService.listClassSessions(
      classId,
      this.getActor(req.user),
    );
  }

  @Get('classes/:classId/warnings')
  @ApiOperation({ summary: 'Cảnh báo học viên vượt ngưỡng vắng học của lớp' })
  listClassAttendanceWarnings(
    @Param('classId') classId: string,
    @Req() req: { user?: Partial<AuthenticatedActor> },
  ) {
    return this.attendanceService.listClassAttendanceWarnings(
      classId,
      this.getActor(req.user),
    );
  }

  @Post('classes/:classId/sessions')
  @ApiOperation({ summary: 'Tạo buổi học cho lớp được phân công' })
  createClassSession(
    @Param('classId') classId: string,
    @Body() dto: CreateClassSessionDto,
    @Req() req: { user?: Partial<AuthenticatedActor> },
  ) {
    return this.attendanceService.createClassSession(
      classId,
      this.getActor(req.user),
      dto,
    );
  }

  @Patch('sessions/:sessionId/records')
  @ApiOperation({ summary: 'Ghi nhận hoặc cập nhật điểm danh buổi học' })
  saveSessionAttendance(
    @Param('sessionId') sessionId: string,
    @Body() dto: SaveAttendanceRecordsDto,
    @Req() req: { user?: Partial<AuthenticatedActor> },
  ) {
    return this.attendanceService.saveSessionAttendance(
      sessionId,
      this.getActor(req.user),
      dto,
    );
  }

  private getActor(user?: Partial<AuthenticatedActor>): AuthenticatedActor {
    if (!user?.userId || !user.role) {
      throw new UnauthorizedException('Token không chứa thông tin tài khoản');
    }

    return { userId: user.userId, role: user.role };
  }
}
