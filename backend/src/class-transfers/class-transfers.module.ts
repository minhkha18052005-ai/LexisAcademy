import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { PrismaModule } from '../prisma/prisma.module';
import { ClassTransfersController } from './class-transfers.controller';
import { ClassTransfersService } from './class-transfers.service';

@Module({
  imports: [NotificationsModule, PrismaModule],
  controllers: [ClassTransfersController],
  providers: [ClassTransfersService],
})
export class ClassTransfersModule {}
