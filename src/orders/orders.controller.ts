import { Controller, Post, Get, Body, Headers, Param, Query, UseGuards, Request } from '@nestjs/common';
import { OrdersService } from './orders.service';
import { CreateOrderDto } from './dto/create-order.dto';
import { VerifyPaymentDto } from './dto/verify-payment.dto';
import { UserGuard } from '../auth/guard/user.guard';
import { AdminGuard } from '../auth/guard/admin.guard';

@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  /** Create a Razorpay order — student initiates checkout */
  @Post()
  @UseGuards(UserGuard)
  createOrder(@Request() req: any, @Body() dto: CreateOrderDto) {
    return this.ordersService.createOrder(req.user.sub, dto);
  }

  /** Verify payment after Razorpay callback */
  @Post('verify')
  @UseGuards(UserGuard)
  verifyPayment(@Request() req: any, @Body() dto: VerifyPaymentDto) {
    return this.ordersService.verifyPayment(req.user.sub, dto);
  }

  /** Razorpay webhook — no auth, signature verified inside */
  @Post('webhook')
  handleWebhook(
    @Body() body: any,
    @Headers('x-razorpay-signature') signature: string,
  ) {
    return this.ordersService.handleWebhook(body, signature);
  }

  /** Student: get own order history */
  @Get('mine')
  @UseGuards(UserGuard)
  getMyOrders(@Request() req: any) {
    return this.ordersService.getMyOrders(req.user.sub);
  }

  /** Admin: get all orders */
  @Get()
  @UseGuards(AdminGuard)
  findAll(@Query('status') status?: string) {
    return this.ordersService.findAll(status);
  }
}
