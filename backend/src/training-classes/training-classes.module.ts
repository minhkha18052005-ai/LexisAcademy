import { Module } from '@nestjs/common';
import { RolesGuard } from '../auth/guards/roles.guard';
import { PrismaModule } from '../prisma/prisma.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { TrainingClassesController } from './training-classes.controller';
import { TrainingClassesService } from './training-classes.service';

@Module({
  imports: [PrismaModule, NotificationsModule],
  controllers: [TrainingClassesController],
  providers: [TrainingClassesService, RolesGuard],
})
export class TrainingClassesModule {}
