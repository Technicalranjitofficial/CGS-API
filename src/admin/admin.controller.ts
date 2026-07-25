import {
  Controller,
  Post,
  Get,
  Body,
  Query,
  UseGuards,
  Request,
} from '@nestjs/common';
import { AdminService } from './admin.service';
import { LoginDto } from './dto/login.dto';
import { CreateAdminDto } from './dto/create-admin.dto';
import { AdminGuard } from '../auth/guard/admin.guard';

@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  /** Admin login — returns JWT with role in payload */
  @Post('login')
  login(@Body() dto: LoginDto) {
    return this.adminService.login(dto);
  }

  /** Create a new staff user — SUPER_ADMIN only */
  @Post('users')
  @UseGuards(AdminGuard)
  createAdmin(@Request() req: any, @Body() dto: CreateAdminDto) {
    return this.adminService.createAdmin(dto, req.user.role);
  }

  /** List all students — admin user management page */
  @Get('users')
  @UseGuards(AdminGuard)
  getStudents(@Query('search') search?: string) {
    return this.adminService.getStudents(search);
  }

  /** List all instructors — for the course form instructor picker */
  @Get('instructors')
  @UseGuards(AdminGuard)
  getInstructors(@Query('search') search?: string) {
    return this.adminService.getInstructors(search);
  }

  /** Get current admin's profile */
  @Get('profile')
  @UseGuards(AdminGuard)
  getProfile(@Request() req: any) {
    return this.adminService.getProfile(req.user.sub);
  }

  /** Platform-wide stats for the admin overview page */
  @Get('stats')
  @UseGuards(AdminGuard)
  getStats() {
    return this.adminService.getDashboardStats();
  }
}
