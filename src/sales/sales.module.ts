import { Module } from '@nestjs/common';
import { DealsService } from './deals.service.js';
import { ExecutionService } from './execution.service.js';
import { OrganizationsService } from './organizations.service.js';
import { DealsController, ExecutionController, OrganizationsController, SalesDictionariesController } from './sales.controllers.js';

@Module({
  controllers: [OrganizationsController, DealsController, ExecutionController, SalesDictionariesController],
  providers: [OrganizationsService, DealsService, ExecutionService],
})
export class SalesModule {}
