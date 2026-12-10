import {
  Controller,
  Get,
  Post,
  Param,
  Put,
  Body,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '../generated/prisma/enums';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { SaveGradeDto } from './dto/save-grade.dto';
import { CreateAssessmentDto } from './dto/create-assessment.dto';
import { SaveAssessmentResultDto } from './dto/save-assessment-result.dto';
import { GradeActor, GradesService } from './grades.service';

type AuthenticatedRequest = { user?: Partial<GradeActor> };

@ApiTags('Grades')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Controller('grades')
export class GradesController {
  constructor(private readonly gradesService: GradesService) {}

  @Get('mine')
  @ApiOperation({ summary: 'Học viên xem điểm của mình' })
  @Roles(UserRole.STUDENT)
  listMyGrades(@Req() request: AuthenticatedRequest) {
    return this.gradesService.listMyGrades(this.getActor(request).userId);
  }

  @Get('children')
  @ApiOperation({ summary: 'Phụ huynh xem điểm của các con đã liên kết' })
  @Roles(UserRole.PARENT)
  listMyChildrenGrades(@Req() request: AuthenticatedRequest) {
    return this.gradesService.listMyChildrenGrades(this.getActor(request).userId);
  }

  @Get('assigned')
  @ApiOperation({ summary: 'Giáo viên xem bảng điểm lớp được phân công' })
  @Roles(UserRole.TEACHER)
  listAssignedClassGrades(@Req() request: AuthenticatedRequest) {
    return this.gradesService.listAssignedClassGrades(this.getActor(request).userId);
  }

  @Post('classes/:classId/assessments')
  @ApiOperation({ summary: 'Tạo đầu điểm đánh giá cho lớp' })
  @Roles(UserRole.TEACHER)
  createAssessment(
    @Param('classId') classId: string,
    @Body() dto: CreateAssessmentDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.gradesService.createAssessment(classId, this.getActor(request), dto);
  }

  @Put('assessments/:assessmentId/enrollments/:enrollmentId')
  @ApiOperation({ summary: 'Nhập điểm cho một học viên theo đầu điểm' })
  @Roles(UserRole.TEACHER)
  saveAssessmentResult(
    @Param('assessmentId') assessmentId: string,
    @Param('enrollmentId') enrollmentId: string,
    @Body() dto: SaveAssessmentResultDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.gradesService.saveAssessmentResult(
      assessmentId,
      enrollmentId,
      this.getActor(request),
      dto,
    );
  }

  @Put('enrollments/:enrollmentId')
  @ApiOperation({ summary: 'Cập nhật điểm tổng kết của học viên' })
  @Roles(UserRole.TEACHER)
  saveGrade(
    @Param('enrollmentId') enrollmentId: string,
    @Body() dto: SaveGradeDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.gradesService.saveGrade(
      enrollmentId,
      this.getActor(request),
      dto,
    );
  }

  private getActor(request: AuthenticatedRequest): GradeActor {
    const user = request.user;
    if (!user?.userId || !user.role) {
      throw new UnauthorizedException('Token không chứa thông tin tài khoản');
    }
    return { userId: user.userId, role: user.role };
  }
}
