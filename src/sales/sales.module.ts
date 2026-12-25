import { Module } from '@nestjs/common';
import { DealsService } from './deals.service.js';
import { SalesDictionariesService } from './dictionaries.service.js';
import { ExecutionService } from './execution.service.js';
import { OrganizationsService } from './organizations.service.js';
import { PanelService } from './panel.service.js';
import { RemindersService } from './reminders.service.js';
import { RenewalService } from './renewal.service.js';
import { ReportsService } from './reports.service.js';
import { SalesScopeService } from './sales-scope.service.js';
import { TenderStagesService } from './tender-stages.service.js';
import { DealsController, ExecutionController, NotificationsController, OrganizationsController, PanelController, ReminderRulesController, ReportsController, SalesDictionariesController, SalesDictionaryItemsController } from './sales.controllers.js';

@Module({
  controllers: [OrganizationsController, DealsController, ExecutionController, PanelController, ReportsController, NotificationsController, ReminderRulesController, SalesDictionaryItemsController, SalesDictionariesController],
  providers: [OrganizationsService, DealsService, ExecutionService, PanelService, RemindersService, RenewalService, ReportsService, SalesDictionariesService, SalesScopeService, TenderStagesService],
})
export class SalesModule {}
