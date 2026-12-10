import { Injectable } from '@nestjs/common';
import { UserRole } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';

export interface CreateAuditLogInput {
  actorId: string;
  actorRole: UserRole;
  httpMethod: string;
  route: string;
  statusCode: number;
}

@Injectable()
export class AuditLogsService {
  constructor(private readonly prisma: PrismaService) {}

  async record(input: CreateAuditLogInput): Promise<void> {
    await this.prisma.auditLog.create({
      data: input,
      select: { id: true },
    });
  }

  listRecent(limit = 100) {
    return this.prisma.auditLog.findMany({
      take: limit,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: {
        id: true,
        actorRole: true,
        httpMethod: true,
        route: true,
        statusCode: true,
        createdAt: true,
        actor: {
          select: {
            fullName: true,
            email: true,
          },
        },
      },
    });
  }
}
