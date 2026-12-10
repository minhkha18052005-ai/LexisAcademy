import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpException,
  HttpStatus,
  Post,
  Req,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { AdmissionActivityType, AdmissionLeadStatus, EnrollmentStatus, TrainingClassStatus, UserRole } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePublicConsultationDto } from './create-public-consultation.dto';

const RATE_WINDOW_MS = 15 * 60 * 1000;
const RATE_MAX_REQUESTS = 5;

@ApiTags('Public')
@Controller()
export class PublicController {
  // shortcut: in-memory rate limiter for single-instance deployment; replace with Redis/Throttler when scaling horizontally.
  private readonly submissionLog = new Map<string, number[]>();

  constructor(private readonly prisma: PrismaService) {}

  @Get('public/overview')
  @ApiOperation({ summary: 'Dữ liệu công khai tổng hợp của trung tâm (không chứa thông tin nhạy cảm)' })
  async getOverview() {
    const [programs, courses, classes, teachers, reviews, activeStudentCount] = await Promise.all([
      this.prisma.trainingProgram.findMany({
        where: { isActive: true },
        orderBy: { code: 'asc' },
        select: {
          id: true,
          code: true,
          name: true,
          description: true,
          _count: { select: { courses: { where: { isActive: true } } } },
        },
      }),
      this.prisma.course.findMany({
        where: { isActive: true },
        orderBy: [{ programId: 'asc' }, { tuitionFee: 'asc' }],
        select: {
          id: true,
          code: true,
          name: true,
          description: true,
          level: true,
          tuitionFee: true,
          durationWeeks: true,
          programId: true,
          program: { select: { id: true, code: true, name: true } },
        },
      }),
      this.prisma.trainingClass.findMany({
        where: { status: { in: [TrainingClassStatus.OPEN, TrainingClassStatus.IN_PROGRESS] } },
        orderBy: [{ status: 'asc' }, { startDate: 'asc' }],
        select: {
          id: true,
          code: true,
          name: true,
          startDate: true,
          endDate: true,
          weekday: true,
          startTime: true,
          endTime: true,
          roomName: true,
          capacity: true,
          status: true,
          course: { select: { id: true, code: true, name: true, level: true, tuitionFee: true } },
          teacher: { select: { id: true, fullName: true } },
          _count: { select: { enrollments: { where: { status: { in: [EnrollmentStatus.CONFIRMED, EnrollmentStatus.PENDING] } } } } },
        },
      }),
      this.prisma.user.findMany({
        where: { role: UserRole.TEACHER, isActive: true },
        orderBy: { fullName: 'asc' },
        select: {
          id: true,
          fullName: true,
          teachingClasses: {
            where: { status: { in: [TrainingClassStatus.OPEN, TrainingClassStatus.IN_PROGRESS, TrainingClassStatus.COMPLETED] } },
            select: { course: { select: { name: true, level: true, program: { select: { name: true } } } } },
          },
        },
      }),
      this.prisma.courseReview.findMany({
        orderBy: [{ rating: 'desc' }, { createdAt: 'desc' }],
        take: 12,
        select: {
          id: true,
          rating: true,
          comment: true,
          createdAt: true,
          enrollment: {
            select: {
              student: { select: { fullName: true } },
              trainingClass: {
                select: {
                  name: true,
                  course: { select: { code: true, name: true, level: true } },
                },
              },
            },
          },
        },
      }),
      this.prisma.user.count({ where: { role: UserRole.STUDENT, isActive: true } }),
    ]);

    const openClasses = classes.map((cls) => ({
      id: cls.id,
      code: cls.code,
      name: cls.name,
      startDate: cls.startDate,
      endDate: cls.endDate,
      weekday: cls.weekday,
      startTime: cls.startTime,
      endTime: cls.endTime,
      roomName: cls.roomName,
      capacity: cls.capacity,
      enrolledCount: cls._count.enrollments,
      availableSeats: Math.max(0, cls.capacity - cls._count.enrollments),
      status: cls.status,
      course: cls.course,
      teacherName: cls.teacher?.fullName ?? null,
    }));

    const publicTeachers = teachers.map((t) => {
      const specialties = Array.from(
        new Set(t.teachingClasses.map((c) => c.course.program?.name ?? c.course.name)),
      );
      const coursesTaught = Array.from(new Set(t.teachingClasses.map((c) => c.course.name)));
      return {
        id: t.id,
        fullName: t.fullName,
        specialties: specialties.length > 0 ? specialties : ['Tiếng Anh tổng quát'],
        coursesTaught: coursesTaught.slice(0, 3),
      };
    });

    const publicReviews = reviews.map((r) => ({
      id: r.id,
      rating: r.rating,
      comment: r.comment,
      createdAt: r.createdAt,
      studentName: r.enrollment.student.fullName,
      courseCode: r.enrollment.trainingClass.course.code,
      courseName: r.enrollment.trainingClass.course.name,
      className: r.enrollment.trainingClass.name,
    }));

    const avgRating =
      publicReviews.length > 0
        ? Number((publicReviews.reduce((sum, r) => sum + r.rating, 0) / publicReviews.length).toFixed(1))
        : 0;

    return {
      stats: {
        programCount: programs.length,
        courseCount: courses.length,
        openClassCount: openClasses.filter((c) => c.status === TrainingClassStatus.OPEN).length,
        activeClassCount: openClasses.filter((c) => c.status === TrainingClassStatus.IN_PROGRESS).length,
        teacherCount: publicTeachers.length,
        studentCount: activeStudentCount,
        reviewCount: publicReviews.length,
        averageRating: avgRating,
      },
      programs,
      courses,
      openClasses,
      teachers: publicTeachers,
      reviews: publicReviews,
    };
  }

