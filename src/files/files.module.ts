import { Module } from '@nestjs/common';
import { HrModule } from '../hr/hr.module.js';
import { FilesController } from './files.controller.js';

@Module({
  imports: [HrModule],
  controllers: [FilesController],
})
export class FilesModule {}
