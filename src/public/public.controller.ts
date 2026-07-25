import { Controller, Get, Post, Body, Param, Query } from '@nestjs/common';
import { PublicService } from './public.service';
import { CreateInquiryDto } from './dto/create-inquiry.dto';

@Controller('public')
export class PublicController {
  constructor(private readonly publicService: PublicService) {}

  /** Get all visible courses (list view) */
  @Get('courses')
  getCourses(
    @Query('category') category?: string,
    @Query('level') level?: string,
    @Query('featured') featured?: string,
  ) {
    return this.publicService.getVisibleCourses({ category, level, featured });
  }

  /** Get a single course by slug — full detail for the detail page */
  @Get('courses/:slug')
  getCourseBySlug(@Param('slug') slug: string) {
    return this.publicService.getCourseBySlug(slug);
  }

  /** Get course reviews */
  @Get('courses/:slug/reviews')
  getCourseReviews(
    @Param('slug') slug: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.publicService.getCourseReviews(
      slug,
      parseInt(page || '1'),
      parseInt(limit || '10'),
    );
  }

  /** Submit a contact/inquiry form */
  @Post('inquiries')
  submitInquiry(@Body() dto: CreateInquiryDto) {
    return this.publicService.submitInquiry(dto);
  }
}
