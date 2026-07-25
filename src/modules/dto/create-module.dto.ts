import { IsString, IsOptional, IsInt, IsMongoId, MinLength, Min } from 'class-validator';

export class CreateModuleDto {
  @IsMongoId()
  courseId: string;

  @IsString()
  @MinLength(2)
  title: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsInt()
  @Min(1)
  position: number;
}