  @Post('admissions/public')
  @ApiOperation({ summary: 'Tiếp nhận đăng ký tư vấn công khai từ website và tạo AdmissionLead' })
  async createPublicConsultation(
    @Body() dto: CreatePublicConsultationDto,
    @Req() request: Request,
  ) {
    const normalizedPhone = dto.phone.trim();
    const clientIp = (request.ip || request.socket?.remoteAddress || 'unknown').trim();
    const rateKey = `${clientIp}:${normalizedPhone}`;
    const now = Date.now();
    const recent = (this.submissionLog.get(rateKey) ?? []).filter((ts) => now - ts < RATE_WINDOW_MS);
    if (recent.length >= RATE_MAX_REQUESTS) {
      throw new HttpException(
        'Bạn đã gửi quá nhiều yêu cầu trong thời gian ngắn. Vui lòng thử lại sau ít phút.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const fullName = dto.fullName.trim();
    if (fullName.length < 2) {
      throw new BadRequestException('Vui lòng nhập họ và tên hợp lệ.');
    }

    let interestCourseId: string | null = null;
    if (dto.interestCourseId?.trim()) {
      const course = await this.prisma.course.findFirst({
        where: { id: dto.interestCourseId.trim(), isActive: true },
        select: { id: true },
      });
      if (course) interestCourseId = course.id;
    }

    const intakeActor = await this.prisma.user.findFirst({
      where: { role: { in: [UserRole.TRAINING_STAFF, UserRole.ADMIN] }, isActive: true },
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    });
    if (!intakeActor) {
      throw new BadRequestException('Hệ thống chưa sẵn sàng tiếp nhận tư vấn. Vui lòng liên hệ hotline.');
    }

    const lead = await this.prisma.admissionLead.create({
      data: {
        fullName,
        phone: normalizedPhone,
        email: dto.email?.trim().toLowerCase() || null,
        source: 'WEBSITE',
        desiredLevel: dto.desiredLevel?.trim() || null,
        status: AdmissionLeadStatus.NEW,
        interestCourseId,
        createdById: intakeActor.id,
        activities: {
          create: {
            actorId: intakeActor.id,
            type: AdmissionActivityType.CONSULTATION,
            details: dto.note?.trim()
              ? `Đăng ký tư vấn qua Website: ${dto.note.trim()}`
              : 'Khách hàng gửi đăng ký tư vấn qua Website công khai.',
          },
        },
      },
      select: {
        id: true,
        fullName: true,
        status: true,
        createdAt: true,
      },
    });

    recent.push(now);
    this.submissionLog.set(rateKey, recent);

    return {
      id: lead.id,
      referenceCode: `TV-${lead.id.slice(-6).toUpperCase()}`,
      fullName: lead.fullName,
      status: lead.status,
      createdAt: lead.createdAt,
    };
  }
}
