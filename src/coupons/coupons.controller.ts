import { Controller, Get, Post, Put, Delete, Body, Param, Query, UseGuards } from '@nestjs/common';
import { CouponsService } from './coupons.service';
import { CreateCouponDto } from './dto/create-coupon.dto';
import { UserGuard } from '../auth/guard/user.guard';
import { RolesGuard } from '../auth/guard/roles.guard';
import { Roles } from '../auth/decorator/roles.decorator';

@Controller('coupons')
@UseGuards(UserGuard, RolesGuard)
export class CouponsController {
  constructor(private readonly couponsService: CouponsService) {}

  @Get()
  @Roles('ADMIN', 'SUPER_ADMIN', 'MARKETING')
  findAll() { return this.couponsService.findAll(); }

  /** Validate a coupon — students call this on the checkout page */
  @Get('validate')
  validate(@Query('code') code: string, @Query('courseId') courseId?: string) {
    return this.couponsService.validate(code, courseId);
  }

  @Get(':id')
  @Roles('ADMIN', 'SUPER_ADMIN', 'MARKETING')
  findOne(@Param('id') id: string) { return this.couponsService.findOne(id); }

  @Post()
  @Roles('ADMIN', 'SUPER_ADMIN', 'MARKETING')
  create(@Body() dto: CreateCouponDto) { return this.couponsService.create(dto); }

  @Put(':id')
  @Roles('ADMIN', 'SUPER_ADMIN', 'MARKETING')
  update(@Param('id') id: string, @Body() dto: Partial<CreateCouponDto>) {
    return this.couponsService.update(id, dto);
  }

  @Delete(':id')
  @Roles('ADMIN', 'SUPER_ADMIN')
  remove(@Param('id') id: string) { return this.couponsService.remove(id); }
}
