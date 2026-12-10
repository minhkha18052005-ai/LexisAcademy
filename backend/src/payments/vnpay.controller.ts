import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { UserRole } from '../generated/prisma/enums';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { CreateVnpayPaymentDto } from './dto/create-vnpay-payment.dto';
import { VnpayEnabledGuard } from './vnpay-enabled.guard';
import { VnpayService } from './vnpay.service';

@ApiTags('VNPAY')
@UseGuards(VnpayEnabledGuard)
@Controller('payments/vnpay')
export class VnpayController {
  constructor(private readonly vnpayService: VnpayService) {}

  @Post('create')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Tạo giao dịch thanh toán học phí trên VNPAY Sandbox' })
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(UserRole.STUDENT, UserRole.PARENT)
  create(@Req() req: Request & { user?: any }, @Body() dto: CreateVnpayPaymentDto) {
    const payerId = req.user?.userId ?? req.user?.id ?? req.user?.sub;
    if (typeof payerId !== 'string') {
      throw new UnauthorizedException('Token không chứa mã người dùng');
    }
    return this.vnpayService.createPaymentUrl(payerId, dto.enrollmentId, req.ip, dto.bankCode);
  }

  @Post(':paymentId/reconcile')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Đối soát giao dịch đang chờ với VNPAY Sandbox' })
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(UserRole.STUDENT, UserRole.PARENT)
  reconcile(
    @Req() req: Request & { user?: any },
    @Param('paymentId') paymentId: string,
  ) {
    const payerId = req.user?.userId ?? req.user?.id ?? req.user?.sub;
    if (typeof payerId !== 'string') {
      throw new UnauthorizedException('Token không chứa mã người dùng');
    }
    return this.vnpayService.reconcilePayment(payerId, paymentId);
  }

  @Get('ipn')
  @ApiOperation({ summary: 'IPN server-to-server; xác minh chữ ký và cập nhật giao dịch' })
  ipn(@Req() req: Request) {
    return this.vnpayService.handleIpn(req.query as Record<string, unknown>);
  }

  @Get('return')
  @ApiOperation({ summary: 'Return URL trình duyệt; chỉ điều hướng, không xác nhận thanh toán' })
  returnFromVnpay(@Req() req: Request, @Res() res: Response) {
    const paymentId = this.vnpayService.verifyReturn(req.query as Record<string, unknown>);
    return res.redirect(this.vnpayService.getFrontendReturnUrl(paymentId));
  }
}

