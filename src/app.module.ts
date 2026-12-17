import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { AdminModule } from './admin/admin.module.js';
import { AuthModule } from './auth/auth.module.js';
import { AppController } from './app.controller.js';
import { FilesModule } from './files/files.module.js';
import { HrModule } from './hr/hr.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { SalesModule } from './sales/sales.module.js';

@Module({
  imports: [ScheduleModule.forRoot(), PrismaModule, AuthModule, AdminModule, HrModule, SalesModule, FilesModule],
  controllers: [AppController],
})
export class AppModule {}
