import {
  Controller,
  Get,
  Post,
  Put,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
} from '@nestjs/common';
import { EnrollmentsService } from './enrollments.service';
import { CreateEnrollmentDto } from './dto/create-enrollment.dto';
import { UpdateProgressDto } from './dto/update-progress.dto';
import { UserGuard } from '../auth/guard/user.guard';
import { AdminGuard } from '../auth/guard/admin.guard';

@Controller('enrollments')
export class EnrollmentsController {
  constructor(private readonly enrollmentsService: EnrollmentsService) {}

  /** Get current user's enrollments */
  @Get('mine')
  @UseGuards(UserGuard)
  getMyEnrollments(@Request() req: any) {
    return this.enrollmentsService.getUserEnrollments(req.user.sub);
  }

  /** Enroll in a course */
  @Post()
  @UseGuards(UserGuard)
  enroll(@Request() req: any, @Body() dto: CreateEnrollmentDto) {
    return this.enrollmentsService.enroll(req.user.sub, dto);
  }

  /** Update progress on an enrollment */
  @Put(':id/progress')
  @UseGuards(UserGuard)
  updateProgress(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateProgressDto,
  ) {
    return this.enrollmentsService.updateProgress(req.user.sub, id, dto);
  }

  /** Check if enrolled in a course */
  @Get('check/:courseId')
  @UseGuards(UserGuard)
  checkEnrollment(@Request() req: any, @Param('courseId') courseId: string) {
    return this.enrollmentsService.checkEnrollment(req.user.sub, courseId);
  }

  /** Admin: Get all enrollments */
  @Get('admin/all')
  @UseGuards(AdminGuard)
  findAll(@Query('status') status?: string) {
    return this.enrollmentsService.findAll(status);
  }
}
