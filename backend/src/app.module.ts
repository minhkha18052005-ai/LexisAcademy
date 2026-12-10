import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './prisma/prisma.module';
import { UsersModule } from './users/users.module';
import { AuthModule } from './auth/auth.module';
import { CoursesModule } from './courses/courses.module';
import { TrainingClassesModule } from './training-classes/training-classes.module';
import { EnrollmentsModule } from './enrollments/enrollments.module';
import { PaymentsModule } from './payments/payments.module';
import { AttendanceModule } from './attendance/attendance.module';
import { ParentsModule } from './parents/parents.module';
import { GradesModule } from './grades/grades.module';
import { AdminModule } from './admin/admin.module';
import { ReportsModule } from './reports/reports.module';
import { RoomsModule } from './rooms/rooms.module';
import { AuditLogsModule } from './audit/audit-logs.module';
import { ProgramsModule } from './programs/programs.module';
import { SearchModule } from './search/search.module';
import { NotificationsModule } from './notifications/notifications.module';
import { LeaveRequestsModule } from './leave-requests/leave-requests.module';
import { ClassSessionsModule } from './class-sessions/class-sessions.module';
import { MakeupRequestsModule } from './makeup-requests/makeup-requests.module';
import { ClassTransfersModule } from './class-transfers/class-transfers.module';
import { LearningModule } from './learning/learning.module';
import { AdmissionsModule } from './admissions/admissions.module';
import { SupportModule } from './support/support.module';
import { CourseReviewsModule } from './course-reviews/course-reviews.module';
import { PublicModule } from './public/public.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    PrismaModule,
    UsersModule,
    AuthModule,
    CoursesModule,
    TrainingClassesModule,
    EnrollmentsModule,
    PaymentsModule,
    AttendanceModule,
    ParentsModule,
    GradesModule,
    AdminModule,
    ReportsModule,
    RoomsModule,
    AuditLogsModule,
    ProgramsModule,
    SearchModule,
    NotificationsModule,
    LeaveRequestsModule,
    ClassSessionsModule,
    MakeupRequestsModule,
    ClassTransfersModule,
    LearningModule,
    AdmissionsModule,
    SupportModule,
    CourseReviewsModule,
    PublicModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
