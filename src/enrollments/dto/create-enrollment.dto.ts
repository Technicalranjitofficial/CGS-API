import { IsString, IsOptional, IsNumber } from 'class-validator';

export class CreateEnrollmentDto {
  @IsString()
  courseId: string;

  @IsString()
  @IsOptional()
  paymentId?: string;

  @IsString()
  @IsOptional()
  paymentMethod?: string;

  @IsNumber()
  @IsOptional()
  amountPaid?: number;
}
