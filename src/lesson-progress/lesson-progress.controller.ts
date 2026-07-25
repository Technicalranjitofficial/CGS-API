import { Controller, Get, Post, Body, Param, UseGuards, Request } from '@nestjs/common';
import { LessonProgressService } from './lesson-progress.service';
import { UpsertProgressDto } from './dto/upsert-progress.dto';
import { UserGuard } from '../auth/guard/user.guard';

@Controller('lesson-progress')
@UseGuards(UserGuard)
export class LessonProgressController {
  constructor(private readonly lessonProgressService: LessonProgressService) {}

  /** Get all progress for one enrollment (student's own) */
  @Get('enrollment/:enrollmentId')
  getByEnrollment(@Param('enrollmentId') enrollmentId: string, @Request() req: any) {
    return this.lessonProgressService.getByEnrollment(enrollmentId, req.user.sub);
  }

  /** Save/update progress for a single lesson — called by video player */
  @Post()
  upsert(@Request() req: any, @Body() dto: UpsertProgressDto) {
    return this.lessonProgressService.upsert(req.user.sub, dto);
  }
}
