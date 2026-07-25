/**
 * CertificatesService
 * Auto-generates a certificate when an Enrollment reaches COMPLETED status.
 *
 * Certificate number format: CGS-YYYY-NNNNN (e.g. CGS-2025-00001)
 * PDF generation (Phase 7): integrate a PDF library (e.g. @react-pdf/renderer server-side
 * or puppeteer) and upload to R2. For now, the record is created with pdfUrl=null.
 */
import {
  Injectable, NotFoundException, ConflictException,
  InternalServerErrorException,
} from '@nestjs/common';
import { PrismaService } from '../prisma.service';

@Injectable()
export class CertificatesService {
  constructor(private readonly prisma: PrismaService) {}

  async getMycertificates(userId: string) {
    return this.prisma.certificate.findMany({
      where: { userId },
      orderBy: { issuedAt: 'desc' },
      include: { course: { select: { title: true, slug: true, thumbnail: true } } },
    });
  }

  async findOne(id: string) {
    const cert = await this.prisma.certificate.findUnique({
      where: { id },
      include: {
        user:   { select: { name: true, email: true } },
        course: { select: { title: true, instructor: true } },
      },
    });
    if (!cert) throw new NotFoundException('Certificate not found');
    return cert;
  }

  /** Public verification endpoint — anyone can verify a certificate by number */
  async verifyByCertNumber(certNumber: string) {
    const cert = await this.prisma.certificate.findFirst({
      where: { certificateNumber: certNumber },
      include: {
        user:   { select: { name: true } },
        course: { select: { title: true } },
      },
    });
    if (!cert) throw new NotFoundException('Certificate not found');
    return { valid: true, certificate: cert };
  }

  /**
   * Issue a certificate for a completed enrollment.
   * Called by LessonProgressService when progressPercent reaches 100.
   * Idempotent — safe to call multiple times.
   */
  async issue(userId: string, courseId: string, enrollmentId: string) {
    // Check not already issued
    const existing = await this.prisma.certificate.findFirst({
      where: { userId, courseId },
    });
    if (existing) return existing; // idempotent

    const certNumber = await this.generateCertNumber();

    try {
      return await this.prisma.certificate.create({
        data: {
          userId,
          courseId,
          enrollmentId,
          certificateNumber: certNumber,
          pdfUrl: null, // TODO: generate PDF and upload to R2
        },
      });
    } catch (error: any) {
      if (error?.code === 'P2002') throw new ConflictException('Certificate already issued');
      throw new InternalServerErrorException('Failed to issue certificate');
    }
  }

  // ─── Helpers ──────────────────────────────────────────────────────────────

  private async generateCertNumber(): Promise<string> {
    const year = new Date().getFullYear();
    const count = await this.prisma.certificate.count();
    const seq = String(count + 1).padStart(5, '0');
    return `CGS-${year}-${seq}`;
  }
}
