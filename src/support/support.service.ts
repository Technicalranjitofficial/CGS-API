/**
 * SupportService
 * Manages student support tickets and agent replies.
 * SUPPORT and ADMIN roles can view all tickets and reply.
 * STUDENTs can only see their own tickets.
 */
import {
  Injectable, NotFoundException, ForbiddenException,
  InternalServerErrorException,
} from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { CreateTicketDto } from './dto/create-ticket.dto';
import { ReplyTicketDto } from './dto/reply-ticket.dto';

const AGENT_ROLES = new Set(['SUPPORT', 'ADMIN', 'SUPER_ADMIN']);

@Injectable()
export class SupportService {
  constructor(private readonly prisma: PrismaService) {}

  // ─── Student: create ticket ───────────────────────────────────────────────

  async createTicket(userId: string, dto: CreateTicketDto) {
    try {
      return await this.prisma.supportTicket.create({
        data: { userId, ...dto, priority: (dto.priority ?? 'MEDIUM') as any },
      });
    } catch {
      throw new InternalServerErrorException('Failed to create ticket');
    }
  }

  // ─── Student: get own tickets ─────────────────────────────────────────────

  async getMyTickets(userId: string) {
    return this.prisma.supportTicket.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: {
        replies: { where: { isInternal: false }, orderBy: { createdAt: 'asc' } },
      },
    });
  }

  // ─── Agent: get all tickets ───────────────────────────────────────────────

  async findAll(status?: string) {
    return this.prisma.supportTicket.findMany({
      where: status ? { status: status as any } : {},
      orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }],
      include: {
        user:  { select: { name: true, email: true } },
        agent: { select: { name: true } },
      },
    });
  }

  // ─── Get single ticket ────────────────────────────────────────────────────

  async findOne(id: string, userId: string, userRole: string) {
    const ticket = await this.prisma.supportTicket.findUnique({
      where: { id },
      include: {
        user:   { select: { name: true, email: true } },
        agent:  { select: { name: true } },
        replies: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!ticket) throw new NotFoundException('Ticket not found');

    // Students can only see their own tickets
    if (!AGENT_ROLES.has(userRole) && ticket.userId !== userId) {
      throw new ForbiddenException('Access denied');
    }

    // Filter out internal notes for students
    if (!AGENT_ROLES.has(userRole)) {
      ticket.replies = ticket.replies.filter((r: any) => !r.isInternal);
    }

    return ticket;
  }

  // ─── Reply to ticket ──────────────────────────────────────────────────────

  async reply(id: string, senderId: string, senderRole: string, dto: ReplyTicketDto) {
    const ticket = await this.prisma.supportTicket.findUnique({ where: { id } });
    if (!ticket) throw new NotFoundException('Ticket not found');

    // Students can reply to their own tickets only (not internal)
    if (!AGENT_ROLES.has(senderRole)) {
      if (ticket.userId !== senderId) throw new ForbiddenException('Access denied');
      if (dto.isInternal) throw new ForbiddenException('Students cannot add internal notes');
    }

    const reply = await this.prisma.ticketReply.create({
      data: { ticketId: id, senderId, message: dto.message, isInternal: dto.isInternal ?? false },
    });

    // Update ticket status to IN_PROGRESS when agent replies
    if (AGENT_ROLES.has(senderRole) && ticket.status === 'OPEN') {
      await this.prisma.supportTicket.update({
        where: { id },
        data: { status: 'IN_PROGRESS', agentId: senderId },
      });
    }

    return reply;
  }

  // ─── Update ticket status ─────────────────────────────────────────────────

  async updateStatus(id: string, status: string, agentId: string) {
    const ticket = await this.prisma.supportTicket.findUnique({ where: { id } });
    if (!ticket) throw new NotFoundException('Ticket not found');

    return this.prisma.supportTicket.update({
      where: { id },
      data: {
        status: status as any,
        agentId,
        resolvedAt: status === 'RESOLVED' ? new Date() : undefined,
      },
    });
  }
}
