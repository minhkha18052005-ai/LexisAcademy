import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { VnpayService } from './vnpay.service';

@ApiTags('VNPAY')
@Controller('payments/vnpay')
export class VnpayAvailabilityController {
  constructor(private readonly vnpayService: VnpayService) {}

  @Get('availability')
  @ApiOperation({ summary: 'Cho biết VNPAY Sandbox đã bật và đủ cấu hình hay chưa' })
  getAvailability() {
    return { enabled: this.vnpayService.isAvailable() };
  }
}
