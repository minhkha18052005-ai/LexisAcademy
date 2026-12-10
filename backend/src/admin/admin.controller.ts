import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '../generated/prisma/enums';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { AdminService } from './admin.service';
import { CreateAccountDto } from './dto/create-account.dto';
import { AdminAccountsQueryDto } from './dto/admin-accounts-query.dto';
import { UpdateAccountStatusDto } from './dto/update-account-status.dto';

type AuthenticatedRequest = {
  user: { userId: string };
};

@ApiTags('Admin')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles(UserRole.ADMIN)
@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('overview')
  @ApiOperation({ summary: 'Xem tổng quan hoạt động của trung tâm' })
  getOverview() {
    return this.adminService.getOverview();
  }

  @Get('accounts')
  @ApiOperation({
    summary: 'Liệt kê tài khoản người dùng',
    description:
      'Không truyền query thì giữ nguyên phản hồi dạng mảng. Khi có query, trả về một trang có tổng số kết quả.',
  })
  getAccounts(@Query() query: AdminAccountsQueryDto) {
    if (Object.keys(query).length === 0) {
      return this.adminService.getAccounts();
    }

    return this.adminService.getAccountsPage(query);
  }

  @Post('accounts')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Tạo tài khoản cho một vai trò' })
  createAccount(@Body() dto: CreateAccountDto) {
    return this.adminService.createAccount(dto);
  }

  @Patch('accounts/:id/status')
  @ApiOperation({ summary: 'Kích hoạt hoặc khóa tài khoản' })
  updateAccountStatus(
    @Param('id') id: string,
    @Req() request: AuthenticatedRequest,
    @Body() dto: UpdateAccountStatusDto,
  ) {
    return this.adminService.updateAccountStatus(
      id,
      dto.isActive,
      request.user.userId,
    );
  }
}
