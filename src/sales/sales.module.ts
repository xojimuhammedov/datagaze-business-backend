import { Module } from '@nestjs/common';
import { DealsService } from './deals.service.js';
import { SalesDictionariesService } from './dictionaries.service.js';
import { ExecutionService } from './execution.service.js';
import { OrganizationsService } from './organizations.service.js';
import { SalesScopeService } from './sales-scope.service.js';
import { DealsController, ExecutionController, OrganizationsController, SalesDictionariesController, SalesDictionaryItemsController } from './sales.controllers.js';

@Module({
  controllers: [OrganizationsController, DealsController, ExecutionController, SalesDictionaryItemsController, SalesDictionariesController],
  providers: [OrganizationsService, DealsService, ExecutionService, SalesDictionariesService, SalesScopeService],
})
export class SalesModule {}
