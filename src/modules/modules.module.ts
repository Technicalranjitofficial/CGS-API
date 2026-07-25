import { Module } from '@nestjs/common';
import { ModulesController } from './modules.controller';
import { ModulesService } from './modules.service';
import { AuthModule } from '../auth/auth.module';
import { PrismaService } from '../prisma.service';

@Module({
  imports: [AuthModule],
  controllers: [ModulesController],
  providers: [ModulesService, PrismaService],
  exports: [ModulesService],
})
export class ModulesModule {}
