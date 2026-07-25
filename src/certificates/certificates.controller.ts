import { Controller, Get, Param, UseGuards, Request } from '@nestjs/common';
import { CertificatesService } from './certificates.service';
import { UserGuard } from '../auth/guard/user.guard';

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

  @Get(':id')
  @UseGuards(UserGuard)
  findOne(@Param('id') id: string) {
    return this.certificatesService.findOne(id);
  }
}
