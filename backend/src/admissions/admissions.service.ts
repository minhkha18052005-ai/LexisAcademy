import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import {
  AdmissionActivityType,
  AdmissionLeadStatus,
  EnrollmentStatus,
  TrainingClassStatus,
  UserRole,
} from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { CreateAdmissionActivityDto } from './dto/create-admission-activity.dto';
import { CreateAdmissionLeadDto } from './dto/create-admission-lead.dto';
import { ListAdmissionLeadsDto } from './dto/list-admission-leads.dto';
import { UpdateAdmissionLeadDto } from './dto/update-admission-lead.dto';

export type AdmissionActor = { userId: string; role: UserRole };

const leadSelect = {
  id: true,
  fullName: true,
  email: true,
  phone: true,
  guardianName: true,
  guardianPhone: true,
  source: true,
  desiredLevel: true,
  status: true,
  consultationAt: true,
  trialAt: true,
  trialClassId: true,
  placementLevel: true,
  placementNotes: true,
  closedReason: true,
  interestCourseId: true,
  linkedEnrollmentId: true,
  createdAt: true,
  updatedAt: true,
  interestCourse: { select: { id: true, code: true, name: true, level: true } },
  trialClass: { select: { id: true, code: true, name: true } },
  linkedEnrollment: {
    select: {
      id: true,
      status: true,
      trainingClass: { select: { id: true, code: true, name: true, course: { select: { id: true, code: true, name: true } } } },
    },
  },
} as const;

@Injectable()
export class AdmissionsService {
  constructor(private readonly prisma: PrismaService) {}

  async catalog(actor: AdmissionActor) {
    this.assertStaff(actor);
    const [courses, classes] = await Promise.all([
      this.prisma.course.findMany({
        where: { isActive: true },
        orderBy: [{ name: 'asc' }],
        select: { id: true, code: true, name: true, level: true },
      }),
      this.prisma.trainingClass.findMany({
        where: { status: TrainingClassStatus.OPEN, endDate: { gte: new Date() } },
        orderBy: [{ startDate: 'asc' }, { name: 'asc' }],
        select: {
          id: true,
          code: true,
          name: true,
          startDate: true,
          endDate: true,
          capacity: true,
          course: { select: { id: true, code: true, name: true, level: true } },
          _count: { select: { enrollments: { where: { status: { in: [EnrollmentStatus.PENDING, EnrollmentStatus.CONFIRMED] } } } } },
        },
      }),
    ]);
    return { courses, trialClasses: classes.map(({ _count, ...trainingClass }) => ({
      ...trainingClass,
      availableSeats: Math.max(0, trainingClass.capacity - _count.enrollments),
    })) };
  }

