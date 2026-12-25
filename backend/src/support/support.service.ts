import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import {
  NotificationSource,
  NotificationType,
  SupportTicketStatus,
  UserRole,
} from '../generated/prisma/enums';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { resolveSupportDepartment } from './support-routing';
import { CreateSupportMessageDto } from './dto/create-support-message.dto';
import { CreateSupportTicketDto } from './dto/create-support-ticket.dto';
import { ListSupportTicketsDto } from './dto/list-support-tickets.dto';
import { UpdateSupportStatusDto } from './dto/update-support-status.dto';

export type SupportActor = { userId: string; role: UserRole };

const supportRoles: UserRole[] = [UserRole.ADMIN, UserRole.TRAINING_STAFF, UserRole.TEACHER, UserRole.STUDENT, UserRole.PARENT];
const staffRoles: UserRole[] = [UserRole.ADMIN, UserRole.TRAINING_STAFF];
const ticketSelect = {
  id: true,
  subject: true,
  category: true,
  status: true,
  requesterId: true,
  assigneeId: true,
  resolvedAt: true,
  createdAt: true,
  updatedAt: true,
  requester: { select: { id: true, fullName: true, role: true } },
  assignee: { select: { id: true, fullName: true, role: true } },
} as const;
const messageSelect = {
  id: true,
  body: true,
  isInternal: true,
  isSystemEvent: true,
  createdAt: true,
  sender: { select: { id: true, fullName: true, role: true } },
} as const;

