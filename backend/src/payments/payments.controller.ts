import {
  Controller,
  Get,
  Post,
  Body,
  Param,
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
import { CreatePaymentDto } from './dto/create-payment.dto';
import { PaymentsService } from './payments.service';
import { AdjustTuitionDto } from './dto/adjust-tuition.dto';
import { PendingOfflinePaymentsQueryDto } from './dto/pending-offline-payments-query.dto';
import { VnpayPaymentsQueryDto } from './dto/vnpay-payments-query.dto';

@ApiTags('Payments')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles(UserRole.STUDENT)
@Controller('payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Post()
  @Roles(UserRole.STUDENT, UserRole.PARENT)
  @ApiOperation({
    summary:
      'Tạo phiếu học phí để thanh toán tại trung tâm hoặc chuyển khoản VietQR (học viên hoặc phụ huynh liên kết)',
  })
  create(@Req() req: any, @Body() dto: CreatePaymentDto) {
    return this.paymentsService.create(
      this.getStudentId(req.user),
      dto,
      req.user?.role,
    );
  }

  @Get()
  @ApiOperation({ summary: 'Liệt kê phiếu học phí của học viên hiện tại' })
  findAll(@Req() req: any) {
    return this.paymentsService.findAll(this.getStudentId(req.user));
  }

  @Get('pending')
  @ApiOperation({ summary: 'Liệt kê phiếu học phí chờ trung tâm ghi nhận' })
  @Roles(UserRole.ADMIN, UserRole.TRAINING_STAFF)
  findPending(@Query() query: PendingOfflinePaymentsQueryDto) {
    return query && Object.keys(query).length > 0
      ? this.paymentsService.findPendingForStaffPage(query)
      : this.paymentsService.findPendingForStaff();
  }

  @Post('enrollments/:id/tuition-adjustments')
  @ApiOperation({ summary: 'Xác minh mức học phí cũ hoặc cấp ưu đãi cho một ghi danh' })
  @Roles(UserRole.ADMIN)
  adjustTuition(@Req() req: any, @Param('id') id: string, @Body() dto: AdjustTuitionDto) {
    return this.paymentsService.adjustTuition(id, this.getStudentId(req.user), dto);
  }

  @Get('vnpay-attempts')
  @ApiOperation({ summary: 'Xem giao dịch VNPAY theo dõi, chỉ đọc cho ADMIN/STAFF' })
  @Roles(UserRole.ADMIN, UserRole.TRAINING_STAFF)
  findVnpayAttempts(@Query() query: VnpayPaymentsQueryDto) {
    return this.paymentsService.findVnpayAttemptsForStaffPage(query);
  }

  @Patch(':id/record-offline')
  @ApiOperation({ summary: 'Ghi nhận khoản học phí đã thu tại trung tâm' })
  @Roles(UserRole.ADMIN, UserRole.TRAINING_STAFF)
  recordOfflinePayment(@Param('id') id: string) {
    return this.paymentsService.recordOfflinePayment(id);
  }
  
  @Get(':id')
  @ApiOperation({ summary: 'Xem chi tiết phiếu học phí của học viên' })
  findOne(@Param('id') id: string, @Req() req: any) {
    return this.paymentsService.findOne(id, this.getStudentId(req.user));
  }

  private getStudentId(user: any): string {
    const id = user?.userId ?? user?.id ?? user?.sub;

    if (typeof id !== 'string') {
      throw new UnauthorizedException('Token không chứa mã học viên');
    }

    return id;
  }
}
