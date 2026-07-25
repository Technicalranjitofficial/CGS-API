/**
 * OrdersService — multi-gateway payment lifecycle
 *
 * Supported gateways:
 *   RAZORPAY — INR, card/UPI/netbanking/wallet. Server-side order creation +
 *              client-side Razorpay Checkout SDK + server-side HMAC verify.
 *
 *   ESEWA    — NPR, eSewa wallet. Client-side HTML form POST to eSewa →
 *              eSewa redirects back with Base64-encoded response →
 *              server verifies HMAC + calls eSewa status API.
 *
 * Flow (both gateways):
 *   1. POST /orders         → createOrder()   → Order(PENDING) + gateway data
 *   2. [client pays]
 *   3. POST /orders/verify  → verifyPayment() → Order(PAID) + Enrollment
 *   4. POST /orders/webhook → handleWebhook() → idempotent backup (Razorpay)
 *   5. GET  /orders/esewa/success → esewaCallback() → redirect to frontend
 */
import {
  Injectable, NotFoundException, BadRequestException,
  ConflictException, InternalServerErrorException,
} from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { CreateOrderDto, PaymentGatewayDto } from './dto/create-order.dto';
import { VerifyPaymentDto } from './dto/verify-payment.dto';
import * as crypto from 'crypto';
// razorpay is a CJS module — must use require-style import
// eslint-disable-next-line @typescript-eslint/no-var-requires
const Razorpay = require('razorpay');

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Generate a UUID suitable for eSewa transaction_uuid (alphanumeric + hyphen) */
function esewaUuid(): string {
  const now = new Date();
  const pad = (n: number, d = 2) => String(n).padStart(d, '0');
  return [
    now.getFullYear().toString().slice(-2),
    pad(now.getMonth() + 1),
    pad(now.getDate()),
    '-',
    pad(now.getHours()),
    pad(now.getMinutes()),
    pad(now.getSeconds()),
    '-',
    Math.floor(Math.random() * 9000 + 1000).toString(),
  ].join('');
}

/** HMAC-SHA256 → Base64, matching eSewa's signature scheme */
function esewaSign(message: string, secret: string): string {
  return crypto
    .createHmac('sha256', secret)
    .update(message)
    .digest('base64');
}

/** Verify eSewa response signature */
function verifyEsewaSignature(
  data: Record<string, string>,
  signedFieldNames: string,
  secret: string,
): boolean {
  const message = signedFieldNames
    .split(',')
    .map((f) => `${f}=${data[f]}`)
    .join(',');
  const expected = esewaSign(message, secret);
  return expected === data['signature'];
}

@Injectable()
export class OrdersService {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private razorpay: any;

  constructor(private readonly prisma: PrismaService) {
    this.razorpay = new Razorpay({
      key_id:     process.env.RAZORPAY_KEY_ID     ?? '',
      key_secret: process.env.RAZORPAY_KEY_SECRET ?? '',
    });
  }

  // ─── Create order ─────────────────────────────────────────────────────────

