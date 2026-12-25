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
import {
  SaveAttendanceRecordsDto,
  UpdateSingleAttendanceRecordDto,
} from './dto/attendance-record.dto';
import { ManagedSessionsQueryDto } from './dto/managed-sessions-query.dto';
import { StudentCheckInDto } from './dto/student-check-in.dto';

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

  @Get('sessions/:sessionId/check-in-code')
  @ApiOperation({ summary: 'Lấy thông tin phiên điểm danh QR/Mã đang mở' })
  getSessionCheckInCode(
    @Param('sessionId') sessionId: string,
    @Req() req: { user?: Partial<AuthenticatedActor> },
  ) {
    return this.attendanceService.getSessionCheckInCode(
      sessionId,
      this.getActor(req.user),
    );
  }

  @Post('sessions/:sessionId/check-in/open')
  @ApiOperation({ summary: 'Mở phiên điểm danh QR/Mã cho buổi học (OPEN)' })
  openSessionCheckIn(
    @Param('sessionId') sessionId: string,
    @Body() body: { onTimeMinutes?: number; expiresMinutes?: number } | undefined,
    @Req() req: { user?: Partial<AuthenticatedActor> },
  ) {
    return this.attendanceService.openSessionCheckIn(
      sessionId,
      this.getActor(req.user),
      body,
    );
  }

  @Post('sessions/:sessionId/check-in/close')
  @ApiOperation({ summary: 'Đóng & chốt phiên điểm danh QR/Mã (CLOSED, tự đánh Vắng học viên chưa quét)' })
  closeSessionCheckIn(
    @Param('sessionId') sessionId: string,
    @Req() req: { user?: Partial<AuthenticatedActor> },
  ) {
    return this.attendanceService.closeSessionCheckIn(
      sessionId,
      this.getActor(req.user),
    );
  }

  @Post('check-in')
  @Roles(UserRole.STUDENT)
  @ApiOperation({ summary: 'Học viên tự điểm danh bằng mã 6 ký tự hoặc quét mã QR' })
  studentCheckIn(
    @Body() dto: StudentCheckInDto,
    @Req() req: { user?: Partial<AuthenticatedActor> },
  ) {
    return this.attendanceService.studentCheckIn(
      this.getActor(req.user).userId,
      dto.code,
    );
  }

  @Patch('sessions/:sessionId/records/:enrollmentId')
  @ApiOperation({ summary: 'Cập nhật trạng thái điểm danh đơn lẻ cho 1 học viên' })
  updateSingleRecord(
    @Param('sessionId') sessionId: string,
    @Param('enrollmentId') enrollmentId: string,
    @Body() dto: UpdateSingleAttendanceRecordDto,
    @Req() req: { user?: Partial<AuthenticatedActor> },
  ) {
    return this.attendanceService.updateSingleRecord(
      sessionId,
      enrollmentId,
      this.getActor(req.user),
      dto.status,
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
