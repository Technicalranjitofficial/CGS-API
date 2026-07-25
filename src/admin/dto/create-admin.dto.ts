import { IsEmail, IsString, IsOptional, IsIn, MinLength } from 'class-validator';

export class CreateAdminDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(8)
  password: string;

  @IsString()
  @MinLength(2)
  name: string;

  /**
   * Role to assign. Defaults to ADMIN.
   * Only SUPER_ADMIN can create another SUPER_ADMIN.
   */
  @IsString()
  @IsOptional()
  @IsIn(['ADMIN', 'SUPER_ADMIN', 'INSTRUCTOR', 'MENTOR', 'MARKETING', 'SUPPORT', 'FINANCE'])
  role?: string;
}
