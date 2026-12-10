import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { EnrollmentStatus, TrainingClassStatus, UserRole } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { ListCourseReviewsDto } from './dto/list-course-reviews.dto';
import { SaveCourseReviewDto } from './dto/save-course-review.dto';

export type CourseReviewActor = { userId: string; role: UserRole };

@Injectable()
export class CourseReviewsService {
  constructor(private readonly prisma: PrismaService) {}

  async mine(actor: CourseReviewActor) {
    this.assertRole(actor, [UserRole.STUDENT]);
    const enrollments = await this.prisma.enrollment.findMany({
      where: {
        studentId: actor.userId,
        status: { in: [EnrollmentStatus.CONFIRMED, EnrollmentStatus.COMPLETED] },
        trainingClass: { status: TrainingClassStatus.COMPLETED },
      },
      orderBy: [{ trainingClass: { endDate: 'desc' } }, { id: 'desc' }],
      select: {
        id: true,
        status: true,
        trainingClass: {
          select: { id: true, code: true, name: true, endDate: true, course: { select: { name: true } } },
        },
        courseReview: { select: { id: true, rating: true, comment: true, createdAt: true, updatedAt: true } },
      },
    });

    return enrollments.map((enrollment) => ({
      enrollmentId: enrollment.id,
      trainingClass: enrollment.trainingClass,
      review: enrollment.courseReview,
    }));
  }

  async save(enrollmentId: string, dto: SaveCourseReviewDto, actor: CourseReviewActor) {
    this.assertRole(actor, [UserRole.STUDENT]);
    const enrollment = await this.prisma.enrollment.findFirst({
      where: {
        id: enrollmentId,
        studentId: actor.userId,
        status: { in: [EnrollmentStatus.CONFIRMED, EnrollmentStatus.COMPLETED] },
        trainingClass: { status: TrainingClassStatus.COMPLETED },
      },
      select: { id: true },
    });
    if (!enrollment) throw new NotFoundException('Không tìm thấy lớp đã hoàn thành để đánh giá');

    const comment = dto.comment?.trim() || null;
    return this.prisma.courseReview.upsert({
      where: { enrollmentId },
      create: { enrollmentId, rating: dto.rating, comment },
      update: { rating: dto.rating, comment },
      select: {
        id: true,
        enrollmentId: true,
        rating: true,
        comment: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  }

  async list(query: ListCourseReviewsDto, actor: CourseReviewActor) {
    this.assertRole(actor, [UserRole.ADMIN, UserRole.TRAINING_STAFF]);
    const pageSize = query.pageSize ?? 20;
    const requestedPage = query.page ?? 1;
    const where = query.trainingClassId ? { enrollment: { trainingClassId: query.trainingClassId } } : {};
    const total = await this.prisma.courseReview.count({ where });
    const totalPages = Math.ceil(total / pageSize);
    const page = totalPages === 0 ? 1 : Math.min(requestedPage, totalPages);
    const items = await this.prisma.courseReview.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        rating: true,
        comment: true,
        createdAt: true,
        updatedAt: true,
        enrollment: {
          select: {
            student: { select: { id: true, fullName: true } },
            trainingClass: {
              select: { id: true, code: true, name: true, course: { select: { name: true } } },
            },
          },
        },
      },
    });
    return { items, total, page, pageSize, totalPages };
  }

  private assertRole(actor: CourseReviewActor, allowed: UserRole[]) {
    if (!actor.userId || !allowed.includes(actor.role)) {
      throw new ForbiddenException('Vai trò không được phép truy cập đánh giá khóa học');
    }
  }
}
