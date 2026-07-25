import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

// ── Existing modules ───────────────────────────────────────────────────────
import { AuthModule } from './auth/auth.module';
import { AdminModule } from './admin/admin.module';
import { CoursesModule } from './courses/courses.module';
import { EnrollmentsModule } from './enrollments/enrollments.module';
import { PublicModule } from './public/public.module';
import { UsersModule } from './users/users.module';

// ── New modules (CGS v2) ───────────────────────────────────────────────────
import { ModulesModule } from './modules/modules.module';
import { LessonsModule } from './lessons/lessons.module';
import { LessonProgressModule } from './lesson-progress/lesson-progress.module';
import { OrdersModule } from './orders/orders.module';
import { CouponsModule } from './coupons/coupons.module';
import { CertificatesModule } from './certificates/certificates.module';
import { SupportModule } from './support/support.module';
import { NotificationsModule } from './notifications/notifications.module';
import { AuditModule } from './audit/audit.module';
import { BookmarksModule } from './bookmarks/bookmarks.module';

import { PrismaService } from './prisma.service';

@Module({
  imports: [
    // Global config — makes ConfigService available everywhere without re-importing
    ConfigModule.forRoot({ isGlobal: true }),

    // ── Core ──────────────────────────────────────────────────────────────
    AuthModule,
    UsersModule,
    AdminModule,
    PublicModule,

    // ── Content ───────────────────────────────────────────────────────────
    CoursesModule,
    ModulesModule,
    LessonsModule,

    // ── Learning ──────────────────────────────────────────────────────────
    EnrollmentsModule,
    LessonProgressModule,
    CertificatesModule,

    // ── Commerce ──────────────────────────────────────────────────────────
    OrdersModule,
    CouponsModule,

    // ── Platform ──────────────────────────────────────────────────────────
    SupportModule,
    NotificationsModule,
    AuditModule,
    BookmarksModule,
  ],
  providers: [PrismaService],
})
export class AppModule {}
