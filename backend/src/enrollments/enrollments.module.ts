import { Module } from '@nestjs/common';
import { RolesGuard } from '../auth/guards/roles.guard';
import { PrismaModule } from '../prisma/prisma.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { EnrollmentsController } from './enrollments.controller';
import { EnrollmentsService } from './enrollments.service';

@Module({
  imports: [PrismaModule, NotificationsModule],
  controllers: [EnrollmentsController],
  providers: [EnrollmentsService, RolesGuard],
})
export class EnrollmentsModule {}
