import { IsMongoId, IsString, IsOptional } from 'class-validator';

export class CreateOrderDto {
  @IsMongoId()
  courseId: string;

  /** Optional coupon code to apply at order creation */
  @IsString()
  @IsOptional()
  couponCode?: string;
}
