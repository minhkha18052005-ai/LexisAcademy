import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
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
import { NotificationsQueryDto } from './dto/notifications-query.dto';
import { UpdateNotificationPreferencesDto } from './dto/update-notification-preferences.dto';
import { NotificationsService } from './notifications.service';

type AuthenticatedRequest = { user?: { userId?: string } };
const portalRoles = [
  UserRole.ADMIN,
  UserRole.TRAINING_STAFF,
  UserRole.TEACHER,
  UserRole.STUDENT,
  UserRole.PARENT,
];

@ApiTags('Notifications')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles(...portalRoles)
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  @ApiOperation({ summary: 'Xem hộp thông báo của tài khoản hiện tại' })
  list(@Req() request: AuthenticatedRequest, @Query() query: NotificationsQueryDto) {
    return this.notificationsService.listForUser(this.getUserId(request), query);
  }

  @Patch('read-all')
  @ApiOperation({ summary: 'Đánh dấu tất cả thông báo là đã đọc' })
  markAllRead(@Req() request: AuthenticatedRequest) {
    return this.notificationsService.markAllRead(this.getUserId(request));
  }

  @Patch(':id/read')
  @ApiOperation({ summary: 'Đánh dấu một thông báo là đã đọc' })
  markRead(@Req() request: AuthenticatedRequest, @Param('id') id: string) {
    return this.notificationsService.markRead(this.getUserId(request), id);
  }

  @Get('preferences')
  @ApiOperation({ summary: 'Xem lựa chọn nhận thông báo của tài khoản' })
  getPreferences(@Req() request: AuthenticatedRequest) {
    return this.notificationsService.getPreferences(this.getUserId(request));
  }

  @Patch('preferences')
  @ApiOperation({ summary: 'Cập nhật lựa chọn nhận thông báo của tài khoản' })
  updatePreferences(
    @Req() request: AuthenticatedRequest,
    @Body() dto: UpdateNotificationPreferencesDto,
  ) {
    return this.notificationsService.updatePreferences(this.getUserId(request), dto);
  }

  private getUserId(request: AuthenticatedRequest) {
    if (!request.user?.userId) {
      throw new UnauthorizedException('Token không chứa mã tài khoản');
    }
    return request.user.userId;
  }
}
