import { Controller, Get, Post, Put, Delete, Body, Param, UseGuards, Request } from '@nestjs/common';
import { LessonsService } from './lessons.service';
import { CreateLessonDto } from './dto/create-lesson.dto';
import { UpdateLessonDto } from './dto/update-lesson.dto';
import { UserGuard } from '../auth/guard/user.guard';
import { RolesGuard } from '../auth/guard/roles.guard';
import { Roles } from '../auth/decorator/roles.decorator';

@Controller('lessons')
@UseGuards(UserGuard, RolesGuard)
export class LessonsController {
  constructor(private readonly lessonsService: LessonsService) {}

  @Get('module/:moduleId')
  findByModule(@Param('moduleId') moduleId: string) {
    return this.lessonsService.findByModule(moduleId);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.lessonsService.findOne(id);
  }

  @Post()
  @Roles('ADMIN', 'SUPER_ADMIN', 'INSTRUCTOR')
  create(@Request() req: any, @Body() dto: CreateLessonDto) {
    return this.lessonsService.create(dto, req.user.sub, req.user.role);
  }

  @Put(':id')
  @Roles('ADMIN', 'SUPER_ADMIN', 'INSTRUCTOR')
  update(@Param('id') id: string, @Request() req: any, @Body() dto: UpdateLessonDto) {
    return this.lessonsService.update(id, dto, req.user.sub, req.user.role);
  }

  @Delete(':id')
  @Roles('ADMIN', 'SUPER_ADMIN', 'INSTRUCTOR')
  remove(@Param('id') id: string, @Request() req: any) {
    return this.lessonsService.remove(id, req.user.sub, req.user.role);
  }
}
