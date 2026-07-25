import {
  Controller, Post, Get, Body, Headers, Query,
  Param, Res, UseGuards, Request,
} from '@nestjs/common';
import type { Response } from 'express';
import { OrdersService } from './orders.service';
import { CreateOrderDto } from './dto/create-order.dto';
import { VerifyPaymentDto } from './dto/verify-payment.dto';
import { UserGuard } from '../auth/guard/user.guard';
import { AdminGuard } from '../auth/guard/admin.guard';

@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  // ─── Create order (student picks gateway) ─────────────────────────────────
  @Post()
  @UseGuards(UserGuard)
  createOrder(@Request() req: any, @Body() dto: CreateOrderDto) {
    return this.ordersService.createOrder(req.user.sub, dto);
  }

  // ─── Verify payment after client-side callback ─────────────────────────────
  @Post('verify')
  @UseGuards(UserGuard)
  verifyPayment(@Request() req: any, @Body() dto: VerifyPaymentDto) {
    return this.ordersService.verifyPayment(req.user.sub, dto);
  }

  // ─── Razorpay webhook ─────────────────────────────────────────────────────
  /** No auth — Razorpay calls this directly. Signature verified inside. */
  @Post('webhook/razorpay')
  handleRazorpayWebhook(
    @Body() body: any,
    @Headers('x-razorpay-signature') signature: string,
  ) {
    return this.ordersService.handleRazorpayWebhook(body, signature);
  }

  // ─── eSewa success redirect ────────────────────────────────────────────────
  /**
   * eSewa redirects GET /orders/esewa/success?data=<base64>
   * We decode, verify, activate enrollment, then redirect to the frontend
   * success/failure page where the student sees the result.
   */
  @Get('esewa/success')
  async esewaSuccess(
    @Query('data') dataB64: string,
    @Res() res: Response,
  ) {
    const redirectUrl = await this.ordersService.handleEsewaSuccess(dataB64 ?? '');
    return res.redirect(302, redirectUrl);
  }

  // ─── eSewa failure redirect ────────────────────────────────────────────────
  /** eSewa redirects here when payment fails or user cancels */
  @Get('esewa/failure')
  esewaFailure(@Res() res: Response) {
    const appUrl = process.env.APP_URL ?? 'http://localhost:3000';
    return res.redirect(302, `${appUrl}/payment/esewa/failure?error=cancelled`);
  }

  // ─── Student: own order history ───────────────────────────────────────────
  @Get('mine')
  @UseGuards(UserGuard)
  getMyOrders(@Request() req: any) {
    return this.ordersService.getMyOrders(req.user.sub);
  }

  // ─── Admin: all orders ────────────────────────────────────────────────────
  @Get()
  @UseGuards(AdminGuard)
  findAll(@Query('status') status?: string) {
    return this.ordersService.findAll(status);
  }
}
