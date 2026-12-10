import { ConflictException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';

type EnrollmentTuition = {
  tuitionAtEnrollment: Prisma.Decimal | null;
  tuitionAdjustments: { amount: Prisma.Decimal }[];
};

export function applicableTuition(enrollment: EnrollmentTuition): Prisma.Decimal | null {
  if (enrollment.tuitionAtEnrollment == null) return null;
  return enrollment.tuitionAdjustments.reduce(
    (total, adjustment) => total.plus(adjustment.amount.toString()),
    new Prisma.Decimal(enrollment.tuitionAtEnrollment.toString()),
  );
}

export function requireTuitionAmount(enrollment: EnrollmentTuition): Prisma.Decimal {
  const tuition = applicableTuition(enrollment);
  if (tuition === null) throw new ConflictException('Cần xác minh học phí của ghi danh trước khi lập phiếu.');
  if (!tuition.isInteger() || tuition.isNegative()) throw new ConflictException('Học phí cần được đối chiếu bằng đồng Việt Nam.');
  if (tuition.isZero()) throw new ConflictException('Ghi danh này không còn học phí phải thu.');
  return tuition;
}