  async createOrder(userId: string, dto: CreateOrderDto) {
    // 1. Fetch course
    const course = await this.prisma.course.findFirst({
      where: { id: dto.courseId, status: 'PUBLISHED' },
    });
    if (!course) throw new NotFoundException('Course not found or not available');

    // 2. Guard: already enrolled
    const alreadyEnrolled = await this.prisma.enrollment.findUnique({
      where: { userId_courseId: { userId, courseId: dto.courseId } },
    });
    if (alreadyEnrolled) throw new ConflictException('You are already enrolled in this course');

    // 3. Coupon
    let discountAmount = 0;
    let couponId: string | null = null;
    if (dto.couponCode) {
      const coupon = await this.validateCoupon(dto.couponCode, dto.courseId);
      discountAmount = this.calculateDiscount(coupon, course.price);
      couponId = coupon.id;
      await this.prisma.coupon.update({
        where: { id: coupon.id },
        data:  { usedCount: { increment: 1 } },
      });
    }

    const finalAmount = Math.max(0, course.price - discountAmount);
    const gateway = dto.gateway as unknown as any; // Prisma enum cast

    // 4. FREE order (100% discount) — skip gateway entirely
    if (finalAmount === 0) {
      const order = await this.prisma.order.create({
        data: {
          userId, courseId: dto.courseId, gateway: 'FREE' as any,
          originalAmount: course.price, discountAmount, finalAmount: 0,
          currency: 'NPR', couponId, couponCode: dto.couponCode,
          status: 'PAID', paidAt: new Date(),
        },
        include: { course: { select: { title: true, slug: true, thumbnail: true } } },
      });
      await this.activateEnrollment(userId, dto.courseId, order.id);
      return { gateway: 'FREE', order, enrolled: true };
    }

    // 5. Gateway-specific order creation
    if (dto.gateway === PaymentGatewayDto.RAZORPAY) {
      return this.createRazorpayOrder(userId, dto, course, finalAmount, discountAmount, couponId);
    }
    return this.createEsewaOrder(userId, dto, course, finalAmount, discountAmount, couponId);
  }

  // ─── Razorpay: create ─────────────────────────────────────────────────────

  private async createRazorpayOrder(
    userId: string, dto: CreateOrderDto, course: any,
    finalAmount: number, discountAmount: number, couponId: string | null,
  ) {
    // finalAmount is in PAISE (INR × 100)
    let rzpOrder: any;
    try {
      rzpOrder = await this.razorpay.orders.create({
        amount:   finalAmount,
        currency: 'INR',
        receipt:  `cgs_${Date.now()}`,
      });
    } catch (err: any) {
      throw new InternalServerErrorException(
        `Razorpay order creation failed: ${err?.message ?? 'unknown error'}`,
      );
    }

    const order = await this.prisma.order.create({
      data: {
        userId, courseId: dto.courseId, gateway: 'RAZORPAY' as any,
        originalAmount: course.price, discountAmount, finalAmount,
        currency: 'INR', couponId, couponCode: dto.couponCode,
        status: 'PENDING', razorpayOrderId: rzpOrder.id,
      },
      include: { course: { select: { title: true, slug: true, thumbnail: true } } },
    });

    return {
      gateway:          'RAZORPAY',
      order,
      razorpayOrderId:  rzpOrder.id,
      razorpayKeyId:    process.env.RAZORPAY_KEY_ID ?? '',
      amount:           finalAmount,
      currency:         'INR',
    };
  }

  // ─── eSewa: create ────────────────────────────────────────────────────────

  private async createEsewaOrder(
    userId: string, dto: CreateOrderDto, course: any,
    finalAmount: number, discountAmount: number, couponId: string | null,
  ) {
    // eSewa amounts are in NPR (paisa → rupees: divide by 100)
    const amountNPR      = (finalAmount / 100).toFixed(2);
    const transactionUuid = esewaUuid();
    const productCode    = process.env.ESEWA_PRODUCT_CODE ?? 'EPAYTEST';
    const secretKey      = process.env.ESEWA_SECRET_KEY   ?? '8gBm/:&EnhH.1/q';

    // Signature: "total_amount=X,transaction_uuid=Y,product_code=Z"
    const sigMessage = `total_amount=${amountNPR},transaction_uuid=${transactionUuid},product_code=${productCode}`;
    const signature  = esewaSign(sigMessage, secretKey);

    const appUrl     = process.env.APP_URL ?? 'http://localhost:3000';
    const successUrl = `${appUrl}/payment/esewa/success`;
    const failureUrl = `${appUrl}/payment/esewa/failure`;

    const order = await this.prisma.order.create({
      data: {
        userId, courseId: dto.courseId, gateway: 'ESEWA' as any,
        originalAmount: course.price, discountAmount, finalAmount,
        currency: 'NPR', couponId, couponCode: dto.couponCode,
        status: 'PENDING', esewaTransactionUuid: transactionUuid,
      },
      include: { course: { select: { title: true, slug: true, thumbnail: true } } },
    });

    return {
      gateway:          'ESEWA',
      order,
      esewaFormData: {
        amount:                   amountNPR,
        tax_amount:               '0',
        total_amount:             amountNPR,
        transaction_uuid:         transactionUuid,
        product_code:             productCode,
        product_service_charge:   '0',
        product_delivery_charge:  '0',
        success_url:              successUrl,
        failure_url:              failureUrl,
        signed_field_names:       'total_amount,transaction_uuid,product_code',
        signature,
      },
      esewaPayUrl: `${process.env.ESEWA_BASE_URL ?? 'https://rc-epay.esewa.com.np'}/api/epay/main/v2/form`,
    };
  }

