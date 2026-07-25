/**
 * CouponsService
 * CRUD for discount coupons. Accessible by ADMIN, SUPER_ADMIN, and MARKETING.
 */
import {
  Injectable, ConflictException, NotFoundException,
  InternalServerErrorException, BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { CreateCouponDto } from './dto/create-coupon.dto';

@Injectable()
export class CouponsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll() {
    return this.prisma.coupon.findMany({
      orderBy: { createdAt: 'desc' },
      include: { courses: { include: { course: { select: { title: true } } } } },
    });
  }

  async findOne(id: string) {
    const coupon = await this.prisma.coupon.findUnique({
      where: { id },
      include: { courses: true },
    });
    if (!coupon) throw new NotFoundException('Coupon not found');
    return coupon;
  }

  /** Validate a coupon by code — used by checkout to preview discount */
  async validate(code: string, courseId?: string) {
    const coupon = await this.prisma.coupon.findFirst({
      where: {
        code: code.toUpperCase(),
        isActive: true,
        OR: [{ validUntil: null }, { validUntil: { gte: new Date() } }],
      },
      include: { courses: true },
    });
    if (!coupon) throw new BadRequestException('Invalid or expired coupon');
    if (coupon.maxUses && coupon.usedCount >= coupon.maxUses) {
      throw new BadRequestException('Coupon usage limit reached');
    }
    if (courseId && coupon.courses.length > 0) {
      const applies = coupon.courses.some((c: any) => c.courseId === courseId);
      if (!applies) throw new BadRequestException('Coupon not valid for this course');
    }
    return { valid: true, coupon };
  }

  async create(dto: CreateCouponDto) {
    const existing = await this.prisma.coupon.findUnique({
      where: { code: dto.code.toUpperCase() },
    });
    if (existing) throw new ConflictException('A coupon with this code already exists');

    try {
      const { courseIds, ...rest } = dto;
      const coupon = await this.prisma.coupon.create({
        data: {
          ...rest,
          code: dto.code.toUpperCase(),
          courses: courseIds?.length
            ? { create: courseIds.map(id => ({ courseId: id })) }
            : undefined,
        },
      });
      return coupon;
    } catch {
      throw new InternalServerErrorException('Failed to create coupon');
    }
  }

  async update(id: string, dto: Partial<CreateCouponDto>) {
    await this.findOne(id);
    const { courseIds, ...rest } = dto;
    return this.prisma.coupon.update({ where: { id }, data: rest });
  }

  async remove(id: string) {
    await this.findOne(id);
    await this.prisma.coupon.delete({ where: { id } });
    return { message: 'Coupon deleted' };
  }
}
