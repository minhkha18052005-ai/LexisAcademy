import { BadRequestException, Injectable } from '@nestjs/common';
import {
  AdmissionActivityType,
  AdmissionLeadStatus,
  AttendanceStatus,
  EnrollmentStatus,
  PaymentStatus,
} from '../generated/prisma/enums';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { TuitionBalancesQueryDto } from './dto/tuition-balances-query.dto';
import { applicableTuition } from '../payments/tuition-amount';

const VIETNAM_UTC_OFFSET_HOURS = 7;

type PaymentReportClass = {
  classId: string;
  classCode: string;
  className: string;
  courseCode: string;
  courseName: string;
  currency: string;
  provider: string;
  paymentCount: number;
  amount: bigint;
};

function parseVietnamDate(value: string, field: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new BadRequestException(`${field} phải có định dạng YYYY-MM-DD`);
  }

  const [year, month, day] = value.split('-').map(Number);
  const utcDate = Date.UTC(year, month - 1, day);
  const parsedDate = new Date(utcDate);

  if (
    parsedDate.getUTCFullYear() !== year ||
    parsedDate.getUTCMonth() !== month - 1 ||
    parsedDate.getUTCDate() !== day
  ) {
    throw new BadRequestException(`${field} không phải ngày hợp lệ`);
  }

  return new Date(utcDate - VIETNAM_UTC_OFFSET_HOURS * 60 * 60 * 1000);
}

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async getTuitionBalances(query: TuitionBalancesQueryDto) {
    const pageSize = query.pageSize ?? 20;
    const requestedPage = query.page ?? 1;
    const search = query.q?.trim();
    const where: Prisma.EnrollmentWhereInput = {
      status: { in: [EnrollmentStatus.CONFIRMED, EnrollmentStatus.COMPLETED] },
      ...(search && {
        OR: [
          { student: { is: { fullName: { contains: search, mode: 'insensitive' } } } },
          { student: { is: { email: { contains: search, mode: 'insensitive' } } } },
          { trainingClass: { is: { code: { contains: search, mode: 'insensitive' } } } },
          { trainingClass: { is: { name: { contains: search, mode: 'insensitive' } } } },
          { trainingClass: { is: { course: { is: { code: { contains: search, mode: 'insensitive' } } } } } },
          { trainingClass: { is: { course: { is: { name: { contains: search, mode: 'insensitive' } } } } } },
        ],
      }),
    };
    const total = await this.prisma.enrollment.count({ where });
    const totalPages = Math.ceil(total / pageSize);
    const page = totalPages === 0 ? 1 : Math.min(requestedPage, totalPages);
    const enrollments = await this.prisma.enrollment.findMany({
      where,
      orderBy: [{ enrolledAt: 'desc' }, { id: 'asc' }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        status: true,
        enrolledAt: true,
        tuitionAtEnrollment: true,
        tuitionAdjustments: { select: { amount: true, kind: true, reason: true, createdAt: true, actor: { select: { fullName: true } } }, orderBy: [{ createdAt: 'desc' }, { id: 'asc' }] },
        student: { select: { id: true, fullName: true, email: true } },
        trainingClass: {
          select: {
            id: true,
            code: true,
            name: true,
            course: { select: { code: true, name: true } },
          },
        },
        payments: {
          where: { status: { in: [PaymentStatus.SUCCESS, PaymentStatus.PENDING] } },
          select: { amount: true, currency: true, status: true },
        },
      },
    });

    const items = enrollments.map((enrollment) => {
      const tuition = applicableTuition(enrollment);
      let paid = new Prisma.Decimal(0);
      let pending = new Prisma.Decimal(0);
      let unmatchedPaymentCount = 0;

      for (const payment of enrollment.payments) {
        if (payment.currency !== 'VND') {
          unmatchedPaymentCount += 1;
          continue;
        }
        if (payment.status === PaymentStatus.SUCCESS) {
          paid = paid.plus(payment.amount.toString());
        } else if (payment.status === PaymentStatus.PENDING) {
          pending = pending.plus(payment.amount.toString());
        }
      }

      const balance = tuition?.minus(paid);

      return {
        enrollmentId: enrollment.id,
        enrollmentStatus: enrollment.status,
        enrolledAt: enrollment.enrolledAt.toISOString(),
        student: enrollment.student,
        trainingClass: {
          id: enrollment.trainingClass.id,
          code: enrollment.trainingClass.code,
          name: enrollment.trainingClass.name,
          courseCode: enrollment.trainingClass.course.code,
          courseName: enrollment.trainingClass.course.name,
        },
        currency: 'VND',
        baseTuition: enrollment.tuitionAtEnrollment?.toString() ?? null,
        adjustments: enrollment.tuitionAdjustments.map((a) => ({
          kind: a.kind, amount: a.amount.toString(), reason: a.reason, actor: a.actor.fullName,
          createdAt: a.createdAt.toISOString(),
        })),
        tuitionAmount: tuition?.toFixed(2) ?? null,
        paidAmount: paid.toFixed(2),
        pendingAmount: pending.toFixed(2),
        outstandingAmount: balance ? Prisma.Decimal.max(balance, 0).toFixed(2) : null,
        overpaidAmount: balance ? Prisma.Decimal.max(balance.negated(), 0).toFixed(2) : null,
        unmatchedPaymentCount,
      };
    });

    return { items, total, page, pageSize, totalPages };
  }

  async getDataIntegrityReport() {
    const duplicateGroups = await this.prisma.classSession.groupBy({
      by: ['trainingClassId', 'sessionDate'],
      _count: { _all: true },
      having: { id: { _count: { gt: 1 } } },
      orderBy: [{ sessionDate: 'asc' }, { trainingClassId: 'asc' }],
    });

    if (duplicateGroups.length === 0) {
      return { summary: { duplicateDateCount: 0, duplicateSessionCount: 0 }, groups: [] };
    }

    const duplicateSessions = await this.prisma.classSession.findMany({
      where: {
        OR: duplicateGroups.map(({ trainingClassId, sessionDate }) => ({
          trainingClassId,
          sessionDate,
        })),
      },
      orderBy: [
        { sessionDate: 'asc' },
        { trainingClassId: 'asc' },
        { createdAt: 'asc' },
        { id: 'asc' },
      ],
      select: {
        id: true,
        trainingClassId: true,
        sessionDate: true,
        topic: true,
        createdAt: true,
        trainingClass: { select: { code: true, name: true } },
      },
    });

    const attendanceGroups = duplicateSessions.length > 0
      ? await this.prisma.attendanceRecord.groupBy({
          by: ['sessionId', 'status'],
          where: { sessionId: { in: duplicateSessions.map(({ id }) => id) } },
          _count: { _all: true },
        })
      : [];

    const attendanceBySession = new Map(duplicateSessions.map(({ id }) => [id, {
      present: 0,
      late: 0,
      absent: 0,
      excused: 0,
      unmarked: 0,
    }]));

    for (const group of attendanceGroups) {
      const counts = attendanceBySession.get(group.sessionId);
      if (!counts) continue;

      if (group.status === AttendanceStatus.PRESENT) counts.present += group._count._all;
      else if (group.status === AttendanceStatus.LATE) counts.late += group._count._all;
      else if (group.status === AttendanceStatus.ABSENT) counts.absent += group._count._all;
      else if (group.status === AttendanceStatus.EXCUSED) counts.excused += group._count._all;
      else counts.unmarked += group._count._all;
    }

    const sessionsByGroup = new Map<string, typeof duplicateSessions>();
    for (const session of duplicateSessions) {
      const key = `${session.trainingClassId}:${session.sessionDate.toISOString().slice(0, 10)}`;
      const group = sessionsByGroup.get(key) ?? [];
      group.push(session);
      sessionsByGroup.set(key, group);
    }

    const groups = duplicateGroups.map(({ trainingClassId, sessionDate }) => {
      const key = `${trainingClassId}:${sessionDate.toISOString().slice(0, 10)}`;
      const sessions = sessionsByGroup.get(key) ?? [];
      const trainingClass = sessions[0]?.trainingClass;
      return {
        trainingClassId,
        classCode: trainingClass?.code ?? '—',
        className: trainingClass?.name ?? 'Lớp không xác định',
        sessionDate: sessionDate.toISOString().slice(0, 10),
        sessionCount: sessions.length,
        sessions: sessions.map((session) => ({
          id: session.id,
          topic: session.topic,
          createdAt: session.createdAt.toISOString(),
          attendanceRecordCount: Object.values(attendanceBySession.get(session.id) ?? {}).reduce(
            (sum, count) => sum + count,
            0,
          ),
          attendanceStatusCounts: attendanceBySession.get(session.id) ?? {
            present: 0,
            late: 0,
            absent: 0,
            excused: 0,
            unmarked: 0,
          },
        })),
      };
    }).filter((group) => group.sessionCount > 1);

    return {
      summary: {
        duplicateDateCount: groups.length,
        duplicateSessionCount: groups.reduce((sum, group) => sum + group.sessionCount, 0),
      },
      groups,
    };
  }

  async getAcademicReport() {
    const includedEnrollmentStatuses = [
      EnrollmentStatus.CONFIRMED,
      EnrollmentStatus.COMPLETED,
    ];
    const classes = await this.prisma.trainingClass.findMany({
      orderBy: [{ startDate: 'desc' }, { code: 'asc' }],
      select: {
        id: true,
        code: true,
        name: true,
        startDate: true,
        endDate: true,
        capacity: true,
        status: true,
        course: { select: { code: true, name: true } },
        teacher: { select: { fullName: true } },
        assessments: { select: { id: true } },
        learningMaterials: {
          where: { isPublished: true },
          select: { id: true },
        },
        learningAssignments: {
          where: { isPublished: true },
          select: {
            submissions: {
              where: {
                enrollment: { status: { in: includedEnrollmentStatuses } },
              },
              select: { enrollmentId: true },
            },
          },
        },
        learningQuizzes: {
          where: { isPublished: true },
          select: {
            attempts: {
              where: {
                status: 'SUBMITTED',
                enrollment: { status: { in: includedEnrollmentStatuses } },
              },
              select: { enrollmentId: true },
            },
          },
        },
        classSessions: {
          select: {
            records: {
              where: {
                enrollment: { status: { in: includedEnrollmentStatuses } },
              },
              select: { status: true },
            },
          },
        },
        enrollments: {
          where: { status: { in: includedEnrollmentStatuses } },
          select: {
            id: true,
            grade: { select: { score: true } },
            assessmentResults: {
              select: {
                score: true,
                assessment: { select: { maxScore: true, weight: true } },
              },
            },
            payments: {
              where: {
                status: { in: [PaymentStatus.SUCCESS, PaymentStatus.PENDING] },
              },
              select: { amount: true, currency: true, status: true },
            },
          },
        },
      },
    });

    const reportClasses = classes.map((trainingClass) => {
        const attendance = {
          present: 0,
          late: 0,
          absent: 0,
          excused: 0,
          unmarked: 0,
        };
        let gradedEnrollmentCount = 0;
        let gradeTotal = 0;
        let paidCount = 0;
        let pendingCount = 0;
        const paidByCurrency = new Map<string, { count: number; amount: bigint }>();

        const assignmentParticipantCount = trainingClass.learningAssignments.reduce(
          (total, assignment) =>
            total + new Set(assignment.submissions.map((submission) => submission.enrollmentId)).size,
          0,
        );
        const assignmentSubmissionCount = trainingClass.learningAssignments.reduce(
          (total, assignment) => total + assignment.submissions.length,
          0,
        );
        const quizParticipantCount = trainingClass.learningQuizzes.reduce(
          (total, quiz) =>
            total + new Set(quiz.attempts.map((attempt) => attempt.enrollmentId)).size,
          0,
        );
        const quizAttemptCount = trainingClass.learningQuizzes.reduce(
          (total, quiz) => total + quiz.attempts.length,
          0,
        );
        const assignmentOpportunityCount =
          trainingClass.learningAssignments.length * trainingClass.enrollments.length;
        const quizOpportunityCount =
          trainingClass.learningQuizzes.length * trainingClass.enrollments.length;

        for (const session of trainingClass.classSessions) {
          for (const record of session.records) {
            if (record.status === AttendanceStatus.PRESENT) attendance.present += 1;
            else if (record.status === AttendanceStatus.LATE) attendance.late += 1;
            else if (record.status === AttendanceStatus.ABSENT) attendance.absent += 1;
            else if (record.status === AttendanceStatus.EXCUSED) attendance.excused += 1;
            else attendance.unmarked += 1;
          }
        }

        for (const enrollment of trainingClass.enrollments) {
          const results = enrollment.assessmentResults;
          let normalizedGrade: number | null = null;
          if (results.length > 0) {
            let weightedScore = 0;
            let totalWeight = 0;
            for (const result of results) {
              const maxScore = Number(result.assessment.maxScore.toString());
              const weight = Number(result.assessment.weight.toString());
              if (maxScore <= 0 || weight <= 0) continue;
              weightedScore +=
                (Number(result.score.toString()) / maxScore) * 10 * weight;
              totalWeight += weight;
            }
            if (totalWeight > 0) normalizedGrade = weightedScore / totalWeight;
          } else if (enrollment.grade) {
            normalizedGrade = Number(enrollment.grade.score.toString());
          }

          if (normalizedGrade !== null && Number.isFinite(normalizedGrade)) {
            gradedEnrollmentCount += 1;
            gradeTotal += normalizedGrade;
          }

          for (const payment of enrollment.payments) {
            if (payment.status === PaymentStatus.PENDING) {
              pendingCount += 1;
              continue;
            }
            paidCount += 1;
            const current = paidByCurrency.get(payment.currency);
            const amount = BigInt(payment.amount.toString());
            if (current) {
              current.count += 1;
              current.amount += amount;
            } else {
              paidByCurrency.set(payment.currency, { count: 1, amount });
            }
          }
        }

        const markedAttendance =
          attendance.present + attendance.late + attendance.absent + attendance.excused;
        const attendanceRate = markedAttendance > 0
          ? Math.round(((attendance.present + attendance.late) / markedAttendance) * 10000) / 100
          : null;

        return {
          classId: trainingClass.id,
          classCode: trainingClass.code,
          className: trainingClass.name,
          courseCode: trainingClass.course.code,
          courseName: trainingClass.course.name,
          status: trainingClass.status,
          teacherName: trainingClass.teacher?.fullName ?? null,
          startDate: trainingClass.startDate.toISOString().slice(0, 10),
          endDate: trainingClass.endDate.toISOString().slice(0, 10),
          enrollmentCount: trainingClass.enrollments.length,
          capacity: trainingClass.capacity,
          sessionCount: trainingClass.classSessions.length,
          attendance: {
            ...attendance,
            marked: markedAttendance,
            ratePercent: attendanceRate,
          },
          progress: {
            assessmentCount: trainingClass.assessments.length,
            gradedEnrollmentCount,
            averageScore: gradedEnrollmentCount > 0
              ? Math.round((gradeTotal / gradedEnrollmentCount) * 100) / 100
              : null,
          },
          learning: {
            materialCount: trainingClass.learningMaterials.length,
            publishedAssignmentCount: trainingClass.learningAssignments.length,
            assignmentSubmissionCount,
            assignmentParticipantCount,
            assignmentOpportunityCount,
            assignmentCompletionRatePercent: assignmentOpportunityCount > 0
              ? Math.round((assignmentParticipantCount / assignmentOpportunityCount) * 10000) / 100
              : null,
            publishedQuizCount: trainingClass.learningQuizzes.length,
            quizAttemptCount,
            quizParticipantCount,
            quizOpportunityCount,
            quizCompletionRatePercent: quizOpportunityCount > 0
              ? Math.round((quizParticipantCount / quizOpportunityCount) * 10000) / 100
              : null,
          },
          fees: {
            paidCount,
            pendingCount,
            paidByCurrency: [...paidByCurrency.entries()]
              .sort(([currencyA], [currencyB]) => currencyA.localeCompare(currencyB))
              .map(([currency, total]) => ({
                currency,
                count: total.count,
                amount: total.amount.toString(),
              })),
          },
        };
      });
    const attendanceTotals = {
      present: 0,
      late: 0,
      absent: 0,
      excused: 0,
      unmarked: 0,
    };
    const paidTotals = new Map<string, { count: number; amount: bigint }>();
    let gradedEnrollmentCount = 0;
    let weightedGradeTotal = 0;
    let pendingPaymentCount = 0;
    const learningTotals = {
      materialCount: 0,
      publishedAssignmentCount: 0,
      assignmentSubmissionCount: 0,
      assignmentParticipantCount: 0,
      assignmentOpportunityCount: 0,
      publishedQuizCount: 0,
      quizAttemptCount: 0,
      quizParticipantCount: 0,
      quizOpportunityCount: 0,
    };

    for (const trainingClass of reportClasses) {
      for (const status of Object.keys(attendanceTotals) as Array<keyof typeof attendanceTotals>) {
        attendanceTotals[status] += trainingClass.attendance[status];
      }
      gradedEnrollmentCount += trainingClass.progress.gradedEnrollmentCount;
      weightedGradeTotal +=
        (trainingClass.progress.averageScore ?? 0) *
        trainingClass.progress.gradedEnrollmentCount;
      pendingPaymentCount += trainingClass.fees.pendingCount;
      for (const key of Object.keys(learningTotals) as Array<keyof typeof learningTotals>) {
        learningTotals[key] += trainingClass.learning[key];
      }
      for (const payment of trainingClass.fees.paidByCurrency) {
        const total = paidTotals.get(payment.currency);
        const amount = BigInt(payment.amount);
        if (total) {
          total.count += payment.count;
          total.amount += amount;
        } else {
          paidTotals.set(payment.currency, { count: payment.count, amount });
        }
      }
    }

    const markedAttendance =
      attendanceTotals.present + attendanceTotals.late +
      attendanceTotals.absent + attendanceTotals.excused;

    return {
      summary: {
        classCount: reportClasses.length,
        enrollmentCount: reportClasses.reduce((sum, item) => sum + item.enrollmentCount, 0),
        sessionCount: reportClasses.reduce((sum, item) => sum + item.sessionCount, 0),
        attendance: {
          ...attendanceTotals,
          marked: markedAttendance,
          ratePercent: markedAttendance > 0
            ? Math.round(((attendanceTotals.present + attendanceTotals.late) / markedAttendance) * 10000) / 100
            : null,
        },
        progress: {
          gradedEnrollmentCount,
          averageScore: gradedEnrollmentCount > 0
            ? Math.round((weightedGradeTotal / gradedEnrollmentCount) * 100) / 100
            : null,
        },
        learning: {
          ...learningTotals,
          assignmentCompletionRatePercent: learningTotals.assignmentOpportunityCount > 0
            ? Math.round((learningTotals.assignmentParticipantCount / learningTotals.assignmentOpportunityCount) * 10000) / 100
            : null,
          quizCompletionRatePercent: learningTotals.quizOpportunityCount > 0
            ? Math.round((learningTotals.quizParticipantCount / learningTotals.quizOpportunityCount) * 10000) / 100
            : null,
        },
        fees: {
          paidCount: [...paidTotals.values()].reduce((sum, item) => sum + item.count, 0),
          pendingCount: pendingPaymentCount,
          paidByCurrency: [...paidTotals.entries()]
            .sort(([currencyA], [currencyB]) => currencyA.localeCompare(currencyB))
            .map(([currency, total]) => ({
              currency,
              count: total.count,
              amount: total.amount.toString(),
            })),
        },
      },
      classes: reportClasses,
    };
  }

  async getPaymentsReport(from: string, to: string) {
    const startAt = parseVietnamDate(from, 'from');
    const endAt = parseVietnamDate(to, 'to');

    if (startAt > endAt) {
      throw new BadRequestException('Ngày bắt đầu phải trước hoặc bằng ngày kết thúc');
    }

    const endExclusive = new Date(endAt.getTime() + 24 * 60 * 60 * 1000);
    const payments = await this.prisma.payment.findMany({
      where: {
        provider: { in: ['OFFLINE', 'CASH', 'BANK_TRANSFER', 'VNPAY'] },
        status: PaymentStatus.SUCCESS,
        paidAt: { gte: startAt, lt: endExclusive },
      },
      select: {
        amount: true,
        currency: true,
        provider: true,
        enrollment: {
          select: {
            trainingClass: {
              select: {
                id: true,
                code: true,
                name: true,
                course: { select: { code: true, name: true } },
              },
            },
          },
        },
      },
    });

    const byClass = new Map<string, PaymentReportClass>();
    const totals = new Map<string, { paymentCount: number; amount: bigint }>();

    for (const payment of payments) {
      const trainingClass = payment.enrollment.trainingClass;
      const classKey = `${trainingClass.id}:${payment.currency}:${payment.provider}`;
      const amount = BigInt(payment.amount.toString());
      const existingClass = byClass.get(classKey);

      if (existingClass) {
        existingClass.paymentCount += 1;
        existingClass.amount += amount;
      } else {
        byClass.set(classKey, {
          classId: trainingClass.id,
          classCode: trainingClass.code,
          className: trainingClass.name,
          courseCode: trainingClass.course.code,
          courseName: trainingClass.course.name,
          currency: payment.currency,
          provider: payment.provider,
          paymentCount: 1,
          amount,
        });
      }

      const existingTotal = totals.get(payment.currency);
      if (existingTotal) {
        existingTotal.paymentCount += 1;
        existingTotal.amount += amount;
      } else {
        totals.set(payment.currency, { paymentCount: 1, amount });
      }
    }

    return {
      from,
      to,
      totals: [...totals.entries()]
        .sort(([currencyA], [currencyB]) => currencyA.localeCompare(currencyB))
        .map(([currency, total]) => ({
          currency,
          paymentCount: total.paymentCount,
          amount: total.amount.toString(),
        })),
      classes: [...byClass.values()]
        .sort((a, b) =>
          a.courseCode.localeCompare(b.courseCode) ||
          a.classCode.localeCompare(b.classCode) ||
          a.currency.localeCompare(b.currency) ||
          a.provider.localeCompare(b.provider),
        )
        .map(({ amount, ...trainingClass }) => ({
          ...trainingClass,
          amount: amount.toString(),
        })),
    };
  }

  async getAdmissionsReport(from: string, to: string) {
    const startAt = parseVietnamDate(from, 'from');
    const endAt = parseVietnamDate(to, 'to');

    if (startAt > endAt) {
      throw new BadRequestException('Ngày bắt đầu phải trước hoặc bằng ngày kết thúc');
    }

    const endExclusive = new Date(endAt.getTime() + 24 * 60 * 60 * 1000);
    const where = { createdAt: { gte: startAt, lt: endExclusive } };
    const [statusGroups, sourceGroups, activityGroups] = await Promise.all([
      this.prisma.admissionLead.groupBy({
        by: ['status'],
        where,
        _count: { _all: true },
      }),
      this.prisma.admissionLead.groupBy({
        by: ['source'],
        where,
        _count: { _all: true },
        orderBy: { source: 'asc' },
      }),
      this.prisma.admissionLeadActivity.groupBy({
        by: ['type'],
        where: { createdAt: { gte: startAt, lt: endExclusive } },
        _count: { _all: true },
      }),
    ]);

    const countByStatus = new Map(
      statusGroups.map(({ status, _count }) => [status, _count._all]),
    );
    const statuses = Object.values(AdmissionLeadStatus).map((status) => ({
      status,
      count: countByStatus.get(status) ?? 0,
    }));
    const leadCount = statuses.reduce((total, item) => total + item.count, 0);
    const enrolledCount = countByStatus.get(AdmissionLeadStatus.ENROLLED) ?? 0;
    const pipelineActivityTypes = [
      AdmissionActivityType.CONSULTATION,
      AdmissionActivityType.TRIAL_SCHEDULED,
      AdmissionActivityType.TRIAL_COMPLETED,
      AdmissionActivityType.PLACEMENT_ASSESSED,
      AdmissionActivityType.ENROLLMENT_LINKED,
    ];
    const countByActivityType = new Map(
      activityGroups.map(({ type, _count }) => [type, _count._all]),
    );
    const activities = pipelineActivityTypes.map((type) => ({
      type,
      count: countByActivityType.get(type) ?? 0,
    }));
    const sourceCounts = new Map<string, number>();
    for (const { source, _count } of sourceGroups) {
      const label = source?.trim() || 'Chưa phân loại';
      sourceCounts.set(label, (sourceCounts.get(label) ?? 0) + _count._all);
    }

    return {
      from,
      to,
      summary: {
        leadCount,
        enrolledCount,
        enrollmentRatePercent: leadCount > 0
          ? Math.round((enrolledCount / leadCount) * 10000) / 100
          : null,
        pipelineActivityCount: activities.reduce((total, item) => total + item.count, 0),
      },
      statuses,
      sources: [...sourceCounts.entries()]
        .sort(([sourceA], [sourceB]) => sourceA.localeCompare(sourceB))
        .map(([source, count]) => ({ source, count })),
      activities,
    };
  }
}
