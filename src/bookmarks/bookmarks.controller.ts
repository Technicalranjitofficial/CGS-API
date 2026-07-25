import {
  Controller, Get, Post, Delete, Param, Body, UseGuards, Request,
} from '@nestjs/common';
import { BookmarksService } from './bookmarks.service';
import { UserGuard } from '../auth/guard/user.guard';

@Controller('bookmarks')
@UseGuards(UserGuard)
export class BookmarksController {
  constructor(private readonly bookmarksService: BookmarksService) {}

  /** GET /bookmarks/mine — all bookmarks for the current student */
  @Get('mine')
  getMine(@Request() req: any) {
    return this.bookmarksService.getMine(req.user.sub);
  }

  /** GET /bookmarks/check/:courseId — is this course bookmarked? */
  @Get('check/:courseId')
  check(@Param('courseId') courseId: string, @Request() req: any) {
    return this.bookmarksService.check(req.user.sub, courseId);
  }

  /** POST /bookmarks — add bookmark { courseId } */
  @Post()
  add(@Request() req: any, @Body('courseId') courseId: string) {
    return this.bookmarksService.add(req.user.sub, courseId);
  }

  /** POST /bookmarks/toggle — toggle bookmark { courseId } */
  @Post('toggle')
  toggle(@Request() req: any, @Body('courseId') courseId: string) {
    return this.bookmarksService.toggle(req.user.sub, courseId);
  }

  /** DELETE /bookmarks/:courseId — remove bookmark */
  @Delete(':courseId')
  remove(@Param('courseId') courseId: string, @Request() req: any) {
    return this.bookmarksService.remove(req.user.sub, courseId);
  }
}