  async list(query: ListAdmissionLeadsDto, actor: AdmissionActor) {
    this.assertStaff(actor);
    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 20));
    const search = query.search?.trim();
    const where: Prisma.AdmissionLeadWhereInput = {
      ...(query.status && { status: query.status }),
      ...(search && { OR: [
        { fullName: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
        { phone: { contains: search } },
      ] }),
    };
    const [items, total] = await Promise.all([
      this.prisma.admissionLead.findMany({
        where,
        orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: { ...leadSelect, _count: { select: { activities: true } } },
      }),
      this.prisma.admissionLead.count({ where }),
    ]);
    return { items, total, page, pageSize, totalPages: Math.ceil(total / pageSize) };
  }

  async get(leadId: string, actor: AdmissionActor) {
    this.assertStaff(actor);
    const lead = await this.prisma.admissionLead.findUnique({
      where: { id: leadId },
      select: {
        ...leadSelect,
        activities: {
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          select: { id: true, type: true, details: true, scheduledAt: true, createdAt: true, actor: { select: { fullName: true, role: true } } },
        },
      },
    });
    if (!lead) throw new NotFoundException('Không tìm thấy hồ sơ tuyển sinh');
    return lead;
  }

  async create(dto: CreateAdmissionLeadDto, actor: AdmissionActor) {
    this.assertStaff(actor);
    this.assertContact(dto.email, dto.phone);
    if (dto.interestCourseId) await this.assertActiveCourse(dto.interestCourseId);
    return this.prisma.$transaction(async (tx) => {
      const lead = await tx.admissionLead.create({
        data: {
          fullName: dto.fullName.trim(),
          email: this.normalizeEmail(dto.email),
          phone: this.normalizeText(dto.phone),
          guardianName: this.normalizeText(dto.guardianName),
          guardianPhone: this.normalizeText(dto.guardianPhone),
          source: this.normalizeText(dto.source),
          desiredLevel: this.normalizeText(dto.desiredLevel),
          interestCourseId: dto.interestCourseId || null,
          createdById: actor.userId,
        },
        select: leadSelect,
      });
      await tx.admissionLeadActivity.create({
        data: { leadId: lead.id, actorId: actor.userId, type: AdmissionActivityType.NOTE, details: 'Tạo hồ sơ người quan tâm.' },
      });
      return lead;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  async update(leadId: string, dto: UpdateAdmissionLeadDto, actor: AdmissionActor) {
    this.assertStaff(actor);
    const lead = await this.findLeadOrThrow(leadId);
    if (lead.status === AdmissionLeadStatus.ENROLLED) throw new ConflictException('Hồ sơ đã liên kết ghi danh, không thể sửa thông tin tuyển sinh');
    const email = dto.email !== undefined ? this.normalizeEmail(dto.email) : lead.email;
    const phone = dto.phone !== undefined ? this.normalizeText(dto.phone) : lead.phone;
    this.assertContact(email ?? undefined, phone ?? undefined);
    if (dto.interestCourseId) await this.assertActiveCourse(dto.interestCourseId);
    try {
      return await this.prisma.admissionLead.update({
        where: { id: leadId },
        data: {
          ...(dto.fullName !== undefined && { fullName: dto.fullName.trim() }),
          ...(dto.email !== undefined && { email }),
          ...(dto.phone !== undefined && { phone }),
          ...(dto.guardianName !== undefined && { guardianName: this.normalizeText(dto.guardianName) }),
          ...(dto.guardianPhone !== undefined && { guardianPhone: this.normalizeText(dto.guardianPhone) }),
          ...(dto.source !== undefined && { source: this.normalizeText(dto.source) }),
          ...(dto.desiredLevel !== undefined && { desiredLevel: this.normalizeText(dto.desiredLevel) }),
          ...(dto.interestCourseId !== undefined && { interestCourseId: dto.interestCourseId || null }),
        },
        select: leadSelect,
      });
    } catch (error) {
      if (this.hasPrismaCode(error, 'P2025')) throw new NotFoundException('Không tìm thấy hồ sơ tuyển sinh');
      throw error;
    }
  }

  async addActivity(leadId: string, dto: CreateAdmissionActivityDto, actor: AdmissionActor) {
    this.assertStaff(actor);
    const lead = await this.findLeadOrThrow(leadId);
    if (lead.status === AdmissionLeadStatus.ENROLLED || lead.status === AdmissionLeadStatus.LOST) {
      throw new ConflictException('Hồ sơ đã đóng, không thể thêm hoạt động');
    }
    const details = dto.details.trim();
    if (!details) throw new BadRequestException('Nội dung hoạt động không được để trống');
    const scheduledAt = dto.scheduledAt ? new Date(dto.scheduledAt) : null;
    if (dto.scheduledAt && Number.isNaN(scheduledAt?.getTime())) throw new BadRequestException('Thời gian hoạt động không hợp lệ');
    if (dto.type === AdmissionActivityType.TRIAL_SCHEDULED && (!scheduledAt || scheduledAt <= new Date())) {
      throw new BadRequestException('Lịch học thử phải có thời gian trong tương lai');
    }
    if (dto.type === AdmissionActivityType.TRIAL_COMPLETED && lead.status !== AdmissionLeadStatus.TRIAL_SCHEDULED) {
      throw new ConflictException('Chỉ ghi nhận hoàn tất học thử sau khi đã có lịch học thử');
    }
    if (dto.type === AdmissionActivityType.PLACEMENT_ASSESSED && !dto.placementLevel?.trim()) {
      throw new BadRequestException('Cần nhập trình độ xếp lớp sau kiểm tra đầu vào');
    }
    if (dto.trialClassId) await this.assertTrialClass(dto.trialClassId, lead.interestCourseId);

    const nextStatus = this.nextStatus(lead.status, dto.type);
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.admissionLead.update({
        where: { id: leadId },
        data: {
          status: nextStatus,
          ...(dto.type === AdmissionActivityType.CONSULTATION && scheduledAt && { consultationAt: scheduledAt }),
          ...(dto.type === AdmissionActivityType.TRIAL_SCHEDULED && { trialAt: scheduledAt, trialClassId: dto.trialClassId || null }),
          ...(dto.type === AdmissionActivityType.PLACEMENT_ASSESSED && {
            placementLevel: dto.placementLevel!.trim(),
            placementNotes: details,
          }),
        },
        select: leadSelect,
      });
      const activity = await tx.admissionLeadActivity.create({
        data: { leadId, actorId: actor.userId, type: dto.type, details, scheduledAt },
        select: { id: true, type: true, details: true, scheduledAt: true, createdAt: true },
      });
      return { lead: updated, activity };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  async close(leadId: string, reason: string, actor: AdmissionActor) {
    this.assertStaff(actor);
    const lead = await this.findLeadOrThrow(leadId);
    if (lead.status === AdmissionLeadStatus.ENROLLED) throw new ConflictException('Không thể đóng hồ sơ đã liên kết ghi danh');
    const details = reason.trim();
    if (!details) throw new BadRequestException('Cần nêu lý do đóng hồ sơ');
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.admissionLead.update({
        where: { id: leadId },
        data: { status: AdmissionLeadStatus.LOST, closedReason: details },
        select: leadSelect,
      });
      await tx.admissionLeadActivity.create({
        data: { leadId, actorId: actor.userId, type: AdmissionActivityType.NOTE, details: `Đóng hồ sơ: ${details}` },
      });
      return updated;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  async linkEnrollment(leadId: string, enrollmentId: string, actor: AdmissionActor) {
    this.assertStaff(actor);
    const lead = await this.findLeadOrThrow(leadId);
    if (
      lead.status === AdmissionLeadStatus.ENROLLED ||
      lead.linkedEnrollmentId
    ) {
      if (lead.linkedEnrollmentId === enrollmentId) return lead;
      throw new ConflictException('Hồ sơ đã liên kết với một ghi danh khác');
    }
    if (lead.status === AdmissionLeadStatus.LOST) throw new ConflictException('Không thể liên kết ghi danh với hồ sơ đã đóng');
    const enrollment = await this.prisma.enrollment.findUnique({
      where: { id: enrollmentId },
      select: {
        id: true,
        status: true,
        admissionLead: { select: { id: true } },
        student: { select: { email: true, phone: true } },
        trainingClass: { select: { courseId: true } },
      },
    });
    if (!enrollment || enrollment.status === EnrollmentStatus.CANCELLED || enrollment.status === EnrollmentStatus.TRANSFERRED) {
      throw new NotFoundException('Không tìm thấy ghi danh đang có hiệu lực');
    }
    if (enrollment.admissionLead && enrollment.admissionLead.id !== leadId) {
      throw new ConflictException('Ghi danh này đã được liên kết với một hồ sơ tư vấn khác');
    }
    const emailMatches = Boolean(lead.email && enrollment.student.email && lead.email.toLowerCase() === enrollment.student.email.toLowerCase());
    const phoneMatches = Boolean(lead.phone && enrollment.student.phone && this.digits(lead.phone) === this.digits(enrollment.student.phone));
    if (!emailMatches && !phoneMatches) throw new ConflictException('Thông tin liên hệ của hồ sơ không khớp với học viên trong ghi danh');
    if (lead.interestCourseId && enrollment.trainingClass.courseId !== lead.interestCourseId) {
      throw new ConflictException('Ghi danh thuộc khóa học khác với khóa học người quan tâm đã chọn');
    }
    const nextStatus = enrollment.status === EnrollmentStatus.CONFIRMED || enrollment.status === EnrollmentStatus.COMPLETED
      ? AdmissionLeadStatus.ENROLLED
      : AdmissionLeadStatus.ENROLLMENT_PENDING;
    try {
      return await this.prisma.$transaction(async (tx) => {
        const updated = await tx.admissionLead.update({
          where: { id: leadId },
          data: { linkedEnrollmentId: enrollment.id, status: nextStatus },
          select: leadSelect,
        });
        await tx.admissionLeadActivity.create({
          data: { leadId, actorId: actor.userId, type: AdmissionActivityType.ENROLLMENT_LINKED, details: `Liên kết với ghi danh ${enrollment.id}.` },
        });
        return updated;
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if (typeof error === 'object' && error !== null && 'code' in error && (error as { code?: string }).code === 'P2002') {
        throw new ConflictException('Ghi danh này đã được liên kết với một hồ sơ tư vấn khác');
      }
      throw error;
    }
  }

  async enrollmentCandidates(leadId: string, actor: AdmissionActor) {
    this.assertStaff(actor);
    const lead = await this.findLeadOrThrow(leadId);
    if (!lead.email && !lead.phone) return [];
    return this.prisma.enrollment.findMany({
      where: {
        admissionLead: { is: null },
        status: { notIn: [EnrollmentStatus.CANCELLED, EnrollmentStatus.TRANSFERRED] },
        ...(lead.interestCourseId && { trainingClass: { courseId: lead.interestCourseId } }),
        student: { OR: [
          ...(lead.email ? [{ email: { equals: lead.email, mode: 'insensitive' as const } }] : []),
          ...(lead.phone ? [{ phone: { equals: lead.phone } }] : []),
        ] },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: {
        id: true,
        status: true,
        student: { select: { fullName: true, email: true, phone: true } },
        trainingClass: { select: { id: true, code: true, name: true, course: { select: { code: true, name: true } } } },
      },
    });
  }

  private async findLeadOrThrow(leadId: string) {
    const lead = await this.prisma.admissionLead.findUnique({ where: { id: leadId }, select: {
      id: true, email: true, phone: true, status: true, interestCourseId: true, linkedEnrollmentId: true,
    } });
    if (!lead) throw new NotFoundException('Không tìm thấy hồ sơ tuyển sinh');
    return lead;
  }

  private async assertActiveCourse(courseId: string) {
    const course = await this.prisma.course.findFirst({ where: { id: courseId, isActive: true }, select: { id: true } });
    if (!course) throw new NotFoundException('Không tìm thấy khóa học đang hoạt động');
  }

  private async assertTrialClass(classId: string, interestCourseId: string | null) {
    const trainingClass = await this.prisma.trainingClass.findFirst({
      where: { id: classId, status: TrainingClassStatus.OPEN, ...(interestCourseId && { courseId: interestCourseId }) },
      select: { id: true },
    });
    if (!trainingClass) throw new BadRequestException('Lớp học thử không mở hoặc không thuộc khóa học đã chọn');
  }

  private nextStatus(status: AdmissionLeadStatus, type: AdmissionActivityType): AdmissionLeadStatus {
    if (type === AdmissionActivityType.CONSULTATION && status === AdmissionLeadStatus.NEW) return AdmissionLeadStatus.CONTACTED;
    if (type === AdmissionActivityType.TRIAL_SCHEDULED) return AdmissionLeadStatus.TRIAL_SCHEDULED;
    if (type === AdmissionActivityType.TRIAL_COMPLETED) return AdmissionLeadStatus.TRIAL_COMPLETED;
    if (type === AdmissionActivityType.PLACEMENT_ASSESSED) return AdmissionLeadStatus.PLACEMENT_ASSESSED;
    return status;
  }

  private assertStaff(actor: AdmissionActor) {
    if (actor.role !== UserRole.ADMIN && actor.role !== UserRole.TRAINING_STAFF) {
      throw new ForbiddenException('Chỉ quản trị viên và nhân viên đào tạo được truy cập hồ sơ tuyển sinh');
    }
  }

  private assertContact(email?: string, phone?: string) {
    if (!email && !phone) throw new BadRequestException('Cần cung cấp email hoặc số điện thoại liên hệ');
  }

  private normalizeEmail(value?: string) { return value?.trim().toLowerCase() || null; }
  private normalizeText(value?: string) { return value?.trim() || null; }
  private digits(value: string) { return value.replace(/\D/g, ''); }

  private hasPrismaCode(error: unknown, code: string) {
    return typeof error === 'object' && error !== null && 'code' in error && error.code === code;
  }
}
