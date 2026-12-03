import { Module } from '@nestjs/common';
import { EventsService } from './events.service.js';
import { EventsController, RecruitingController, StaffController, WorkforceController } from './hr.controllers.js';
import { RecruitingService } from './recruiting.service.js';
import { StaffService } from './staff.service.js';
import { WorkforceService } from './workforce.service.js';

@Module({
  controllers: [StaffController, RecruitingController, EventsController, WorkforceController],
  providers: [StaffService, RecruitingService, EventsService, WorkforceService],
})
export class HrModule {}
