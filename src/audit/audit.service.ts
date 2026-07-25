/**
 * AuditService
 * Immutable audit trail for all privileged actions.
 * Records are never deleted. Exposed read-only to SUPER_ADMIN only.
 *
 * Usage in other services:
 *   constructor(private readonly auditService: AuditService) {}
 *   await this.auditService.log({ actorId, action: 'USER_BANNED', resource: 'User', resourceId: userId });
 */
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service';

interface LogEntry {
  actorId:    string;
  action:     string;   // e.g. 'COURSE_PUBLISHED' | 'USER_BANNED' | 'REFUND_ISSUED'
  resource:   string;   // Model name: 'Course' | 'User' | 'Order'
  resourceId?: string;
  metadata?:  Record<string, any>;
  ipAddress?: string;
  userAgent?: string;
}

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  /** Write an audit log entry (fire-and-forget safe — errors are swallowed) */
  async log(entry: LogEntry): Promise<void> {
    try {
      await this.prisma.auditLog.create({ data: entry });
    } catch (err) {
      // Non-blocking — audit failures must not break the primary operation
      console.error('[AuditLog] Failed to write log entry:', err);
    }
  }

  /** SUPER_ADMIN: paginated audit log */
  async findAll(page = 1, limit = 50) {
    const skip = (page - 1) * limit;
    const [logs, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        include: {
          actor: { select: { name: true, email: true, role: true } },
        },
      }),
      this.prisma.auditLog.count(),
    ]);
    return { logs, total, page, limit };
  }

  /** Filter by actor or resource type */
  async findByActor(actorId: string, page = 1, limit = 50) {
    const skip = (page - 1) * limit;
    return this.prisma.auditLog.findMany({
      where: { actorId },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    });
  }
}
