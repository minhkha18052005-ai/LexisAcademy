import { Module } from '@nestjs/common';
import { RolesGuard } from '../auth/guards/roles.guard';
import { NotificationsModule } from '../notifications/notifications.module';
import { PrismaModule } from '../prisma/prisma.module';
import { CertificatesController } from './certificates.controller';
import { LearningController } from './learning.controller';
import { LearningFilesService } from './learning-files.service';
import { LearningService } from './learning.service';

@Module({
  imports: [PrismaModule, NotificationsModule],
  controllers: [LearningController, CertificatesController],
  providers: [LearningService, LearningFilesService, RolesGuard],
})
export class LearningModule {}
