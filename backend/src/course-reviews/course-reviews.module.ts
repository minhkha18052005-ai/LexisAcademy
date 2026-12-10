import { Module } from '@nestjs/common';
import { RolesGuard } from '../auth/guards/roles.guard';
import { PrismaModule } from '../prisma/prisma.module';
import { CourseReviewsController } from './course-reviews.controller';
import { CourseReviewsService } from './course-reviews.service';

@Module({
  imports: [PrismaModule],
  controllers: [CourseReviewsController],
  providers: [CourseReviewsService, RolesGuard],
})
export class CourseReviewsModule {}
