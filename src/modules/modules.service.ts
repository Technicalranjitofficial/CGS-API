/**
 * ModulesService
 * CRUD for course modules. Only ADMIN / INSTRUCTOR (course owner) can write.
 * Public reads are served through PublicService to keep this endpoint authenticated.
 */
import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  InternalServerErrorException,
} from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { CreateModuleDto } from './dto/create-module.dto';
import { UpdateModuleDto } from './dto/update-module.dto';

@Injectable()
export class ModulesService {
  constructor(private readonly prisma: PrismaService) {}

  async findByCourse(courseId: string) {
    return this.prisma.module.findMany({
      where: { courseId },
      orderBy: { position: 'asc' },
      include: {
        lessons: {
          orderBy: { position: 'asc' },
          select: {
            id: true, title: true, position: true,
            duration: true, isFree: true, videoId: true,
          },
        },
      },
    });
  }

  async create(dto: CreateModuleDto, actorId: string, actorRole: string) {
    await this.assertCourseAccess(dto.courseId, actorId, actorRole);
    try {
      return await this.prisma.module.create({ data: dto });
    } catch {
      throw new InternalServerErrorException('Failed to create module');
    }
  }

  async update(id: string, dto: UpdateModuleDto, actorId: string, actorRole: string) {
    const mod = await this.findOneOrFail(id);
    await this.assertCourseAccess(mod.courseId, actorId, actorRole);
    return this.prisma.module.update({ where: { id }, data: dto });
  }

  async remove(id: string, actorId: string, actorRole: string) {
    const mod = await this.findOneOrFail(id);
    await this.assertCourseAccess(mod.courseId, actorId, actorRole);
    await this.prisma.module.delete({ where: { id } });
    return { message: 'Module deleted' };
  }

  /** Reorder modules within a course by providing sorted id array */
  async reorder(courseId: string, ids: string[], actorId: string, actorRole: string) {
    await this.assertCourseAccess(courseId, actorId, actorRole);
    await Promise.all(
      ids.map((moduleId, index) =>
        this.prisma.module.update({
          where: { id: moduleId },
          data: { position: index + 1 },
        }),
      ),
    );
    return { message: 'Modules reordered' };
  }

  // ─── Helpers ──────────────────────────────────────────────────────────────

  private async findOneOrFail(id: string) {
    const mod = await this.prisma.module.findUnique({ where: { id } });
    if (!mod) throw new NotFoundException('Module not found');
    return mod;
  }

  /** ADMIN can edit any course. INSTRUCTOR can only edit their own courses. */
  private async assertCourseAccess(courseId: string, actorId: string, actorRole: string) {
    if (actorRole === 'ADMIN' || actorRole === 'SUPER_ADMIN') return;
    const course = await this.prisma.course.findUnique({
      where: { id: courseId },
      select: { instructorId: true },
    });
    if (!course) throw new NotFoundException('Course not found');
    if (course.instructorId !== actorId) {
      throw new ForbiddenException('You can only manage your own courses');
    }
  }
}
