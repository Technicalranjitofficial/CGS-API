import { Controller, Get, Post, Body, Param, UseGuards, Request } from '@nestjs/common';
import { CertificatesService } from './certificates.service';
import { UserGuard } from '../auth/guard/user.guard';
import { AdminGuard } from '../auth/guard/admin.guard';

@Controller('certificates')
export class CertificatesController {
  constructor(private readonly certificatesService: CertificatesService) {}

  /** Student: get own certificates */
  @Get('mine')
  @UseGuards(UserGuard)
  getMine(@Request() req: any) {
    return this.certificatesService.getMycertificates(req.user.sub);
  }

  /** Public: verify a certificate by its number */
  @Get('verify/:certNumber')
  verify(@Param('certNumber') certNumber: string) {
    return this.certificatesService.verifyByCertNumber(certNumber);
  }

  /**
   * Admin: manually issue a certificate for a completed enrollment.
   * Useful for back-filling certificates that were missed before this fix,
   * and for testing the certificate design during development.
   *
   * POST /certificates/issue
   * Body: { userId, courseId, enrollmentId }
   */
  @Post('issue')
  @UseGuards(AdminGuard)
  issue(
    @Body('userId') userId: string,
    @Body('courseId') courseId: string,
    @Body('enrollmentId') enrollmentId: string,
  ) {
    return this.certificatesService.issue(userId, courseId, enrollmentId);
  }

  @Get(':id')
  @UseGuards(UserGuard)
  findOne(@Param('id') id: string) {
    return this.certificatesService.findOne(id);
  }
}
