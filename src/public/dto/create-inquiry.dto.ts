import { IsEmail, IsString, IsOptional } from 'class-validator';

export class CreateInquiryDto {
  @IsString()
  name: string;

  @IsEmail()
  email: string;

  @IsString()
  @IsOptional()
  phone?: string;

  @IsString()
  @IsOptional()
  courseId?: string;

  @IsString()
  message: string;
}