  // ─── Verify payment ───────────────────────────────────────────────────────

  async verifyPayment(userId: string, dto: VerifyPaymentDto) {
    const order = await this.prisma.order.findFirst({
      where: { id: dto.orderId, userId, status: 'PENDING' },
    });
    if (!order) throw new NotFoundException('Order not found or already processed');

    if (order.gateway === 'RAZORPAY') {
      return this.verifyRazorpay(order, dto);
    }
    if (order.gateway === 'ESEWA') {
      return this.verifyEsewa(order, dto);
    }
    throw new BadRequestException('Unknown payment gateway');
  }

  // ─── Razorpay: verify ─────────────────────────────────────────────────────

  private async verifyRazorpay(order: any, dto: VerifyPaymentDto) {
    const { razorpayOrderId, razorpayPaymentId, razorpaySignature } = dto;
    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      throw new BadRequestException('Missing Razorpay payment fields');
    }

    const expected = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET ?? '')
      .update(`${razorpayOrderId}|${razorpayPaymentId}`)
      .digest('hex');

    if (expected !== razorpaySignature) {
      await this.prisma.order.update({
        where: { id: order.id },
        data:  { status: 'FAILED', failureReason: 'Signature verification failed' },
      });
      throw new BadRequestException('Payment signature verification failed');
    }

    await this.prisma.order.update({
      where: { id: order.id },
      data: {
        status:            'PAID',
        razorpayOrderId,
        razorpayPaymentId,
        razorpaySignature,
        paidAt:            new Date(),
      },
    });

    const enrollment = await this.activateEnrollment(order.userId, order.courseId, order.id);
    return { message: 'Payment verified. Enrollment activated.', enrollment };
  }

  // ─── eSewa: verify ────────────────────────────────────────────────────────

  private async verifyEsewa(order: any, dto: VerifyPaymentDto) {
    const { transactionUuid, transactionCode, totalAmount, esewaStatus, esewaSignature, signedFieldNames } = dto;

    if (!transactionUuid || !transactionCode || !esewaStatus || !esewaSignature || !signedFieldNames) {
      throw new BadRequestException('Missing eSewa response fields');
    }

    // 1. Verify our transaction_uuid matches what we stored
    if (order.esewaTransactionUuid !== transactionUuid) {
      throw new BadRequestException('Transaction UUID mismatch');
    }

    // 2. Verify HMAC signature from eSewa response
    const secret = process.env.ESEWA_SECRET_KEY ?? '8gBm/:&EnhH.1/q';
    const sigData: Record<string, string> = {
      transaction_code:   transactionCode,
      status:             esewaStatus,
      total_amount:       totalAmount ?? '',
      transaction_uuid:   transactionUuid,
      product_code:       process.env.ESEWA_PRODUCT_CODE ?? 'EPAYTEST',
      signed_field_names: signedFieldNames,
      signature:          esewaSignature,
    };

    const isValid = verifyEsewaSignature(sigData, signedFieldNames, secret);
    if (!isValid) {
      await this.prisma.order.update({
        where: { id: order.id },
        data:  { status: 'FAILED', failureReason: 'eSewa signature verification failed' },
      });
      throw new BadRequestException('eSewa payment signature verification failed');
    }

    // 3. Double-check with eSewa status API
    const verifyUrl = process.env.ESEWA_VERIFY_URL ?? 'https://rc.esewa.com.np';
    const statusRes = await fetch(
      `${verifyUrl}/api/epay/transaction/status/?product_code=${sigData.product_code}&total_amount=${totalAmount}&transaction_uuid=${transactionUuid}`,
    ).then((r) => r.json()).catch(() => null);

    if (!statusRes || statusRes.status !== 'COMPLETE') {
      await this.prisma.order.update({
        where: { id: order.id },
        data:  { status: 'FAILED', failureReason: `eSewa status: ${statusRes?.status ?? 'unreachable'}` },
      });
      throw new BadRequestException(`eSewa transaction not completed: ${statusRes?.status ?? 'verification failed'}`);
    }

    await this.prisma.order.update({
      where: { id: order.id },
      data: {
        status:              'PAID',
        esewaTransactionCode: transactionCode,
        esewaRefId:           statusRes.ref_id ?? null,
        paidAt:               new Date(),
      },
    });

    const enrollment = await this.activateEnrollment(order.userId, order.courseId, order.id);
    return { message: 'eSewa payment verified. Enrollment activated.', enrollment };
  }

  // ─── Razorpay webhook ─────────────────────────────────────────────────────

  async handleRazorpayWebhook(body: any, signature: string) {
    const expectedSig = crypto
      .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET ?? '')
      .update(JSON.stringify(body))
      .digest('hex');

    if (expectedSig !== signature) {
      throw new BadRequestException('Invalid webhook signature');
    }

    if (body.event === 'payment.captured') {
      const { order_id, id: paymentId } = body.payload.payment.entity;
      const order = await this.prisma.order.findFirst({
        where: { razorpayOrderId: order_id },
      });
      if (!order || order.status === 'PAID') return { received: true };

      await this.prisma.order.update({
        where: { id: order.id },
        data:  { status: 'PAID', razorpayPaymentId: paymentId, paidAt: new Date() },
      });

      const existing = await this.prisma.enrollment.findUnique({
        where: { userId_courseId: { userId: order.userId, courseId: order.courseId } },
      });
      if (!existing) {
        await this.activateEnrollment(order.userId, order.courseId, order.id);
      }
    }

    return { received: true };
  }

  // ─── eSewa GET callback (server-side redirect handler) ────────────────────

  /**
   * Called when eSewa redirects to GET /orders/esewa/success?data=<base64>
   * Decodes the response, marks order PAID, redirects to frontend.
   */
  async handleEsewaSuccess(dataB64: string): Promise<string> {
    let decoded: any;
    try {
      decoded = JSON.parse(Buffer.from(dataB64, 'base64').toString('utf-8'));
    } catch {
      return `${process.env.APP_URL}/payment/esewa/failure?error=invalid_response`;
    }

    const {
      transaction_uuid: transactionUuid,
      transaction_code: transactionCode,
      total_amount:     totalAmount,
      status,
      signed_field_names: signedFieldNames,
      signature,
    } = decoded;

    if (status !== 'COMPLETE') {
      return `${process.env.APP_URL}/payment/esewa/failure?error=${status}`;
    }

    // Find the order
    const order = await this.prisma.order.findFirst({
      where: { esewaTransactionUuid: transactionUuid },
    });
    if (!order) {
      return `${process.env.APP_URL}/payment/esewa/failure?error=order_not_found`;
    }
    if (order.status === 'PAID') {
      // Already processed — redirect to success
      return `${process.env.APP_URL}/payment/esewa/success?orderId=${order.id}`;
    }

    // Verify signature
    const secret = process.env.ESEWA_SECRET_KEY ?? '8gBm/:&EnhH.1/q';
    const sigData: Record<string, string> = {
      transaction_code:   transactionCode,
      status,
      total_amount:       totalAmount,
      transaction_uuid:   transactionUuid,
      product_code:       process.env.ESEWA_PRODUCT_CODE ?? 'EPAYTEST',
      signed_field_names: signedFieldNames,
      signature,
    };

    if (!verifyEsewaSignature(sigData, signedFieldNames, secret)) {
      await this.prisma.order.update({
        where: { id: order.id },
        data:  { status: 'FAILED', failureReason: 'Signature mismatch on callback' },
      });
      return `${process.env.APP_URL}/payment/esewa/failure?error=signature_mismatch`;
    }

    // Verify with eSewa status API
    const verifyUrl  = process.env.ESEWA_VERIFY_URL ?? 'https://rc.esewa.com.np';
    const productCode = process.env.ESEWA_PRODUCT_CODE ?? 'EPAYTEST';
    const statusRes  = await fetch(
      `${verifyUrl}/api/epay/transaction/status/?product_code=${productCode}&total_amount=${totalAmount}&transaction_uuid=${transactionUuid}`,
    ).then((r) => r.json()).catch(() => null);

    if (!statusRes || statusRes.status !== 'COMPLETE') {
      return `${process.env.APP_URL}/payment/esewa/failure?error=${statusRes?.status ?? 'verify_failed'}`;
    }

    await this.prisma.order.update({
      where: { id: order.id },
      data: {
        status:               'PAID',
        esewaTransactionCode: transactionCode,
        esewaRefId:           statusRes.ref_id ?? null,
        paidAt:               new Date(),
      },
    });

    await this.activateEnrollment(order.userId, order.courseId, order.id).catch(() => null);

    const slug = await this.prisma.course.findUnique({
      where: { id: order.courseId },
      select: { slug: true },
    });

    return `${process.env.APP_URL}/payment/esewa/success?orderId=${order.id}&courseSlug=${slug?.slug ?? ''}`;
  }

  // ─── Student: get own orders ───────────────────────────────────────────────

  async getMyOrders(userId: string) {
    return this.prisma.order.findMany({
      where:   { userId },
      orderBy: { createdAt: 'desc' },
      include: { course: { select: { title: true, slug: true, thumbnail: true } } },
    });
  }

  // ─── Admin: get all orders ────────────────────────────────────────────────

  async findAll(status?: string) {
    return this.prisma.order.findMany({
      where:   status ? { status: status as any } : {},
      orderBy: { createdAt: 'desc' },
      include: {
        user:   { select: { name: true, email: true } },
        course: { select: { title: true } },
      },
    });
  }

  // ─── Helpers ──────────────────────────────────────────────────────────────

  private async activateEnrollment(userId: string, courseId: string, orderId: string) {
    const existing = await this.prisma.enrollment.findUnique({
      where: { userId_courseId: { userId, courseId } },
    });
    if (existing) return existing;

    const enrollment = await this.prisma.enrollment.create({
      data: { userId, courseId, orderId, status: 'ACTIVE' },
    });
    await this.prisma.course.update({
      where: { id: courseId },
      data:  { studentsEnrolled: { increment: 1 } },
    });
    return enrollment;
  }

  private async validateCoupon(code: string, courseId: string) {
    const coupon = await this.prisma.coupon.findFirst({
      where: {
        code:     code.toUpperCase(),
        isActive: true,
        OR: [{ validUntil: null }, { validUntil: { gte: new Date() } }],
      },
      include: { courses: true },
    });

    if (!coupon) throw new BadRequestException('Invalid or expired coupon code');
    if (coupon.maxUses && coupon.usedCount >= coupon.maxUses) {
      throw new BadRequestException('This coupon has reached its usage limit');
    }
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
    return Math.min(coupon.value, price);
  }
}
