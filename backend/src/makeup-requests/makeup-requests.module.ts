import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { PrismaModule } from '../prisma/prisma.module';
import { RolesGuard } from '../auth/guards/roles.guard';
import { MakeupRequestsController } from './makeup-requests.controller';
import { MakeupRequestsService } from './makeup-requests.service';

@Module({
  imports: [PrismaModule, NotificationsModule],
  controllers: [MakeupRequestsController],
  providers: [MakeupRequestsService, RolesGuard],
})
export class MakeupRequestsModule {}
