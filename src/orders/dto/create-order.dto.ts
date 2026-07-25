import { IsMongoId, IsString, IsOptional, IsEnum } from 'class-validator';

export enum PaymentGatewayDto {
  RAZORPAY = 'RAZORPAY',
  ESEWA    = 'ESEWA',
}

export class CreateOrderDto {
  @IsMongoId()
  courseId: string;

  /** Which payment gateway the student chose */
  @IsEnum(PaymentGatewayDto)
  gateway: PaymentGatewayDto;

  /** Optional coupon code to apply at order creation */
  @IsString()
  @IsOptional()
  couponCode?: string;
}
