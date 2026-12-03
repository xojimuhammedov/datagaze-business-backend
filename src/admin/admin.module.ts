import { Module } from '@nestjs/common';
import { AdminController } from './admin.controller.js';
import { RolesService } from './roles.service.js';

@Module({
  controllers: [AdminController],
  providers: [RolesService],
})
export class AdminModule {}
