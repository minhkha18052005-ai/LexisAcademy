import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import {
  EnrollmentStatus,
  NotificationSource,
  NotificationType,
  UserRole,
} from '../generated/prisma/enums';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateAssessmentDto } from './dto/create-assessment.dto';
import { SaveAssessmentResultDto } from './dto/save-assessment-result.dto';
import { SaveGradeDto } from './dto/save-grade.dto';

export interface GradeActor {
  userId: string;
  role: UserRole;
}

const gradeFields = {
  id: true,
  score: true,
  feedback: true,
  updatedAt: true,
};

const assessmentFields = {
  id: true,
  title: true,
  description: true,
  maxScore: true,
  weight: true,
  resultsPublished: true,
  createdAt: true,
  updatedAt: true,
};

const assessmentResultFields = {
  id: true,
  assessmentId: true,
  score: true,
  feedback: true,
  updatedAt: true,
  assessment: { select: assessmentFields },
};

const activeEnrollmentStatuses = {
  in: [EnrollmentStatus.CONFIRMED, EnrollmentStatus.COMPLETED],
};
const learnerGradeHistoryStatuses = {
  in: [...activeEnrollmentStatuses.in, EnrollmentStatus.TRANSFERRED],
};

@Injectable()
export class GradesService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly notifications?: NotificationsService,
  ) {}

  listMyGrades(studentId: string) {
    return this.prisma.enrollment.findMany({
      where: { studentId, status: learnerGradeHistoryStatuses },
      orderBy: { enrolledAt: 'desc' },
      select: {
        id: true,
        status: true,
        grade: { select: gradeFields },
        assessmentResults: {
          where: { assessment: { is: { resultsPublished: true } } },
          orderBy: { updatedAt: 'desc' },
          select: assessmentResultFields,
        },
        trainingClass: {
          select: {
            id: true,
            code: true,
            name: true,
            course: { select: { code: true, name: true } },
            assessments: {
              where: {
                AND: [
                  { OR: [{ learningAssignment: { is: null } }, { learningAssignment: { is: { isPublished: true } } }] },
                  { OR: [{ learningQuiz: { is: null } }, { learningQuiz: { is: { isPublished: true } } }] },
                ],
              },
              orderBy: { createdAt: 'asc' },
              select: assessmentFields,
            },
          },
        },
      },
    });
  }

  listMyChildrenGrades(parentId: string) {
    return this.prisma.parentStudent.findMany({
      where: { parentId },
      orderBy: { student: { fullName: 'asc' } },
      select: {
        student: {
          select: {
            id: true,
            fullName: true,
            enrollments: {
              where: { status: learnerGradeHistoryStatuses },
              orderBy: { enrolledAt: 'desc' },
              select: {
                id: true,
                status: true,
                grade: { select: gradeFields },
                assessmentResults: {
                  where: { assessment: { is: { resultsPublished: true } } },
                  orderBy: { updatedAt: 'desc' },
                  select: assessmentResultFields,
                },
                trainingClass: {
                  select: {
                    id: true,
                    code: true,
                    name: true,
                    course: { select: { code: true, name: true } },
                    assessments: {
                      where: {
                        AND: [
                          { OR: [{ learningAssignment: { is: null } }, { learningAssignment: { is: { isPublished: true } } }] },
                          { OR: [{ learningQuiz: { is: null } }, { learningQuiz: { is: { isPublished: true } } }] },
                        ],
                      },
                      orderBy: { createdAt: 'asc' },
                      select: assessmentFields,
                    },
                  },
                },
              },
            },
          },
        },
      },
    });
  }

  listAssignedClassGrades(teacherId: string) {
    return this.prisma.trainingClass.findMany({
      where: { teacherId },
      orderBy: [{ startDate: 'desc' }, { name: 'asc' }],
      select: {
        id: true,
        code: true,
        name: true,
        startDate: true,
        endDate: true,
        course: { select: { code: true, name: true } },
        assessments: {
          orderBy: { createdAt: 'asc' },
          select: assessmentFields,
        },
        enrollments: {
          where: { status: activeEnrollmentStatuses },
          orderBy: { student: { fullName: 'asc' } },
          select: {
            id: true,
            student: { select: { id: true, fullName: true, email: true } },
            grade: { select: gradeFields },
            assessmentResults: {
              orderBy: { updatedAt: 'desc' },
              select: assessmentResultFields,
            },
          },
        },
      },
    });
  }

  async createAssessment(
    classId: string,
    actor: GradeActor,
    dto: CreateAssessmentDto,
  ) {
    const title = dto.title.trim();
    if (!title) throw new BadRequestException('Tên bài đánh giá không được để trống');

    return this.withSerializableRetry(async (transaction) => {
      const trainingClass = await transaction.trainingClass.findFirst({
        where: { id: classId, teacherId: actor.userId },
        select: { id: true },
      });

      if (!trainingClass) {
        throw new NotFoundException('Không tìm thấy lớp được phân công');
      }

      return transaction.classAssessment.create({
        data: {
          trainingClassId: classId,
          title,
          description: dto.description?.trim() || null,
          maxScore: dto.maxScore ?? 10,
          weight: dto.weight ?? 1,
          createdById: actor.userId,
        },
        select: assessmentFields,
      });
    });
  }

  async saveAssessmentResult(
    assessmentId: string,
    enrollmentId: string,
    actor: GradeActor,
    dto: SaveAssessmentResultDto,
  ) {
    const result = await this.withSerializableRetry(async (transaction) => {
      const assessment = await transaction.classAssessment.findFirst({
        where: { id: assessmentId, trainingClass: { teacherId: actor.userId } },
        select: { id: true, trainingClassId: true, maxScore: true, resultsPublished: true },
      });

      if (!assessment) {
        throw new NotFoundException('Không tìm thấy bài đánh giá thuộc lớp được phân công');
      }

      const enrollment = await transaction.enrollment.findFirst({
        where: {
          id: enrollmentId,
          trainingClassId: assessment.trainingClassId,
          status: activeEnrollmentStatuses,
        },
        select: { id: true, studentId: true },
      });

      if (!enrollment) {
        throw new NotFoundException('Không tìm thấy học viên đang theo học lớp này');
      }

      if (dto.score > Number(assessment.maxScore)) {
        throw new BadRequestException(
          `Điểm không được vượt quá ${Number(assessment.maxScore)} của bài đánh giá`,
        );
      }

      const previous = await transaction.assessmentResult.findUnique({
        where: { assessmentId_enrollmentId: { assessmentId, enrollmentId } },
        select: { score: true, feedback: true },
      });
      const saved = await transaction.assessmentResult.upsert({
        where: { assessmentId_enrollmentId: { assessmentId, enrollmentId } },
        create: {
          assessmentId,
          enrollmentId,
          score: dto.score,
          feedback: dto.feedback?.trim() || null,
          recordedById: actor.userId,
        },
        update: {
          score: dto.score,
          feedback: dto.feedback?.trim() || null,
          recordedById: actor.userId,
        },
        select: {
          id: true,
          assessmentId: true,
          enrollmentId: true,
          score: true,
          feedback: true,
          updatedAt: true,
        },
      });
      return {
        saved,
        studentId: enrollment.studentId,
        resultsPublished: assessment.resultsPublished,
        changed: !previous || Number(previous.score) !== dto.score || previous.feedback !== (dto.feedback?.trim() || null),
        title: 'Kết quả bài đánh giá đã được cập nhật',
      };
    });
    if (result.changed && result.resultsPublished) {
      await this.notifications?.notifyStudentAndParents(result.studentId, {
        type: NotificationType.GRADE_UPDATED,
        sourceType: NotificationSource.GRADE,
        sourceId: result.saved.id,
        dedupeKey: `grade:${result.saved.id}:${result.saved.updatedAt.toISOString()}`,
        title: result.title,
        message: 'Giáo viên đã cập nhật kết quả học tập của bạn.',
        hrefByRole: {
          [UserRole.STUDENT]: '#student-grades',
          [UserRole.PARENT]: '#parent-grades',
        },
      });
    }
    return result.saved;
  }

  async saveGrade(enrollmentId: string, actor: GradeActor, dto: SaveGradeDto) {
    const result = await this.withSerializableRetry(async (transaction) => {
      const enrollment = await transaction.enrollment.findFirst({
        where: {
          id: enrollmentId,
          status: activeEnrollmentStatuses,
          trainingClass: { teacherId: actor.userId },
        },
        select: { id: true, studentId: true },
      });

      if (!enrollment) {
        throw new NotFoundException('Không tìm thấy học viên thuộc lớp được phân công');
      }

      const previous = await transaction.enrollmentGrade.findUnique({
        where: { enrollmentId },
        select: { score: true, feedback: true },
      });
      const saved = await transaction.enrollmentGrade.upsert({
        where: { enrollmentId },
        create: {
          enrollmentId,
          score: dto.score,
          feedback: dto.feedback?.trim() || null,
          recordedById: actor.userId,
        },
        update: {
          score: dto.score,
          feedback: dto.feedback?.trim() || null,
          recordedById: actor.userId,
        },
        select: gradeFields,
      });
      return {
        saved,
        studentId: enrollment.studentId,
        changed: !previous || Number(previous.score) !== dto.score || previous.feedback !== (dto.feedback?.trim() || null),
      };
    });
    if (result.changed) {
      await this.notifications?.notifyStudentAndParents(result.studentId, {
        type: NotificationType.GRADE_UPDATED,
        sourceType: NotificationSource.GRADE,
        sourceId: result.saved.id,
        dedupeKey: `grade:${result.saved.id}:${result.saved.updatedAt.toISOString()}`,
        title: 'Điểm tổng kết đã được cập nhật',
        message: 'Giáo viên đã cập nhật kết quả học tập của bạn.',
        hrefByRole: {
          [UserRole.STUDENT]: '#student-grades',
          [UserRole.PARENT]: '#parent-grades',
        },
      });
    }
    return result.saved;
  }

  private async withSerializableRetry<T>(
    operation: (transaction: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      try {
        return await this.prisma.$transaction(operation, {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        });
      } catch (error) {
        if (!this.hasPrismaCode(error, 'P2034')) throw error;

        if (attempt === 3) {
          throw new ConflictException(
            'Lớp học vừa được thay đổi đồng thời. Vui lòng tải lại và thử lại.',
          );
        }
      }
    }

    throw new ConflictException('Không thể lưu kết quả học tập. Vui lòng thử lại.');
  }

  private hasPrismaCode(error: unknown, code: string): boolean {
    return (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === code
    );
  }
}
