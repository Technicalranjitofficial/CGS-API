import {
  Injectable,
  InternalServerErrorException,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { CreateEnrollmentDto } from './dto/create-enrollment.dto';
import { UpdateProgressDto } from './dto/update-progress.dto';

@Injectable()
export class EnrollmentsService {
  constructor(private readonly prisma: PrismaService) {}

  async getUserEnrollments(userId: string) {
    try {
      return this.prisma.enrollment.findMany({
        where: { userId },
        orderBy: { enrolledAt: 'desc' },
        include: {
          course: {
            select: {
              id: true,
              slug: true,
              title: true,
              subtitle: true,
              thumbnail: true,
              duration: true,
              instructor: true,
              totalModules: true,
              totalLectures: true,
            },
          },
        },
      });
    } catch {
      throw new InternalServerErrorException('Failed to fetch enrollments');
    }
  }

  async enroll(userId: string, dto: CreateEnrollmentDto) {
    try {
      // Check if course exists
      const course = await this.prisma.course.findUnique({
        where: { id: dto.courseId },
      });
      if (!course) throw new NotFoundException('Course not found');

      // Check if already enrolled
      const existing = await this.prisma.enrollment.findUnique({
        where: { userId_courseId: { userId, courseId: dto.courseId } },
      });
      if (existing)
        throw new ConflictException('Already enrolled in this course');

      // Create enrollment
      const enrollment = await this.prisma.enrollment.create({
        data: {
          userId,
          courseId: dto.courseId,
          // orderId linked after payment verification — direct enroll is admin/test use
        },
        include: {
          course: { select: { title: true, slug: true } },
        },
      });

      // Increment students count on course
      await this.prisma.course.update({
        where: { id: dto.courseId },
        data: { studentsEnrolled: { increment: 1 } },
      });

      return enrollment;
    } catch (error) {
      if (
        error instanceof NotFoundException ||
        error instanceof ConflictException
      )
        throw error;
      throw new InternalServerErrorException('Failed to enroll');
    }
  }

  async updateProgress(userId: string, enrollmentId: string, dto: UpdateProgressDto) {
    try {
      const enrollment = await this.prisma.enrollment.findFirst({
        where: { id: enrollmentId, userId },
      });
      if (!enrollment)
        throw new NotFoundException('Enrollment not found');

      const data: any = { progress: dto.progress };
      if (dto.progress >= 100) {
        data.status = 'COMPLETED';
        data.completedAt = new Date();
      }

      return this.prisma.enrollment.update({
        where: { id: enrollmentId },
        data,
      });
    } catch (error) {
      if (error instanceof NotFoundException) throw error;
      throw new InternalServerErrorException('Failed to update progress');
    }
  }

  async checkEnrollment(userId: string, courseId: string) {
    try {
      const enrollment = await this.prisma.enrollment.findUnique({
        where: { userId_courseId: { userId, courseId } },
      });
      return { enrolled: !!enrollment, enrollment };
    } catch {
      throw new InternalServerErrorException('Failed to check enrollment');
    }
  }

  // Admin: get all enrollments
  async findAll(status?: string) {
    try {
      const where = status ? { status: status as any } : {};
      return this.prisma.enrollment.findMany({
        where,
        orderBy: { enrolledAt: 'desc' },
        include: {
          user: { select: { name: true, email: true } },
          course: { select: { title: true, slug: true } },
        },
      });
    } catch {
      throw new InternalServerErrorException('Failed to fetch enrollments');
    }
  }
}
