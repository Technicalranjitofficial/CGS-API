import {
  Injectable,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma.service';

/** Fields returned for every bookmarked course */
const COURSE_SELECT = {
  id:              true,
  slug:            true,
  title:           true,
  subtitle:        true,
  thumbnail:       true,
  price:           true,
  originalPrice:   true,
  duration:        true,
  level:           true,
  totalLectures:   true,
  studentsEnrolled:true,
  averageRating:   true,
  tag:             true,
  accentColor:     true,
  gradient:        true,
  instructor: {
    select: {
      name:             true,
      avatar:           true,
      instructorTitle:  true,
    },
  },
} as const;

@Injectable()
export class BookmarksService {
  constructor(private readonly prisma: PrismaService) {}

  /** Return all bookmarks for a student, most-recent first */
  async getMine(userId: string) {
    const bookmarks = await this.prisma.bookmark.findMany({
      where:   { userId },
      orderBy: { createdAt: 'desc' },
      include: { course: { select: COURSE_SELECT } },
    });
    return bookmarks.map((b) => ({
      id:        b.id,
      createdAt: b.createdAt,
      course:    b.course,
    }));
  }

  /** Add a bookmark. Idempotent — returns existing if already bookmarked. */
  async add(userId: string, courseId: string) {
    // Verify course exists
    const course = await this.prisma.course.findFirst({
      where: { id: courseId },
    });
    if (!course) throw new NotFoundException('Course not found');

    try {
      const bookmark = await this.prisma.bookmark.create({
        data: { userId, courseId },
        include: { course: { select: COURSE_SELECT } },
      });
      return { bookmarked: true, bookmark };
    } catch (err: any) {
      // P2002 = unique constraint violation — already bookmarked
      if (err?.code === 'P2002') {
        const existing = await this.prisma.bookmark.findUnique({
          where: { userId_courseId: { userId, courseId } },
          include: { course: { select: COURSE_SELECT } },
        });
        return { bookmarked: true, bookmark: existing };
      }
      throw err;
    }
  }

  /** Remove a bookmark */
  async remove(userId: string, courseId: string) {
    const existing = await this.prisma.bookmark.findUnique({
      where: { userId_courseId: { userId, courseId } },
    });
    if (!existing) throw new NotFoundException('Bookmark not found');

    await this.prisma.bookmark.delete({
      where: { userId_courseId: { userId, courseId } },
    });
    return { bookmarked: false, courseId };
  }

  /** Check whether a specific course is bookmarked by the user */
  async check(userId: string, courseId: string) {
    const bookmark = await this.prisma.bookmark.findUnique({
      where: { userId_courseId: { userId, courseId } },
    });
    return { bookmarked: !!bookmark };
  }

  /**
   * Toggle — adds if missing, removes if present.
   * Useful for a single button click without needing to know current state.
   */
  async toggle(userId: string, courseId: string) {
    const existing = await this.prisma.bookmark.findUnique({
      where: { userId_courseId: { userId, courseId } },
    });
    if (existing) {
      return this.remove(userId, courseId);
    }
    return this.add(userId, courseId);
  }
}
