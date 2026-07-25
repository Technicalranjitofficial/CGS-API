import { IsString, IsMongoId } from 'class-validator';

/** Payload sent by client after Razorpay Checkout modal succeeds */
export class VerifyPaymentDto {
  @IsMongoId()
  orderId: string;             // Our internal Order._id

  @IsString()
  razorpayOrderId: string;     // rzp_order_xxx

  @IsString()
  razorpayPaymentId: string;   // pay_xxx

  @IsString()
  razorpaySignature: string;   // HMAC-SHA256 signature from Razorpay
}
