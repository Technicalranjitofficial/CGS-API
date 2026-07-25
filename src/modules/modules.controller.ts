import { Controller, Get, Post, Put, Delete, Body, Param, UseGuards, Request } from '@nestjs/common';
import { ModulesService } from './modules.service';
import { CreateModuleDto } from './dto/create-module.dto';
import { UpdateModuleDto } from './dto/update-module.dto';
import { UserGuard } from '../auth/guard/user.guard';
import { RolesGuard } from '../auth/guard/roles.guard';
import { Roles } from '../auth/decorator/roles.decorator';

@Controller('modules')
@UseGuards(UserGuard, RolesGuard)
export class ModulesController {
  constructor(private readonly modulesService: ModulesService) {}

  @Get('course/:courseId')
  findByCourse(@Param('courseId') courseId: string) {
    return this.modulesService.findByCourse(courseId);
  }

  @Post()
  @Roles('ADMIN', 'SUPER_ADMIN', 'INSTRUCTOR')
  create(@Request() req: any, @Body() dto: CreateModuleDto) {
    return this.modulesService.create(dto, req.user.sub, req.user.role);
  }

  @Put(':id')
  @Roles('ADMIN', 'SUPER_ADMIN', 'INSTRUCTOR')
  update(@Param('id') id: string, @Request() req: any, @Body() dto: UpdateModuleDto) {
    return this.modulesService.update(id, dto, req.user.sub, req.user.role);
  }

  @Delete(':id')
  @Roles('ADMIN', 'SUPER_ADMIN', 'INSTRUCTOR')
  remove(@Param('id') id: string, @Request() req: any) {
    return this.modulesService.remove(id, req.user.sub, req.user.role);
  }

  @Post('course/:courseId/reorder')
  @Roles('ADMIN', 'SUPER_ADMIN', 'INSTRUCTOR')
  reorder(@Param('courseId') courseId: string, @Request() req: any, @Body() body: { ids: string[] }) {
    return this.modulesService.reorder(courseId, body.ids, req.user.sub, req.user.role);
  }
}
