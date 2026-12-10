import { Controller, Get, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '../generated/prisma/enums';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { VietqrService } from './vietqr.service';

@ApiTags('Payments')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles(
  UserRole.STUDENT,
  UserRole.PARENT,
  UserRole.TRAINING_STAFF,
  UserRole.ADMIN,
)
@Controller('payments/vietqr')
export class VietqrController {
  constructor(private readonly vietqrService: VietqrService) {}

  @Get('config')
  @ApiOperation({
    summary:
      'Lấy thông tin tài khoản nhận chuyển khoản VietQR (nếu trung tâm đã bật)',
  })
  getConfig() {
    return this.vietqrService.getPublicConfig();
  }
}
