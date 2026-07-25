/**
 * UsersService
 * Handles student registration, login, profile, and review creation.
 *
 * Email verification flow:
 *   1. register() creates user with emailVerified=false + verificationToken
 *   2. Frontend sends email with link: /verify-email?token=<uuid>
 *   3. verifyEmail() sets emailVerified=true, clears token
 *   4. login() rejects unverified users with a clear error message
 *
 * For OAuth (Google) users: emailVerified is set to true on creation,
 * password is null, provider = GOOGLE.
 */
import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  NotFoundException,
  InternalServerErrorException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma.service';
import { RegisterUserDto } from './dto/register-user.dto';
import { LoginUserDto } from './dto/login-user.dto';
import { CreateReviewDto } from './dto/create-review.dto';
import { GoogleAuthDto } from './dto/google-auth.dto';

/** Fields returned on every auth response — never expose password hash */
const USER_SELECT = {
  id:            true,
  email:         true,
  name:          true,
  avatar:        true,
  role:          true,
  emailVerified: true,
  provider:      true,
  phone:         true,
  createdAt:     true,
} as const;

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  // ─── Google OAuth — find or create ───────────────────────────────────────
  /**
   * Called by NextAuth's signIn callback when a user authenticates with Google.
   * Idempotent: returns the existing user if the email already exists.
   * On first sign-in: creates a new STUDENT user, emailVerified=true, no password.
   * Also handles the case where a user previously registered with email/password
   * and now tries to sign in with Google using the same email — returns their
   * existing account and links the provider.
   */
  async googleAuth(dto: GoogleAuthDto) {
    try {
      // Atomic upsert — eliminates the race condition where two concurrent
      // NextAuth callbacks both see "user not found" and both try to create.
      // findFirst + create would throw P2002 on the second concurrent request.
      const user = await this.prisma.user.upsert({
        where: { email: dto.email },
        update: {
          // Existing user: update lastLoginAt and fill in missing avatar
          lastLoginAt: new Date(),
          ...(dto.avatar ? { avatar: dto.avatar } : {}),
        },
        create: {
          // New user: full create with Google provider
          email:         dto.email,
          name:          dto.name,
          avatar:        dto.avatar ?? undefined,
          provider:      'GOOGLE',
          emailVerified: true,   // Google guarantees email ownership
          role:          'STUDENT',
          isActive:      true,
          lastLoginAt:   new Date(),
        },
        select: {
          ...USER_SELECT,
          isActive: true,
        },
      });

      if (!user.isActive) {
        throw new ForbiddenException('Your account has been suspended. Contact support.');
      }

      const token = await this.jwtService.signAsync({
        sub:   user.id,
        email: user.email,
        name:  user.name,
        role:  user.role,
      });

      return {
        token,
        user: {
          id:            user.id,
          email:         user.email,
          name:          user.name,
          avatar:        user.avatar,
          role:          user.role,
          emailVerified: user.emailVerified,
          provider:      user.provider,
        },
      };
    } catch (error) {
      if (error instanceof ForbiddenException) throw error;
      console.error('[googleAuth]', error);
      throw new InternalServerErrorException('Google sign-in failed');
    }
  }

  // ─── Register ─────────────────────────────────────────────────────────────

  async register(dto: RegisterUserDto) {
    const existing = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });
    if (existing) {
      throw new ConflictException('An account with this email already exists');
    }

    const hashedPassword = await bcrypt.hash(dto.password, 12);
    const verificationToken = crypto.randomUUID();

    try {
      const user = await this.prisma.user.create({
        data: {
          email:             dto.email,
          password:          hashedPassword,
          name:              dto.name,
          phone:             dto.phone,
          role:              'STUDENT',
          provider:          'CREDENTIALS',
          emailVerified:     false,
          verificationToken,
        },
        select: USER_SELECT,
      });

      // NOTE: Email dispatch is handled by the frontend (Next.js)
      // which calls its own /api/auth/register endpoint, not this one.
      // This endpoint just creates the user + returns the token for API clients.

      const token = await this.jwtService.signAsync({
        sub:   user.id,
        email: user.email,
        name:  user.name,
        role:  user.role,
      });

      return { token, user, verificationToken };
    } catch (error: any) {
      if (error.code === 'P2002') {
        throw new ConflictException('An account with this email already exists');
      }
      throw new InternalServerErrorException('Registration failed');
    }
  }

  // ─── Email verification ───────────────────────────────────────────────────

  async verifyEmail(token: string) {
    if (!token) throw new BadRequestException('Verification token is required');

    const user = await this.prisma.user.findFirst({
      where: { verificationToken: token },
    });
    if (!user) throw new BadRequestException('Invalid or expired verification token');

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        emailVerified:     true,
        verificationToken: null,
      },
    });

    return { message: 'Email verified successfully' };
  }

  // ─── Login ────────────────────────────────────────────────────────────────

  async login(dto: LoginUserDto) {
    const user = await this.prisma.user.findFirst({
      where: { email: dto.email }, // deletedAt: null omitted — MongoDB null-filter limitation
    });

    if (!user) throw new UnauthorizedException('Invalid email or password');
    if (!user.password) {
      throw new UnauthorizedException(
        'This account uses Google Sign-In. Please sign in with Google.',
      );
    }

    const isValid = await bcrypt.compare(dto.password, user.password);
    if (!isValid) throw new UnauthorizedException('Invalid email or password');

    if (!user.emailVerified) {
      throw new UnauthorizedException(
        'Please verify your email before signing in. Check your inbox for a verification link.',
      );
    }

    if (!user.isActive) {
      throw new ForbiddenException('Your account has been suspended. Contact support.');
    }

    // Update last login (fire-and-forget — don't block the response)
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
        id:            user.id,
        email:         user.email,
        name:          user.name,
        avatar:        user.avatar,
        role:          user.role,
        emailVerified: user.emailVerified,
      },
    };
  }

  // ─── Get profile ──────────────────────────────────────────────────────────

  async getProfile(userId: string) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId }, // deletedAt: null omitted — MongoDB null-filter limitation
      select: {
        ...USER_SELECT,
        _count: {
          select: { enrollments: true, reviews: true },
        },
      },
    });
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  // ─── Create review ────────────────────────────────────────────────────────

  async createReview(userId: string, dto: CreateReviewDto) {
    // Must be enrolled to review
    const enrollment = await this.prisma.enrollment.findUnique({
      where: { userId_courseId: { userId, courseId: dto.courseId } },
    });
    if (!enrollment) {
      throw new ForbiddenException('You must be enrolled in this course to leave a review');
    }

    // One review per course
    const existing = await this.prisma.review.findUnique({
      where: { userId_courseId: { userId, courseId: dto.courseId } },
    });
    if (existing) {
      throw new ConflictException('You have already reviewed this course');
    }

    try {
      const review = await this.prisma.review.create({
        data: {
          userId,
          courseId: dto.courseId,
          rating:   dto.rating,
          title:    dto.title,
          comment:  dto.comment,
          verified: true, // auto-verified since enrollment was confirmed
        },
      });

      // Recalculate course average rating
      const stats = await this.prisma.review.aggregate({
        where: { courseId: dto.courseId, visible: true },
        _avg:   { rating: true },
        _count: true,
      });

      await this.prisma.course.update({
        where: { id: dto.courseId },
        data: {
          averageRating: Math.round((stats._avg.rating ?? 0) * 10) / 10,
          totalReviews:  stats._count,
        },
      });

      return review;
    } catch {
      throw new InternalServerErrorException('Failed to submit review');
    }
  }
}
