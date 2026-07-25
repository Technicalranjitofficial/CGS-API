/**
 * LessonProgressService
 * Tracks per-lesson watched seconds and completion status.
 *
 * Called by the video player on a debounced interval (~10s).
 * On completion, recalculates the overall Enrollment progressPercent.
 *
 * Progress formula:
 *   progressPercent = (completedLessons / totalLessons) * 100
 *   When progressPercent reaches 100, Enrollment.status → COMPLETED
 *   and Certificate generation is triggered.
 */
import {
  Injectable,
  ForbiddenException,
  NotFoundException,
  InternalServerErrorException,
} from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { UpsertProgressDto } from './dto/upsert-progress.dto';

@Injectable()
export class LessonProgressService {
  constructor(private readonly prisma: PrismaService) {}

  /** Get all lesson progress records for one enrollment */
  async getByEnrollment(enrollmentId: string, userId: string) {
    // Verify ownership
    const enrollment = await this.prisma.enrollment.findFirst({
      where: { id: enrollmentId, userId },
    });
    if (!enrollment) throw new ForbiddenException('Enrollment not found or not yours');

    return this.prisma.lessonProgress.findMany({
      where: { enrollmentId },
      orderBy: { updatedAt: 'desc' },
    });
  }

  /** Upsert progress for a single lesson (idempotent) */
  async upsert(userId: string, dto: UpsertProgressDto) {
    // Verify the enrollment belongs to this user
    const enrollment = await this.prisma.enrollment.findFirst({
      where: { id: dto.enrollmentId, userId, status: 'ACTIVE' },
      include: { course: { include: { modules: { include: { lessons: { select: { id: true } } } } } } },
    });
    if (!enrollment) throw new ForbiddenException('Active enrollment not found');

    const isCompleted = dto.completed ?? false;

    const progress = await this.prisma.lessonProgress.upsert({
      where: { userId_lessonId: { userId, lessonId: dto.lessonId } },
      create: {
        userId,
        lessonId:       dto.lessonId,
        enrollmentId:   dto.enrollmentId,
        watchedSeconds: dto.watchedSeconds,
        completed:      isCompleted,
        completedAt:    isCompleted ? new Date() : null,
      },
      update: {
        watchedSeconds: dto.watchedSeconds,
        // Only update completed → true, never back to false
        ...(isCompleted && { completed: true, completedAt: new Date() }),
      },
    });

    // Recalculate enrollment overall progress
    if (isCompleted) {
      await this.recalculateEnrollmentProgress(dto.enrollmentId, enrollment);
    }

    // Update last lesson on enrollment for "continue learning"
    await this.prisma.enrollment.update({
      where: { id: dto.enrollmentId },
      data: { lastLessonId: dto.lessonId },
    });

    return progress;
  }

  // ─── Private ──────────────────────────────────────────────────────────────

  private async recalculateEnrollmentProgress(
    enrollmentId: string,
    enrollment: any,
  ) {
    try {
      // Total lessons across all modules
      const allLessonIds: string[] = enrollment.course.modules.flatMap(
        (m: any) => m.lessons.map((l: any) => l.id),
      );
      const totalLessons = allLessonIds.length;
      if (totalLessons === 0) return;

      // Count completed lessons for this enrollment
      const completedCount = await this.prisma.lessonProgress.count({
        where: { enrollmentId, completed: true },
      });

      const progressPercent = Math.round((completedCount / totalLessons) * 100);

      const updateData: any = { progressPercent };

      if (progressPercent >= 100) {
        updateData.status = 'COMPLETED';
        updateData.completedAt = new Date();
        // Certificate generation will be handled by CertificatesService
        // triggered by an event or a post-update hook (Phase 4)
      }

      await this.prisma.enrollment.update({
        where: { id: enrollmentId },
        data: updateData,
      });
    } catch {
      // Non-critical — log but don't fail the progress save
      console.error('[LessonProgress] Failed to recalculate enrollment progress');
    }
  }
}
