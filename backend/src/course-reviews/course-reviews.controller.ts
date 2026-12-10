import { Body, Controller, Get, Param, Put, Query, Req, UnauthorizedException, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { UserRole } from '../generated/prisma/enums';
import { CourseReviewActor, CourseReviewsService } from './course-reviews.service';
import { ListCourseReviewsDto } from './dto/list-course-reviews.dto';
import { SaveCourseReviewDto } from './dto/save-course-review.dto';

type AuthenticatedRequest = { user?: Partial<CourseReviewActor> };

@ApiTags('Course reviews')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Controller('course-reviews')
export class CourseReviewsController {
  constructor(private readonly reviews: CourseReviewsService) {}

  @Get('mine')
  @Roles(UserRole.STUDENT)
  @ApiOperation({ summary: 'Danh sách lớp đã hoàn thành mà học viên có thể đánh giá' })
  mine(@Req() request: AuthenticatedRequest) {
    return this.reviews.mine(this.actor(request));
  }

  @Put('enrollments/:enrollmentId')
  @Roles(UserRole.STUDENT)
  @ApiOperation({ summary: 'Tạo hoặc cập nhật đánh giá của học viên cho lớp đã hoàn thành' })
  save(@Param('enrollmentId') enrollmentId: string, @Body() dto: SaveCourseReviewDto, @Req() request: AuthenticatedRequest) {
    return this.reviews.save(enrollmentId, dto, this.actor(request));
  }

  @Get()
  @Roles(UserRole.ADMIN, UserRole.TRAINING_STAFF)
  @ApiOperation({ summary: 'Tra cứu đánh giá khóa học theo lớp, có phân trang' })
  list(@Query() query: ListCourseReviewsDto, @Req() request: AuthenticatedRequest) {
    return this.reviews.list(query, this.actor(request));
  }

  private actor(request: AuthenticatedRequest): CourseReviewActor {
    const user = request.user;
    if (!user?.userId || !user.role) throw new UnauthorizedException('Token không chứa thông tin tài khoản');
    return { userId: user.userId, role: user.role };
  }
}
