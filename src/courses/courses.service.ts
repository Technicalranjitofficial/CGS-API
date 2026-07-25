import {
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { CreateCourseDto } from './dto/create-course.dto';
import { UpdateCourseDto } from './dto/update-course.dto';

@Injectable()
export class CoursesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll() {
    try {
      return this.prisma.course.findMany({
        where: {},   // deletedAt: null omitted — MongoDB null-filter doesn't match explicitly-null fields
        orderBy: { order: 'asc' },
        include: {
          instructor: { select: { name: true, avatar: true, instructorTitle: true } },
          _count: { select: { enrollments: true, reviews: true } },
        },
      });
    } catch {
      throw new InternalServerErrorException('Failed to fetch courses');
    }
  }

  async findById(id: string) {
    const course = await this.prisma.course.findFirst({
      where: { id },   // deletedAt: null omitted — same MongoDB null-filter limitation
      include: {
        instructor: { select: { id: true, name: true, avatar: true, instructorBio: true } },
        modules: {
          orderBy: { position: 'asc' },
          include: {
            lessons: {
              orderBy: { position: 'asc' },
              include: {
                resources: true,
              },
            },
          },
        },
        _count: { select: { enrollments: true, reviews: true } },
      },
    });
    if (!course) throw new NotFoundException('Course not found');
    return course;
  }

  async findBySlug(slug: string) {
    const course = await this.prisma.course.findFirst({
      where: { slug },   // deletedAt: null omitted — same MongoDB null-filter limitation
      include: {
        instructor: { select: { id: true, name: true, avatar: true, instructorBio: true } },
        reviews: {
          where: { visible: true },
          orderBy: { createdAt: 'desc' },
          take: 10,
          include: { user: { select: { name: true, avatar: true } } },
        },
        _count: { select: { enrollments: true, reviews: true } },
      },
    });
    if (!course) throw new NotFoundException('Course not found');
    return course;
  }

  async create(dto: CreateCourseDto) {
    try {
      const { instructorId, slug: dtoSlug, ...rest } = dto as any;
      const slug = dtoSlug || dto.title
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, '')
        .trim()
        .replace(/\s+/g, '-');

      return this.prisma.course.create({
        data: {
          ...rest,
          slug,
          instructorId,
          tags:          rest.tags          ?? [],
          highlights:    rest.highlights    ?? [],
          whatYouLearn:  rest.whatYouLearn  ?? [],
          prerequisites: rest.prerequisites ?? [],
          images:        rest.images        ?? [],
          featured:      rest.featured      ?? false,
          status:        rest.status        ?? 'DRAFT',
          order:         rest.order         ?? 0,
        },
      });
    } catch (error: any) {
      if (error?.code === 'P2002') {
        throw new InternalServerErrorException('A course with this slug already exists');
      }
      throw new InternalServerErrorException('Failed to create course');
    }
  }

  async update(id: string, dto: UpdateCourseDto) {
    const course = await this.prisma.course.findFirst({ where: { id } });
    if (!course) throw new NotFoundException('Course not found');

    // Extract instructorId separately — it maps to a relation, not a plain field
    const { instructorId, ...rest } = dto as any;
    const data: any = { ...rest };
    if (instructorId) data.instructorId = instructorId;

    try {
      return await this.prisma.course.update({ where: { id }, data });
    } catch {
      throw new InternalServerErrorException('Failed to update course');
    }
  }

  /** Soft delete — enrolled students retain access */
  async remove(id: string) {
    const course = await this.prisma.course.findFirst({ where: { id } });
    if (!course) throw new NotFoundException('Course not found');
    await this.prisma.course.update({ where: { id }, data: { deletedAt: new Date() } });
    return { message: 'Course archived successfully' };
  }

  async reorder(ids: string[]) {
    try {
      await Promise.all(
        ids.map((courseId, index) =>
          this.prisma.course.update({ where: { id: courseId }, data: { order: index } }),
        ),
      );
      return { message: 'Courses reordered' };
    } catch {
      throw new InternalServerErrorException('Failed to reorder courses');
    }
  }
}
