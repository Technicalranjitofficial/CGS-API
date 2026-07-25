import { IsString, IsOptional, IsInt, IsBoolean, IsMongoId, MinLength, Min } from 'class-validator';

export class CreateLessonDto {
  @IsMongoId()
  moduleId: string;

  @IsString()
  @MinLength(2)
  title: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsInt()
  @Min(1)
  position: number;

  @IsString()
  @IsOptional()
  videoId?: string;       // Bunny Stream video GUID

  @IsInt()
  @IsOptional()
  duration?: number;      // seconds

  @IsString()
  @IsOptional()
  thumbnailUrl?: string;

  @IsBoolean()
  @IsOptional()
  isFree?: boolean;
}
