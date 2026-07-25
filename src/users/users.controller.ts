import {
  Controller,
  Post,
  Get,
  Body,
  Query,
  UseGuards,
  Request,
} from '@nestjs/common';
import { UsersService } from './users.service';
import { RegisterUserDto } from './dto/register-user.dto';
import { LoginUserDto } from './dto/login-user.dto';
import { CreateReviewDto } from './dto/create-review.dto';
import { GoogleAuthDto } from './dto/google-auth.dto';
import { UserGuard } from '../auth/guard/user.guard';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  /** Register a new student account */
  @Post('register')
  register(@Body() dto: RegisterUserDto) {
    return this.usersService.register(dto);
  }

  /**
   * Google OAuth sign-in / register (find-or-create)
   * Called by NextAuth's signIn callback — no password, no email verification needed.
   */
  @Post('google-auth')
  googleAuth(@Body() dto: GoogleAuthDto) {
    return this.usersService.googleAuth(dto);
  }

  /** Verify email with one-time token */
  @Post('verify-email')
  verifyEmail(@Body('token') token: string) {
    return this.usersService.verifyEmail(token);
  }

  /** Also support GET for email link clicks: /api/users/verify-email?token=xxx */
  @Get('verify-email')
  verifyEmailGet(@Query('token') token: string) {
    return this.usersService.verifyEmail(token);
  }

  /** Login with email + password */
  @Post('login')
  login(@Body() dto: LoginUserDto) {
    return this.usersService.login(dto);
  }

  /** Get authenticated user's profile */
  @Get('profile')
  @UseGuards(UserGuard)
  getProfile(@Request() req: any) {
    return this.usersService.getProfile(req.user.sub);
  }

  /** Submit a course review (must be enrolled) */
  @Post('reviews')
  @UseGuards(UserGuard)
  createReview(@Request() req: any, @Body() dto: CreateReviewDto) {
    return this.usersService.createReview(req.user.sub, dto);
  }
}