@Injectable()
export class SupportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  async list(query: ListSupportTicketsDto, actor: SupportActor) {
    this.assertPortalRole(actor);
    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 20));
    const search = query.search?.trim();
    const where: Prisma.SupportTicketWhereInput = {
      ...(!this.isStaff(actor) && { requesterId: actor.userId }),
      ...(query.status && { status: query.status }),
      ...(search && { OR: [
        { subject: { contains: search, mode: 'insensitive' } },
        ...(this.isStaff(actor) ? [{ requester: { fullName: { contains: search, mode: 'insensitive' as const } } }] : []),
      ] }),
    };
    const [items, total] = await Promise.all([
      this.prisma.supportTicket.findMany({
        where,
        orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          ...ticketSelect,
          _count: {
            select: {
              messages: this.isStaff(actor) ? true : { where: { isInternal: false } },
            },
          },
        },
      }),
      this.prisma.supportTicket.count({ where }),
    ]);
    return { items, total, page, pageSize, totalPages: Math.ceil(total / pageSize) };
  }

  async get(ticketId: string, actor: SupportActor) {
    this.assertPortalRole(actor);
    const ticket = await this.prisma.supportTicket.findFirst({
      where: { id: ticketId, ...(!this.isStaff(actor) && { requesterId: actor.userId }) },
      select: {
        ...ticketSelect,
        messages: {
          where: this.isStaff(actor) ? {} : { isInternal: false },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          select: messageSelect,
        },
      },
    });
    if (!ticket) throw new NotFoundException('Không tìm thấy yêu cầu hỗ trợ');
    return ticket;
  }

  async create(dto: CreateSupportTicketDto, actor: SupportActor) {
    this.assertPortalRole(actor);
    const subject = dto.subject.trim();
    const body = dto.body.trim();
    if (!subject || !body) throw new BadRequestException('Tiêu đề và nội dung yêu cầu không được để trống');
    const ticket = await this.prisma.$transaction(async (tx) => {
      const created = await tx.supportTicket.create({
        data: { subject, category: dto.category, requesterId: actor.userId },
        select: ticketSelect,
      });
      await tx.supportTicketMessage.create({
        data: { ticketId: created.id, senderId: actor.userId, body },
      });
      return created;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    const routing = resolveSupportDepartment(dto.category, subject, body);
    const hrefByRole = routing.notifyRoles.reduce<Partial<Record<UserRole, string>>>(
      (acc, role) => ({ ...acc, [role]: '#support-center' }),
      {},
    );
    await this.notifications.notifyRoles(routing.notifyRoles, {
      type: NotificationType.SUPPORT_TICKET_CREATED,
      sourceType: NotificationSource.SUPPORT_TICKET,
      sourceId: ticket.id,
      dedupeKey: `support-created-${ticket.id}`,
      title: `[${routing.label}] Yêu cầu hỗ trợ mới`,
      message: subject,
      hrefByRole,
    });
    return ticket;
  }

  async addMessage(ticketId: string, dto: CreateSupportMessageDto, actor: SupportActor) {
    this.assertPortalRole(actor);
    const internal = dto.isInternal === true;
    if (internal && !this.isStaff(actor)) throw new ForbiddenException('Chỉ nhân viên hỗ trợ mới được ghi chú nội bộ');
    const body = dto.body.trim();
    if (!body) throw new BadRequestException('Nội dung trao đổi không được để trống');
    const current = await this.findAccessibleTicket(ticketId, actor);
    if (current.status === SupportTicketStatus.CLOSED) throw new ConflictException('Yêu cầu đã đóng, không thể thêm trao đổi');

    const nextStatus = internal ? current.status : this.nextStatusForReply(current.status, actor);
    const result = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.supportTicket.update({
        where: { id: ticketId },
        data: {
          status: nextStatus,
          resolvedAt: nextStatus === SupportTicketStatus.RESOLVED ? current.resolvedAt : null,
        },
        select: ticketSelect,
      });
      const message = await tx.supportTicketMessage.create({
        data: { ticketId, senderId: actor.userId, body, isInternal: internal },
        select: messageSelect,
      });
      if (nextStatus !== current.status) {
        await tx.supportTicketMessage.create({
          data: {
            ticketId,
            senderId: actor.userId,
            body: `Trạng thái cập nhật: ${this.statusLabel(nextStatus)}.`,
            isSystemEvent: true,
          },
        });
      }
      return { ticket: updated, message };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    if (internal) return result;
    if (this.isStaff(actor)) {
      await this.notifyRequester(current.requesterId, ticketId, result.message.id, 'Trung tâm đã phản hồi yêu cầu hỗ trợ.');
    } else {
      await this.notifications.notifyRoles(staffRoles, {
        type: NotificationType.SUPPORT_TICKET_UPDATED,
        sourceType: NotificationSource.SUPPORT_TICKET,
        sourceId: ticketId,
        dedupeKey: `support-message-${result.message.id}`,
        title: 'Yêu cầu hỗ trợ có phản hồi mới',
        message: current.subject,
        hrefByRole: { [UserRole.ADMIN]: '#support-center', [UserRole.TRAINING_STAFF]: '#support-center' },
      });
    }
    return result;
  }

  async updateStatus(ticketId: string, dto: UpdateSupportStatusDto, actor: SupportActor) {
    this.assertStaff(actor);
    const current = await this.findAccessibleTicket(ticketId, actor);
    if (current.status === dto.status) throw new ConflictException('Yêu cầu đã ở trạng thái này');
    const ticket = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.supportTicket.update({
        where: { id: ticketId },
        data: {
          status: dto.status,
          resolvedAt: dto.status === SupportTicketStatus.RESOLVED ? new Date() : null,
        },
        select: ticketSelect,
      });
      await tx.supportTicketMessage.create({
        data: {
          ticketId,
          senderId: actor.userId,
          body: `Trạng thái cập nhật: ${this.statusLabel(dto.status)}.`,
          isSystemEvent: true,
        },
      });
      return updated;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    await this.notifyRequester(current.requesterId, ticketId, `${ticket.updatedAt.getTime()}`, `Trạng thái yêu cầu hỗ trợ: ${this.statusLabel(dto.status)}.`);
    return ticket;
  }

  private async findAccessibleTicket(ticketId: string, actor: SupportActor) {
    const ticket = await this.prisma.supportTicket.findFirst({
      where: { id: ticketId, ...(!this.isStaff(actor) && { requesterId: actor.userId }) },
      select: { id: true, subject: true, status: true, requesterId: true, resolvedAt: true },
    });
    if (!ticket) throw new NotFoundException('Không tìm thấy yêu cầu hỗ trợ');
    return ticket;
  }

  private async notifyRequester(requesterId: string, ticketId: string, eventId: string, message: string) {
    await this.notifications.notifyUsers([requesterId], {
      type: NotificationType.SUPPORT_TICKET_UPDATED,
      sourceType: NotificationSource.SUPPORT_TICKET,
      sourceId: ticketId,
      dedupeKey: `support-update-${eventId}`,
      title: 'Cập nhật yêu cầu hỗ trợ',
      message,
      hrefByRole: {
        [UserRole.ADMIN]: '#support-center',
        [UserRole.TRAINING_STAFF]: '#support-center',
        [UserRole.PARENT]: '#support-center',
        [UserRole.STUDENT]: '#support-center',
        [UserRole.TEACHER]: '#support-center',
      },
    });
  }

  private nextStatusForReply(current: SupportTicketStatus, actor: SupportActor) {
    if (this.isStaff(actor) && (current === SupportTicketStatus.OPEN || current === SupportTicketStatus.WAITING_ON_USER)) {
      return SupportTicketStatus.IN_PROGRESS;
    }
    if (!this.isStaff(actor) && current === SupportTicketStatus.RESOLVED) return SupportTicketStatus.OPEN;
    return current;
  }

  private assertPortalRole(actor: SupportActor) {
    if (!actor.userId || !supportRoles.includes(actor.role)) throw new ForbiddenException('Vai trò không được phép sử dụng trung tâm hỗ trợ');
  }

  private assertStaff(actor: SupportActor) {
    this.assertPortalRole(actor);
    if (!staffRoles.includes(actor.role)) throw new ForbiddenException('Chỉ nhân viên đào tạo hoặc quản trị viên mới được xử lý yêu cầu');
  }

  private isStaff(actor: SupportActor) { return staffRoles.includes(actor.role); }

  private statusLabel(status: SupportTicketStatus) {
    const labels: Record<SupportTicketStatus, string> = {
      OPEN: 'Mới tiếp nhận',
      IN_PROGRESS: 'Đang xử lý',
      WAITING_ON_USER: 'Chờ người gửi phản hồi',
      RESOLVED: 'Đã giải quyết',
      CLOSED: 'Đã đóng',
    };
    return labels[status];
  }
}
