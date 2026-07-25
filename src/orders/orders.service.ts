/**
 * OrdersService
 * Manages the full Razorpay payment lifecycle.
 *
 * Flow:
 *   1. createOrder()  — validate coupon, create Order(PENDING) + Razorpay order
 *   2. verifyPayment() — verify HMAC signature, update Order(PAID), create Enrollment
 *   3. handleWebhook() — idempotent backup; catches cases where client callback fails
 *
 * NOTE: Razorpay SDK is not yet installed. Methods are stubbed with clear TODOs.
 * To enable: npm install razorpay @types/razorpay
 * Then uncomment the Razorpay calls and set RAZORPAY_KEY_ID + RAZORPAY_KEY_SECRET in .env
 */
import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  InternalServerErrorException,
} from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { CreateOrderDto } from './dto/create-order.dto';
import { VerifyPaymentDto } from './dto/verify-payment.dto';
import * as crypto from 'crypto';

@Injectable()
export class OrdersService {
  constructor(private readonly prisma: PrismaService) {}

  // ─── Create order ─────────────────────────────────────────────────────────

  async createOrder(userId: string, dto: CreateOrderDto) {
    // 1. Fetch course
    const course = await this.prisma.course.findFirst({
      where: { id: dto.courseId, status: 'PUBLISHED', deletedAt: null },
    });
    if (!course) throw new NotFoundException('Course not found or not available');

    // 2. Check not already enrolled
    const existing = await this.prisma.enrollment.findUnique({
      where: { userId_courseId: { userId, courseId: dto.courseId } },
    });
    if (existing) throw new ConflictException('You are already enrolled in this course');

    // 3. Apply coupon if provided
    let discountAmount = 0;
    let couponId: string | null = null;
    if (dto.couponCode) {
      const coupon = await this.validateCoupon(dto.couponCode, dto.courseId);
      discountAmount = this.calculateDiscount(coupon, course.price);
      couponId = coupon.id;

      // Increment usage count
      await this.prisma.coupon.update({
        where: { id: coupon.id },
        data: { usedCount: { increment: 1 } },
      });
    }

    const finalAmount = Math.max(0, course.price - discountAmount);

    // 4. TODO: Create Razorpay order (uncomment when razorpay is installed)
    // const Razorpay = require('razorpay');
    // const rzp = new Razorpay({
    //   key_id:     process.env.RAZORPAY_KEY_ID,
    //   key_secret: process.env.RAZORPAY_KEY_SECRET,
    // });
    // const rzpOrder = await rzp.orders.create({
    //   amount:   finalAmount,       // in paise
    //   currency: 'INR',
    //   receipt:  `cgso_${Date.now()}`,
    // });

    // 5. Persist Order in PENDING state
    const order = await this.prisma.order.create({
      data: {
        userId,
        courseId:       dto.courseId,
        originalAmount: course.price,
        discountAmount,
        finalAmount,
        currency:       'INR',
        couponId,
        couponCode:     dto.couponCode,
        status:         'PENDING',
        // razorpayOrderId: rzpOrder.id,  // uncomment when Razorpay is active
      },
      include: {
        course: { select: { title: true, slug: true, thumbnail: true } },
      },
    });

    return {
      order,
      // razorpayOrderId: rzpOrder.id,      // uncomment when Razorpay is active
      // razorpayKeyId:   process.env.RAZORPAY_KEY_ID,
      razorpayOrderId: null, // placeholder
      razorpayKeyId:   process.env.RAZORPAY_KEY_ID ?? null,
    };
  }

  // ─── Verify payment ───────────────────────────────────────────────────────

  async verifyPayment(userId: string, dto: VerifyPaymentDto) {
    const order = await this.prisma.order.findFirst({
      where: { id: dto.orderId, userId, status: 'PENDING' },
    });
    if (!order) throw new NotFoundException('Order not found or already processed');

    // Verify Razorpay HMAC signature
    const expectedSignature = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET ?? '')
      .update(`${dto.razorpayOrderId}|${dto.razorpayPaymentId}`)
      .digest('hex');

