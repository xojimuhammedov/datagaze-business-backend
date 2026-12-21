import { Module } from '@nestjs/common';
import { DealsService } from './deals.service.js';
import { SalesDictionariesService } from './dictionaries.service.js';
import { ExecutionService } from './execution.service.js';
import { OrganizationsService } from './organizations.service.js';
import { PanelService } from './panel.service.js';
import { RenewalService } from './renewal.service.js';
import { SalesScopeService } from './sales-scope.service.js';
import { TenderStagesService } from './tender-stages.service.js';
import { DealsController, ExecutionController, OrganizationsController, PanelController, SalesDictionariesController, SalesDictionaryItemsController } from './sales.controllers.js';

@Module({
  controllers: [OrganizationsController, DealsController, ExecutionController, PanelController, SalesDictionaryItemsController, SalesDictionariesController],
  providers: [OrganizationsService, DealsService, ExecutionService, PanelService, RenewalService, SalesDictionariesService, SalesScopeService, TenderStagesService],
})
export class SalesModule {}
