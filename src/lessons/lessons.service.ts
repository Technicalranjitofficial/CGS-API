/**
 * LessonsService
 * Manages lessons within modules.
 *
 * Video access rules:
 *   - isFree=true  → anyone can get the videoId (public preview)
 *   - isFree=false → only enrolled students receive the videoId
 *
 * Bunny Stream token generation (Phase 4) will be handled separately
 * in a BunnyService — this service just stores/returns the raw videoId.
 */
import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  InternalServerErrorException,
} from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { CreateLessonDto } from './dto/create-lesson.dto';
import { UpdateLessonDto } from './dto/update-lesson.dto';

@Injectable()
export class LessonsService {
  constructor(private readonly prisma: PrismaService) {}

  async findByModule(moduleId: string) {
    return this.prisma.lesson.findMany({
      where: { moduleId },
      orderBy: { position: 'asc' },
      include: { resources: true },
    });
  }

  async findOne(id: string) {
    const lesson = await this.prisma.lesson.findUnique({
      where: { id },
      include: { resources: true },
    });
    if (!lesson) throw new NotFoundException('Lesson not found');
    return lesson;
  }

  async create(dto: CreateLessonDto, actorId: string, actorRole: string) {
    await this.assertModuleAccess(dto.moduleId, actorId, actorRole);
    try {
      const lesson = await this.prisma.lesson.create({ data: dto });
      // Sync totalLectures / totalHours on parent course
      await this.syncCourseCounts(dto.moduleId);
      return lesson;
    } catch {
      throw new InternalServerErrorException('Failed to create lesson');
    }
  }

  async update(id: string, dto: UpdateLessonDto, actorId: string, actorRole: string) {
    const lesson = await this.findOne(id);
    await this.assertModuleAccess(lesson.moduleId, actorId, actorRole);
    const updated = await this.prisma.lesson.update({ where: { id }, data: dto });
    await this.syncCourseCounts(lesson.moduleId);
    return updated;
  }

  async remove(id: string, actorId: string, actorRole: string) {
    const lesson = await this.findOne(id);
    await this.assertModuleAccess(lesson.moduleId, actorId, actorRole);
    await this.prisma.lesson.delete({ where: { id } });
    await this.syncCourseCounts(lesson.moduleId);
    return { message: 'Lesson deleted' };
  }

  // ─── Helpers ──────────────────────────────────────────────────────────────

  private async assertModuleAccess(moduleId: string, actorId: string, actorRole: string) {
    if (actorRole === 'ADMIN' || actorRole === 'SUPER_ADMIN') return;
    const mod = await this.prisma.module.findUnique({
      where: { id: moduleId },
      include: { course: { select: { instructorId: true } } },
    });
    if (!mod) throw new NotFoundException('Module not found');
    if (mod.course.instructorId !== actorId) {
      throw new ForbiddenException('You can only manage your own courses');
    }
  }

  /** Recalculates totalLectures and totalHours on the Course after a change. */
  private async syncCourseCounts(moduleId: string) {
    const mod = await this.prisma.module.findUnique({ where: { id: moduleId } });
    if (!mod) return;

    const lessons = await this.prisma.lesson.findMany({
      where: { module: { courseId: mod.courseId } },
      select: { duration: true },
    });

    const totalLectures = lessons.length;
    const totalHours = lessons.reduce((sum, l) => sum + (l.duration ?? 0), 0) / 3600;

    await this.prisma.course.update({
      where: { id: mod.courseId },
      data: { totalLectures, totalHours },
    });
  }
}
