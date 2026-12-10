import { Module } from '@nestjs/common';
import { RolesGuard } from '../auth/guards/roles.guard';
import { PrismaModule } from '../prisma/prisma.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
import { VietqrController } from './vietqr.controller';
import { VietqrService } from './vietqr.service';
import { VnpayController } from './vnpay.controller';
import { VnpayAvailabilityController } from './vnpay-availability.controller';
import { VnpayEnabledGuard } from './vnpay-enabled.guard';
import { VnpayService } from './vnpay.service';

@Module({
  imports: [PrismaModule, NotificationsModule],
  controllers: [
    VietqrController,
    VnpayAvailabilityController,
    VnpayController,
    PaymentsController,
  ],
  providers: [
    PaymentsService,
    VietqrService,
    VnpayService,
    RolesGuard,
    VnpayEnabledGuard,
  ],
})
export class PaymentsModule {}