    if (expectedSignature !== dto.razorpaySignature) {
      await this.prisma.order.update({
        where: { id: dto.orderId },
        data: { status: 'FAILED', failureReason: 'Signature verification failed' },
      });
      throw new BadRequestException('Payment signature verification failed');
    }

    // Update order to PAID
    await this.prisma.order.update({
      where: { id: dto.orderId },
      data: {
        status:             'PAID',
        razorpayOrderId:    dto.razorpayOrderId,
        razorpayPaymentId:  dto.razorpayPaymentId,
        razorpaySignature:  dto.razorpaySignature,
        paidAt:             new Date(),
      },
    });

    // Create enrollment
    const enrollment = await this.prisma.enrollment.create({
      data: {
        userId,
        courseId: order.courseId,
        orderId:  order.id,
        status:   'ACTIVE',
      },
    });

    // Increment course students count
    await this.prisma.course.update({
      where: { id: order.courseId },
      data: { studentsEnrolled: { increment: 1 } },
    });

    return { message: 'Payment verified. Enrollment activated.', enrollment };
  }

  // ─── Razorpay webhook ─────────────────────────────────────────────────────

  /** Idempotent — safe to call multiple times for the same payment */
  async handleWebhook(body: any, signature: string) {
    const expectedSig = crypto
      .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET ?? '')
      .update(JSON.stringify(body))
      .digest('hex');

    if (expectedSig !== signature) {
      throw new BadRequestException('Invalid webhook signature');
    }

    if (body.event === 'payment.captured') {
      const { order_id, id: paymentId } = body.payload.payment.entity;

      // Find our order by razorpayOrderId
      const order = await this.prisma.order.findFirst({
        where: { razorpayOrderId: order_id },
      });
      if (!order || order.status === 'PAID') return { received: true }; // idempotent

      await this.prisma.order.update({
        where: { id: order.id },
        data: { status: 'PAID', razorpayPaymentId: paymentId, paidAt: new Date() },
      });

      // Create enrollment if not already exists
      const existing = await this.prisma.enrollment.findUnique({
        where: { userId_courseId: { userId: order.userId, courseId: order.courseId } },
      });
      if (!existing) {
        await this.prisma.enrollment.create({
          data: { userId: order.userId, courseId: order.courseId, orderId: order.id },
        });
        await this.prisma.course.update({
          where: { id: order.courseId },
          data: { studentsEnrolled: { increment: 1 } },
        });
      }
    }

    return { received: true };
  }

  // ─── Student: get own orders ───────────────────────────────────────────────

  async getMyOrders(userId: string) {
    return this.prisma.order.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: { course: { select: { title: true, slug: true, thumbnail: true } } },
    });
  }

  // ─── Admin: get all orders ────────────────────────────────────────────────

  async findAll(status?: string) {
    return this.prisma.order.findMany({
      where: status ? { status: status as any } : {},
      orderBy: { createdAt: 'desc' },
      include: {
        user:   { select: { name: true, email: true } },
        course: { select: { title: true } },
      },
    });
  }

  // ─── Helpers ──────────────────────────────────────────────────────────────

  private async validateCoupon(code: string, courseId: string) {
    const coupon = await this.prisma.coupon.findFirst({
      where: {
        code:     code.toUpperCase(),
        isActive: true,
        OR: [
          { validUntil: null },
          { validUntil: { gte: new Date() } },
        ],
      },
      include: { courses: true },
    });

    if (!coupon) throw new BadRequestException('Invalid or expired coupon code');
    if (coupon.maxUses && coupon.usedCount >= coupon.maxUses) {
      throw new BadRequestException('This coupon has reached its usage limit');
    }
    // If courses scope is empty, coupon applies to all courses
    if (coupon.courses.length > 0) {
      const applies = coupon.courses.some((c: any) => c.courseId === courseId);
      if (!applies) throw new BadRequestException('This coupon does not apply to this course');
    }

    return coupon;
  }

  private calculateDiscount(coupon: any, price: number): number {
    if (coupon.type === 'PERCENTAGE') {
      const discount = Math.round((price * coupon.value) / 100);
      return coupon.maxDiscount ? Math.min(discount, coupon.maxDiscount) : discount;
    }
    return Math.min(coupon.value, price); // FIXED: never exceed price
  }
}
