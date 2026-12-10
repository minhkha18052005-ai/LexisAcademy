import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { PrismaModule } from '../prisma/prisma.module';
import { RolesGuard } from '../auth/guards/roles.guard';
import { ClassSessionsController } from './class-sessions.controller';
import { ClassSessionsService } from './class-sessions.service';

@Module({
  imports: [PrismaModule, NotificationsModule],
  controllers: [ClassSessionsController],
  providers: [ClassSessionsService, RolesGuard],
})
export class ClassSessionsModule {}
