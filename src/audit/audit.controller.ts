import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AuditService } from './audit.service';
import { UserGuard } from '../auth/guard/user.guard';
import { RolesGuard } from '../auth/guard/roles.guard';
import { Roles } from '../auth/decorator/roles.decorator';

@Controller('audit')
@UseGuards(UserGuard, RolesGuard)
@Roles('SUPER_ADMIN') // Audit log is SUPER_ADMIN eyes only
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get()
  findAll(@Query('page') page?: string, @Query('limit') limit?: string) {
    return this.auditService.findAll(
      page  ? parseInt(page)  : 1,
      limit ? parseInt(limit) : 50,
    );
  }
}
