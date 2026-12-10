import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Delete,
  Req,
  UseGuards,
  UnauthorizedException,
  Patch,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { UserRole } from '../generated/prisma/enums';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { CreateEnrollmentDto } from './dto/create-enrollment.dto';
import { EnrollmentsService } from './enrollments.service';
import { PendingEnrollmentsQueryDto } from './dto/pending-enrollments-query.dto';

@ApiTags('Enrollments')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles(UserRole.STUDENT)
@Controller('enrollments')
export class EnrollmentsController {
  constructor(private readonly enrollmentsService: EnrollmentsService) {}

  @Post()
  @ApiOperation({ summary: 'Gửi yêu cầu ghi danh vào lớp' })
  create(@Req() req: any, @Body() dto: CreateEnrollmentDto) {
    return this.enrollmentsService.create(this.getStudentId(req.user), dto);
  }

  @Get()
  @ApiOperation({ summary: 'Liệt kê ghi danh của học viên hiện tại' })
  findAll(@Req() req: any) {
    return this.enrollmentsService.findAll(this.getStudentId(req.user));
  }

  @Get('pending')
  @ApiOperation({ summary: 'Liệt kê yêu cầu ghi danh đang chờ duyệt' })
  @Roles(UserRole.ADMIN, UserRole.TRAINING_STAFF)
  findPending(@Query() query: PendingEnrollmentsQueryDto) {
    return query && Object.keys(query).length > 0
      ? this.enrollmentsService.findPendingPage(query)
      : this.enrollmentsService.findPending();
  }

  @Get('waitlist')
  @ApiOperation({ summary: 'Liệt kê danh sách chờ ghi danh theo thứ tự FIFO trong từng lớp' })
  @Roles(UserRole.ADMIN, UserRole.TRAINING_STAFF)
  findWaitlist(@Query() query: PendingEnrollmentsQueryDto) {
    return this.enrollmentsService.findWaitlistedPage(query);
  }

  @Patch('waitlist/:trainingClassId/promote-next')
  @ApiOperation({ summary: 'Đưa học viên đầu hàng chờ vào hàng xác nhận khi lớp còn chỗ' })
  @Roles(UserRole.ADMIN, UserRole.TRAINING_STAFF)
  promoteNextWaitlisted(@Param('trainingClassId') trainingClassId: string) {
    return this.enrollmentsService.promoteNextWaitlisted(trainingClassId);
  }

  @Patch(':id/confirm')
  @ApiOperation({ summary: 'Xác nhận yêu cầu ghi danh' })
  @Roles(UserRole.ADMIN, UserRole.TRAINING_STAFF)
  confirm(@Param('id') id: string) {
    return this.enrollmentsService.confirm(id);
  }
  
  @Get(':id')
  @ApiOperation({ summary: 'Xem chi tiết ghi danh của học viên' })
  findOne(@Param('id') id: string, @Req() req: any) {
    return this.enrollmentsService.findOne(id, this.getStudentId(req.user));
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Hủy yêu cầu ghi danh của học viên' })
  remove(@Param('id') id: string, @Req() req: any) {
    return this.enrollmentsService.remove(id, this.getStudentId(req.user));
  }

  private getStudentId(user: any): string {
    const id = user?.userId ?? user?.id ?? user?.sub;

    if (typeof id !== 'string') {
      throw new UnauthorizedException('Token không chứa mã học viên');
    }

    return id;
  }
}
