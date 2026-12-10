import { Body, Controller, Get, Param, Patch, Post, Query, Req, UnauthorizedException, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { UserRole } from '../generated/prisma/enums';
import { CreateAdmissionActivityDto } from './dto/create-admission-activity.dto';
import { CloseAdmissionLeadDto } from './dto/close-admission-lead.dto';
import { CreateAdmissionLeadDto } from './dto/create-admission-lead.dto';
import { LinkAdmissionEnrollmentDto } from './dto/link-admission-enrollment.dto';
import { ListAdmissionLeadsDto } from './dto/list-admission-leads.dto';
import { UpdateAdmissionLeadDto } from './dto/update-admission-lead.dto';
import { AdmissionsService, AdmissionActor } from './admissions.service';

type AuthenticatedRequest = { user?: Partial<AdmissionActor> };

@ApiTags('Admissions')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles(UserRole.ADMIN, UserRole.TRAINING_STAFF)
@Controller('admissions')
export class AdmissionsController {
  constructor(private readonly admissions: AdmissionsService) {}

  @Get('catalog')
  @ApiOperation({ summary: 'Danh mục khóa học/lớp đang hoạt động cho tư vấn tuyển sinh' })
  catalog(@Req() request: AuthenticatedRequest) { return this.admissions.catalog(this.actor(request)); }

  @Get('leads')
  @ApiOperation({ summary: 'Tra cứu người quan tâm tuyển sinh theo trạng thái và từ khóa' })
  list(@Query() query: ListAdmissionLeadsDto, @Req() request: AuthenticatedRequest) {
    return this.admissions.list(query, this.actor(request));
  }

  @Post('leads')
  @ApiOperation({ summary: 'Tạo hồ sơ người quan tâm khóa học' })
  create(@Body() dto: CreateAdmissionLeadDto, @Req() request: AuthenticatedRequest) {
    return this.admissions.create(dto, this.actor(request));
  }

  @Get('leads/:leadId')
  @ApiOperation({ summary: 'Xem hồ sơ và lịch sử tư vấn tuyển sinh' })
  get(@Param('leadId') leadId: string, @Req() request: AuthenticatedRequest) {
    return this.admissions.get(leadId, this.actor(request));
  }

  @Patch('leads/:leadId')
  @ApiOperation({ summary: 'Cập nhật thông tin liên hệ và khóa học quan tâm' })
  update(@Param('leadId') leadId: string, @Body() dto: UpdateAdmissionLeadDto, @Req() request: AuthenticatedRequest) {
    return this.admissions.update(leadId, dto, this.actor(request));
  }

  @Post('leads/:leadId/activities')
  @ApiOperation({ summary: 'Ghi nhận tư vấn, lịch học thử, kết quả học thử hoặc đánh giá đầu vào' })
  addActivity(@Param('leadId') leadId: string, @Body() dto: CreateAdmissionActivityDto, @Req() request: AuthenticatedRequest) {
    return this.admissions.addActivity(leadId, dto, this.actor(request));
  }

  @Patch('leads/:leadId/close')
  @ApiOperation({ summary: 'Đóng hồ sơ tuyển sinh không tiếp tục theo dõi' })
  close(@Param('leadId') leadId: string, @Body() dto: CloseAdmissionLeadDto, @Req() request: AuthenticatedRequest) {
    return this.admissions.close(leadId, dto.reason, this.actor(request));
  }

  @Post('leads/:leadId/link-enrollment')
  @ApiOperation({ summary: 'Liên kết hồ sơ với ghi danh có thông tin liên hệ phù hợp' })
  linkEnrollment(@Param('leadId') leadId: string, @Body() dto: LinkAdmissionEnrollmentDto, @Req() request: AuthenticatedRequest) {
    return this.admissions.linkEnrollment(leadId, dto.enrollmentId, this.actor(request));
  }

  @Get('leads/:leadId/enrollment-candidates')
  @ApiOperation({ summary: 'Tìm ghi danh khớp thông tin liên hệ để nối tiếp hành trình tuyển sinh' })
  enrollmentCandidates(@Param('leadId') leadId: string, @Req() request: AuthenticatedRequest) {
    return this.admissions.enrollmentCandidates(leadId, this.actor(request));
  }

  private actor(request: AuthenticatedRequest): AdmissionActor {
    const user = request.user;
    if (!user?.userId || !user.role) throw new UnauthorizedException('Token không chứa thông tin tài khoản');
    return { userId: user.userId, role: user.role };
  }
}
