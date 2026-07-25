import { IsMongoId, IsInt, IsBoolean, IsOptional, Min, Max } from 'class-validator';

export class UpsertProgressDto {
  @IsMongoId()
  lessonId: string;

  @IsMongoId()
  enrollmentId: string;

  @IsInt()
  @Min(0)
  watchedSeconds: number;

  /** Client marks complete when player reaches 90%+ of video duration */
  @IsBoolean()
  @IsOptional()
  completed?: boolean;
}
