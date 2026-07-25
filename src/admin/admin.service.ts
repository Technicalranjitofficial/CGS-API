/**
 * AdminService
 * Handles authentication and profile for ADMIN / SUPER_ADMIN users.
 *
 * Migration note (2025-07):
 *   Previously used a separate Admin model. Now all platform users share
 *   the User model. Admin users are identified by role = ADMIN | SUPER_ADMIN.
 *   The old /api/admin/login endpoint is retained for backwards compatibility
 *   but now queries the User collection.
 */
import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  NotFoundException,
  InternalServerErrorException,
  ForbiddenException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma.service';
import { LoginDto } from './dto/login.dto';
import { CreateAdminDto } from './dto/create-admin.dto';

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  // ─── Login ────────────────────────────────────────────────────────────────

  async login(dto: LoginDto) {
    try {
      const user = await this.prisma.user.findFirst({
        where: {
          email: dto.email,
          role: { in: ['ADMIN', 'SUPER_ADMIN'] },
          isActive: true,
          // Skip deletedAt: null — on MongoDB, Prisma's null filter does not match
          // documents where the field was set to null explicitly at creation time.
        },
      });

      if (!user) throw new UnauthorizedException('Invalid credentials');
      if (!user.password) throw new UnauthorizedException('This account uses social login');

      const isValid = await bcrypt.compare(dto.password, user.password);
      if (!isValid) throw new UnauthorizedException('Invalid credentials');

      // Update last login timestamp (fire-and-forget)
      void this.prisma.user.update({
        where: { id: user.id },
        data: { lastLoginAt: new Date() },
      });

      const token = await this.jwtService.signAsync({
        sub:   user.id,
        email: user.email,
        name:  user.name,
        role:  user.role,
      });

      return {
        token,
        user: {
          id:    user.id,
          email: user.email,
          name:  user.name,
          role:  user.role,
          avatar: user.avatar,
        },
      };
    } catch (error) {
      if (error instanceof UnauthorizedException) throw error;
      throw new InternalServerErrorException('Login failed');
    }
  }

  // ─── Create admin user ────────────────────────────────────────────────────

  /**
   * Creates an ADMIN user. Only SUPER_ADMIN can call this.
   * The actorRole is extracted from the JWT in the controller.
   */
  async createAdmin(dto: CreateAdminDto, actorRole: string) {
    if (actorRole !== 'SUPER_ADMIN') {
      throw new ForbiddenException('Only SUPER_ADMIN can create admin accounts');
    }

    try {
      const existing = await this.prisma.user.findUnique({
        where: { email: dto.email },
      });
      if (existing) throw new ConflictException('User with this email already exists');

      const hashedPassword = await bcrypt.hash(dto.password, 12);

      const user = await this.prisma.user.create({
        data: {
          email:         dto.email,
          password:      hashedPassword,
          name:          dto.name,
          role:          (dto.role ?? 'ADMIN') as any,
          emailVerified: true, // Admin accounts are pre-verified
          provider:      'CREDENTIALS',
          isActive:      true,
        },
        select: {
          id:        true,
          email:     true,
          name:      true,
          role:      true,
          createdAt: true,
        },
      });

      return user;
    } catch (error) {
      if (error instanceof ConflictException || error instanceof ForbiddenException) throw error;
      throw new InternalServerErrorException('Failed to create admin user');
    }
  }

  // ─── Get profile ──────────────────────────────────────────────────────────

  async getProfile(userId: string) {
    try {
      const user = await this.prisma.user.findFirst({
        where: {
          id:   userId,
          role: { in: ['ADMIN', 'SUPER_ADMIN'] },
          // Skip deletedAt: null — MongoDB null-filter limitation (see login above)
        },
        select: {
          id:          true,
          email:       true,
          name:        true,
          role:        true,
          avatar:      true,
          lastLoginAt: true,
          createdAt:   true,
        },
      });
      if (!user) throw new NotFoundException('Admin user not found');
      return user;
    } catch (error) {
      if (error instanceof NotFoundException) throw error;
      throw new InternalServerErrorException('Failed to fetch profile');
    }
  }

  // ─── Instructor list ──────────────────────────────────────────────────────

  /** Returns all INSTRUCTOR users — used by the course form instructor picker. */
  async getInstructors(search?: string) {
    try {
      return this.prisma.user.findMany({
        where: {
          role:     'INSTRUCTOR',
          isActive: true,
          // Note: avoid `deletedAt: null` on MongoDB — Prisma's null filter does not
          // match documents where the field was explicitly written as null at creation.
          // Use `isActive: true` as the soft-delete guard instead.
          ...(search
            ? {
                OR: [
                  { name:  { contains: search, mode: 'insensitive' } },
                  { email: { contains: search, mode: 'insensitive' } },
                ],
              }
            : {}),
        },
        orderBy: { name: 'asc' },
        select: {
          id:              true,
          name:            true,
          email:           true,
          avatar:          true,
          instructorTitle: true,
          instructorBio:   true,
          _count: { select: { coursesCreated: true } },
        },
      });
    } catch {
      throw new InternalServerErrorException('Failed to fetch instructors');
    }
  }

  // ─── Student list ─────────────────────────────────────────────────────────

  /**
   * Returns all students (role=STUDENT) with enrollment + review counts.
   * Used by the admin /users page.
   */
  async getStudents(search?: string) {
    try {
      return this.prisma.user.findMany({
        where: {
          role: 'STUDENT',
          // Skip deletedAt: null — MongoDB null-filter limitation
          ...(search
            ? {
                OR: [
                  { name:  { contains: search, mode: 'insensitive' } },
                  { email: { contains: search, mode: 'insensitive' } },
                ],
              }
            : {}),
        },
        orderBy: { createdAt: 'desc' },
        select: {
          id:            true,
          name:          true,
          email:         true,
          avatar:        true,
          role:          true,
          emailVerified: true,
          isActive:      true,
          provider:      true,
          createdAt:     true,
          lastLoginAt:   true,
          _count: {
            select: { enrollments: true, reviews: true },
          },
        },
      });
    } catch {
      throw new InternalServerErrorException('Failed to fetch students');
    }
  }

  // ─── Dashboard stats ──────────────────────────────────────────────────────

  async getDashboardStats() {
    try {
      const [
        totalStudents,
        totalCourses,
        totalEnrollments,
        totalReviews,
        recentEnrollments,
        openTickets,
      ] = await Promise.all([
        // Count only active students (not staff)
        this.prisma.user.count({
          where: { role: 'STUDENT', isActive: true },
        }),
        this.prisma.course.count({
          where: { status: 'PUBLISHED' },
        }),
        this.prisma.enrollment.count(),
        this.prisma.review.count({ where: { visible: true } }),
        // Last 5 enrollments with student + course info
        this.prisma.enrollment.findMany({
          take: 5,
          orderBy: { enrolledAt: 'desc' },
          include: {
            user:   { select: { name: true, email: true } },
            course: { select: { title: true, slug: true } },
            order:  { select: { finalAmount: true, status: true } },
          },
        }),
        // Open support tickets
        this.prisma.supportTicket.count({
          where: { status: { in: ['OPEN', 'IN_PROGRESS'] } },
        }),
      ]);

      return {
        students:           totalStudents,
        courses:            totalCourses,
        enrollments:        totalEnrollments,
        reviews:            totalReviews,
        openTickets,
        recentEnrollments,
      };
    } catch {
      throw new InternalServerErrorException('Failed to fetch dashboard stats');
    }
  }
}
