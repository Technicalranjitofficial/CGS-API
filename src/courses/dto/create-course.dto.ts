import {
  IsString, IsInt, IsOptional, IsBoolean,
  IsArray, IsIn, IsMongoId, Min, MinLength,
} from 'class-validator';

export class CreateCourseDto {
  @IsString()
  @MinLength(3)
  title: string;

  @IsString()
  @IsOptional()
  slug?: string;

  @IsString()
  @IsOptional()
  subtitle?: string;

  @IsString()
  description: string;

  @IsString()
  @IsOptional()
  longDescription?: string;

  @IsString()
  category: string;

  @IsString()
  level: string;

  @IsArray()
  @IsOptional()
  tags?: string[];

  /** Price in PAISE (e.g. ₹14,999 = 1499900) */
  @IsInt()
  @Min(0)
  price: number;

  @IsInt()
  @IsOptional()
  originalPrice?: number;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsString()
  duration: string;

  @IsMongoId()
  instructorId: string;

  @IsString()
  @IsOptional()
  thumbnail?: string;

  @IsString()
  @IsOptional()
  previewVideoId?: string;

  @IsArray()
  @IsOptional()
  images?: string[];

  @IsArray()
  @IsOptional()
  highlights?: string[];

  @IsArray()
  @IsOptional()
  whatYouLearn?: string[];

  @IsArray()
  @IsOptional()
  prerequisites?: string[];

  @IsBoolean()
  @IsOptional()
  featured?: boolean;

  @IsString()
  @IsOptional()
  @IsIn(['DRAFT', 'PUBLISHED', 'ARCHIVED'])
  status?: string;

  @IsInt()
  @IsOptional()
  order?: number;

  @IsString()
  @IsOptional()
  tag?: string;

  @IsString()
  @IsOptional()
  accentColor?: string;

  @IsString()
  @IsOptional()
  gradient?: string;

  @IsString()
  @IsOptional()
  metaTitle?: string;

  @IsString()
  @IsOptional()
  metaDescription?: string;
}
