import {
  IsString, IsInt, IsOptional, IsBoolean, IsIn,
  IsDateString, IsArray, IsMongoId, Min, MinLength,
} from 'class-validator';

export class CreateCouponDto {
  @IsString()
  @MinLength(3)
  code: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsIn(['PERCENTAGE', 'FIXED'])
  type: 'PERCENTAGE' | 'FIXED';

  @IsInt()
  @Min(1)
  value: number; // % for PERCENTAGE, paise for FIXED

  @IsInt()
  @IsOptional()
  maxDiscount?: number; // paise cap for PERCENTAGE coupons

  @IsInt()
  @IsOptional()
  maxUses?: number;

  @IsInt()
  @IsOptional()
  perUserLimit?: number;

  @IsDateString()
  @IsOptional()
  validFrom?: string;

  @IsDateString()
  @IsOptional()
  validUntil?: string;

  /** Optional list of course IDs this coupon is restricted to */
  @IsArray()
  @IsMongoId({ each: true })
  @IsOptional()
  courseIds?: string[];
}
