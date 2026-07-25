import { Module } from '@nestjs/common';
import { LessonProgressController } from './lesson-progress.controller';
import { LessonProgressService } from './lesson-progress.service';
import { AuthModule } from '../auth/auth.module';
import { PrismaService } from '../prisma.service';

@Module({
  imports: [AuthModule],
  controllers: [LessonProgressController],
  providers: [LessonProgressService, PrismaService],
  exports: [LessonProgressService],
})
export class LessonProgressModule {}
