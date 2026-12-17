import { Module } from '@nestjs/common';
import { AttendanceService } from './attendance.service.js';
import { EventsService } from './events.service.js';
import { AttendanceController, EventsController, HrSettingsController, RecruitingController, StaffController, WorkforceController } from './hr.controllers.js';
import { RecruitingService } from './recruiting.service.js';
import { HrSettingsService } from './settings.service.js';
import { StaffService } from './staff.service.js';
import { WorkforceService } from './workforce.service.js';

@Module({
  controllers: [StaffController, RecruitingController, EventsController, WorkforceController, HrSettingsController, AttendanceController],
  providers: [StaffService, RecruitingService, EventsService, WorkforceService, HrSettingsService, AttendanceService],
  exports: [EventsService],
})
export class HrModule {}
