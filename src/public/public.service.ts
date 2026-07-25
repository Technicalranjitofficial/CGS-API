import {
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { CreateInquiryDto } from './dto/create-inquiry.dto';

// Fields returned to the public course listing (card view)
const PUBLIC_COURSE_LIST_SELECT = {
  id: true,
  slug: true,
  title: true,
  subtitle: true,
  description: true,
  category: true,
  level: true,
  tags: true,
  price: true,
  originalPrice: true,
  currency: true,
  duration: true,
  totalModules: true,
  totalLectures: true,
  totalProjects: true,
  thumbnail: true,
  instructor: true,
  instructorAvatar: true,
  studentsEnrolled: true,
  averageRating: true,
  totalReviews: true,
  highlights: true,
  featured: true,
  order: true,
  tag: true,
  accentColor: true,
  gradient: true,
};

// All fields returned for a single course detail page
const PUBLIC_COURSE_DETAIL_SELECT = {
  id: true,
  slug: true,
  title: true,
  subtitle: true,
  description: true,
  longDescription: true,
  category: true,
  level: true,
  tags: true,
  price: true,
  originalPrice: true,
  currency: true,
  duration: true,
  totalModules: true,
  totalLectures: true,
  totalProjects: true,
  thumbnail: true,
  previewVideoUrl: true,
  images: true,
  instructor: true,
  instructorAvatar: true,
  instructorBio: true,
  studentsEnrolled: true,
  averageRating: true,
  totalReviews: true,
  highlights: true,
  whatYouLearn: true,
  prerequisites: true,
  curriculum: true,
  featured: true,
  tag: true,
  accentColor: true,
  gradient: true,
  createdAt: true,
};

@Injectable()
export class PublicService {
  constructor(private readonly prisma: PrismaService) {}

  async getVisibleCourses(filters: {
    category?: string;
    level?: string;
    featured?: string;
  }) {
    try {
      const where: any = { status: 'PUBLISHED' }; // deletedAt: null omitted — MongoDB null-filter limitation
      if (filters.category) where.category = filters.category;
      if (filters.level) where.level = filters.level;
      if (filters.featured === 'true') where.featured = true;

      return this.prisma.course.findMany({
        where,
        orderBy: { order: 'asc' },
        include: {
          instructor: { select: { name: true, avatar: true, instructorTitle: true } },
        },
      });
    } catch {
      throw new InternalServerErrorException('Failed to fetch courses');
    }
  }

  async getCourseBySlug(slug: string) {
    try {
      const course = await this.prisma.course.findFirst({
        where: {
          status: 'PUBLISHED',
          slug,  // match by slug only — id field is @db.ObjectId and rejects non-hex strings
        },
        include: {
          instructor: { select: { id: true, name: true, avatar: true, instructorBio: true, instructorTitle: true } },
          modules: {
            orderBy: { position: 'asc' },
            include: {
              lessons: {
                orderBy: { position: 'asc' },
                select: { id: true, title: true, position: true, duration: true, isFree: true, videoId: true },
              },
            },
          },
        },
      });
      if (!course) throw new NotFoundException('Course not found');
      return course;
    } catch (error) {
      if (error instanceof NotFoundException) throw error;
      console.error('[getCourseBySlug] error:', error);
      throw new InternalServerErrorException('Failed to fetch course');
    }
  }

  async getCourseReviews(slug: string, page: number, limit: number) {
    try {
      const course = await this.prisma.course.findFirst({
        where: { status: 'PUBLISHED', slug }, // id fallback removed — @db.ObjectId rejects non-hex slugs
        select: { id: true },
      });

      if (!course) throw new NotFoundException('Course not found');

      const skip = (page - 1) * limit;

      const [reviews, total] = await Promise.all([
        this.prisma.review.findMany({
          where: { courseId: course.id, visible: true },
          orderBy: { createdAt: 'desc' },
          skip,
          take: limit,
          include: {
            user: {
              select: { name: true, avatar: true },
            },
          },
        }),
        this.prisma.review.count({
          where: { courseId: course.id, visible: true },
        }),
      ]);

      return {
        reviews,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      };
    } catch (error) {
      if (error instanceof NotFoundException) throw error;
      throw new InternalServerErrorException('Failed to fetch reviews');
    }
  }

  async submitInquiry(dto: CreateInquiryDto) {
    try {
      await this.prisma.contactInquiry.create({ data: dto });
      return {
        message:
          'Your inquiry has been received. We will get back to you shortly.',
      };
    } catch {
      throw new InternalServerErrorException(
        'Failed to submit inquiry. Please try again.',
      );
    }
  }
}
