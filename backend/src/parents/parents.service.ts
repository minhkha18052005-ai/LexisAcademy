import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ParentsService {
  constructor(private readonly prisma: PrismaService) {}

  findMyChildren(parentId: string) {
    return this.prisma.parentStudent.findMany({
      where: { parentId },
      orderBy: { student: { fullName: 'asc' } },
      select: {
        student: {
          select: {
            id: true,
            fullName: true,
            email: true,
            enrollments: {
              orderBy: { enrolledAt: 'desc' },
              select: {
                id: true,
                status: true,
                enrolledAt: true,
                tuitionAtEnrollment: true,
                tuitionAdjustments: {
                  orderBy: { createdAt: 'desc' },
                  select: {
                    id: true,
                    kind: true,
                    amount: true,
                    reason: true,
                  },
                },
                trainingClass: {
                  select: {
                    id: true,
                    code: true,
                    name: true,
                    startDate: true,
                    endDate: true,
                    status: true,
                    weekday: true,
                    startTime: true,
                    endTime: true,
                    roomName: true,
                    teacher: { select: { fullName: true } },
                    course: { select: { code: true, name: true } },
                  },
                },
                payments: {
                  orderBy: { createdAt: 'desc' },
                  select: {
                    id: true,
                    amount: true,
                    currency: true,
                    provider: true,
                    status: true,
                    paidAt: true,
                    createdAt: true,
                  },
                },
                attendanceRecords: {
                  orderBy: { session: { sessionDate: 'desc' } },
                  select: {
                    id: true,
                    status: true,
                    session: {
                      select: { sessionDate: true, topic: true },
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
}
