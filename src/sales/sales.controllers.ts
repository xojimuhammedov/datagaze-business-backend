import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { type ActorAccess, ActorAccessPipe, requireSalesDictEditor } from '../common/access.js';
import { Actor, requireActor } from '../common/actor.js';
import { idParam } from '../common/zod.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { DealsService } from './deals.service.js';
import { SalesDictionariesService } from './dictionaries.service.js';
import { ExecutionService } from './execution.service.js';
import { OrganizationsService } from './organizations.service.js';
import * as S from './sales.schemas.js';

// ---------- Tashkilotlar va kontaktlar ----------
@ApiTags('Sales · Tashkilotlar')
@Controller('sales')
export class OrganizationsController {
  constructor(private readonly orgs: OrganizationsService) {}

  @Get('organizations')
  list(@Query({ schema: S.orgListQuery }) q: z.infer<typeof S.orgListQuery>) {
    return this.orgs.list(q);
  }

  @Get('organizations/:id')
  get(@Param('id', { schema: idParam }) id: string) {
    return this.orgs.get(id);
  }

  @Post('organizations')
  create(@Body({ schema: S.createOrgSchema }) body: S.CreateOrg, @Actor() actor: string | null) {
    return this.orgs.create(body, requireActor(actor));
  }

  @Patch('organizations/:id')
  update(@Param('id', { schema: idParam }) id: string, @Body({ schema: S.updateOrgSchema }) body: S.UpdateOrg) {
    return this.orgs.update(id, body);
  }

  @Post('organizations/:id/contacts')
  addContact(@Param('id', { schema: idParam }) id: string, @Body({ schema: S.createContactSchema }) body: S.CreateContact) {
    return this.orgs.addContact(id, body);
  }

  @Patch('contacts/:id')
  updateContact(@Param('id', { schema: idParam }) id: string, @Body({ schema: S.updateContactSchema }) body: S.UpdateContact) {
    return this.orgs.updateContact(id, body);
  }

  @Delete('contacts/:id')
  removeContact(@Param('id', { schema: idParam }) id: string) {
    return this.orgs.removeContact(id);
  }
}

// ---------- Bitimlar ----------
@ApiTags('Sales · Bitimlar')
@Controller('sales/deals')
export class DealsController {
  constructor(private readonly deals: DealsService) {}

  @Get()
  list(@Query({ schema: S.dealListQuery }) q: S.DealListQuery) {
    return this.deals.list(q);
  }

  @Get('stages')
  stages() {
    return this.deals.stages();
  }

  @Get(':id')
  get(@Param('id', { schema: idParam }) id: string) {
    return this.deals.get(id);
  }

  @Post()
  create(@Body({ schema: S.createDealSchema }) body: S.CreateDeal, @Actor() actor: string | null) {
    return this.deals.create(body, requireActor(actor));
  }

  @Patch(':id')
  update(@Param('id', { schema: idParam }) id: string, @Body({ schema: S.updateDealSchema }) body: S.UpdateDeal) {
    return this.deals.update(id, body);
  }

  @Post(':id/stage')
  moveStage(@Param('id', { schema: idParam }) id: string, @Body({ schema: S.moveStageSchema }) body: S.MoveStage, @Actor() actor: string | null) {
    return this.deals.moveStage(id, body, requireActor(actor));
  }

  @Post(':id/transfer')
  transfer(@Param('id', { schema: idParam }) id: string, @Body({ schema: S.transferSchema }) body: S.TransferInput, @Actor() actor: string | null) {
    return this.deals.transfer(id, body, requireActor(actor));
  }

  @Get(':id/activities')
  activities(@Param('id', { schema: idParam }) id: string) {
    return this.deals.listActivities(id);
  }

  @Post(':id/activities')
  addActivity(@Param('id', { schema: idParam }) id: string, @Body({ schema: S.activitySchema }) body: S.ActivityInput, @Actor() actor: string | null) {
    return this.deals.addActivity(id, body, requireActor(actor));
  }

  @Post(':id/pilots')
  addPilot(@Param('id', { schema: idParam }) id: string, @Body({ schema: S.pilotSchema }) body: S.PilotInput, @Actor() actor: string | null) {
    return this.deals.addPilot(id, body, requireActor(actor));
  }

  @Post(':id/tender')
  addTender(@Param('id', { schema: idParam }) id: string, @Body({ schema: S.tenderSchema }) body: S.TenderInput, @Actor() actor: string | null) {
    return this.deals.addTender(id, body, requireActor(actor));
  }

  @Post(':id/contracts')
  addContract(@Param('id', { schema: idParam }) id: string, @Body({ schema: S.contractSchema }) body: S.ContractInput, @Actor() actor: string | null) {
    return this.deals.addContract(id, body, requireActor(actor));
  }

  @Post(':id/expenses')
  addExpense(@Param('id', { schema: idParam }) id: string, @Body({ schema: S.expenseSchema }) body: S.ExpenseInput, @Actor() actor: string | null) {
    return this.deals.addExpense(id, body, requireActor(actor));
  }

  @Post(':id/attachments')
  addAttachment(@Param('id', { schema: idParam }) id: string, @Body({ schema: S.attachmentSchema }) body: S.AttachmentInput, @Actor() actor: string | null) {
    return this.deals.addAttachment(id, body, requireActor(actor));
  }
}

// ---------- Pilot, tender, shartnoma, to'lov, audit, bugun, hisobot ----------
@ApiTags('Sales · Ijro')
@Controller('sales')
export class ExecutionController {
  constructor(private readonly exec: ExecutionService) {}

  @Get('pilots')
  pilots(@Query({ schema: S.pilotListQuery }) q: z.infer<typeof S.pilotListQuery>) {
    return this.exec.listPilots(q);
  }

  @Post('pilots/:id/extend')
  extend(@Param('id', { schema: idParam }) id: string, @Body({ schema: S.extendPilotSchema }) body: z.infer<typeof S.extendPilotSchema>, @Actor() actor: string | null) {
    return this.exec.extendPilot(id, body, requireActor(actor));
  }

  @Post('pilots/:id/close')
  close(@Param('id', { schema: idParam }) id: string, @Body({ schema: S.closePilotSchema }) body: z.infer<typeof S.closePilotSchema>, @Actor() actor: string | null) {
    return this.exec.closePilot(id, body, requireActor(actor));
  }

  @Post('pilots/:id/clickup')
  clickup(@Param('id', { schema: idParam }) id: string, @Body({ schema: S.clickupSchema }) body: z.infer<typeof S.clickupSchema>, @Actor() actor: string | null) {
    return this.exec.addClickup(id, body.title, requireActor(actor));
  }

  @Get('tenders')
  tenders() {
    return this.exec.listTenders();
  }

  @Post('tenders/:id/stage')
  moveTender(@Param('id', { schema: idParam }) id: string, @Body({ schema: S.moveTenderSchema }) body: z.infer<typeof S.moveTenderSchema>, @Actor() actor: string | null) {
    return this.exec.moveTender(id, body, requireActor(actor));
  }

  @Get('contracts')
  contracts() {
    return this.exec.listContracts();
  }

  @Get('payments')
  payments(@Query({ schema: S.paymentListQuery }) q: z.infer<typeof S.paymentListQuery>) {
    return this.exec.listPayments(q);
  }

  @Post('payments/:id/received')
  received(@Param('id', { schema: idParam }) id: string, @Body({ schema: S.markReceivedSchema }) body: z.infer<typeof S.markReceivedSchema>, @Actor() actor: string | null) {
    return this.exec.markReceived(id, body, requireActor(actor));
  }

  @Post('payments/:id/confirm')
  confirm(@Param('id', { schema: idParam }) id: string, @Actor() actor: string | null) {
    return this.exec.confirmPayment(id, requireActor(actor));
  }

  @Get('audit')
  audit(@Query({ schema: S.auditQuery }) q: z.infer<typeof S.auditQuery>) {
    return this.exec.listAudit(q);
  }

  @Get('today')
  today(@Query({ schema: S.ownerQuery }) q: z.infer<typeof S.ownerQuery>) {
    return this.exec.todayTasks(q.ownerId);
  }

  @Get('reports/summary')
  summary(@Query({ schema: S.ownerQuery }) q: z.infer<typeof S.ownerQuery>) {
    return this.exec.summary(q.ownerId);
  }
}

// ---------- Spravochniklar: lid manbalari, rad sabablari, mahsulotlar ----------
// O'qish — Sales'ga kiradigan barcha rollar; yozish — faqat Sales admin (dict: 'all'), qolganlarga 403.
@ApiTags('Sales · Spravochniklar')
@Controller('sales')
export class SalesDictionaryItemsController {
  constructor(private readonly dicts: SalesDictionariesService) {}

  // --- Lid manbalari ---
  @Get('lead-sources')
  leadSources(@Query({ schema: S.salesDictListQuery }) q: z.infer<typeof S.salesDictListQuery>) {
    return this.dicts.list('lead-sources', q.active);
  }

  @Post('lead-sources')
  createLeadSource(@Body({ schema: S.salesDictCreateSchema }) body: S.SalesDictCreate, @Actor(ActorAccessPipe) a: ActorAccess) {
    requireSalesDictEditor(a);
    return this.dicts.create('lead-sources', body);
  }

  @Patch('lead-sources/:id')
  updateLeadSource(@Param('id', { schema: idParam }) id: string, @Body({ schema: S.salesDictUpdateSchema }) body: S.SalesDictUpdate, @Actor(ActorAccessPipe) a: ActorAccess) {
    requireSalesDictEditor(a);
    return this.dicts.update('lead-sources', id, body);
  }

  @Delete('lead-sources/:id')
  removeLeadSource(@Param('id', { schema: idParam }) id: string, @Actor(ActorAccessPipe) a: ActorAccess) {
    requireSalesDictEditor(a);
    return this.dicts.remove('lead-sources', id);
  }

  // --- Rad sabablari ---
  @Get('lost-reasons')
  lostReasons(@Query({ schema: S.salesDictListQuery }) q: z.infer<typeof S.salesDictListQuery>) {
    return this.dicts.list('lost-reasons', q.active);
  }

  @Post('lost-reasons')
  createLostReason(@Body({ schema: S.salesDictCreateSchema }) body: S.SalesDictCreate, @Actor(ActorAccessPipe) a: ActorAccess) {
    requireSalesDictEditor(a);
    return this.dicts.create('lost-reasons', body);
  }

  @Patch('lost-reasons/:id')
  updateLostReason(@Param('id', { schema: idParam }) id: string, @Body({ schema: S.salesDictUpdateSchema }) body: S.SalesDictUpdate, @Actor(ActorAccessPipe) a: ActorAccess) {
    requireSalesDictEditor(a);
    return this.dicts.update('lost-reasons', id, body);
  }

  @Delete('lost-reasons/:id')
  removeLostReason(@Param('id', { schema: idParam }) id: string, @Actor(ActorAccessPipe) a: ActorAccess) {
    requireSalesDictEditor(a);
    return this.dicts.remove('lost-reasons', id);
  }

  // --- Mahsulotlar ---
  @Get('products')
  products(@Query({ schema: S.salesDictListQuery }) q: z.infer<typeof S.salesDictListQuery>) {
    return this.dicts.list('products', q.active);
  }

  @Post('products')
  createProduct(@Body({ schema: S.productCreateSchema }) body: S.ProductCreate, @Actor(ActorAccessPipe) a: ActorAccess) {
    requireSalesDictEditor(a);
    return this.dicts.create('products', body);
  }

  @Patch('products/:id')
  updateProduct(@Param('id', { schema: idParam }) id: string, @Body({ schema: S.productUpdateSchema }) body: S.ProductUpdate, @Actor(ActorAccessPipe) a: ActorAccess) {
    requireSalesDictEditor(a);
    return this.dicts.update('products', id, body);
  }

  @Delete('products/:id')
  removeProduct(@Param('id', { schema: idParam }) id: string, @Actor(ActorAccessPipe) a: ActorAccess) {
    requireSalesDictEditor(a);
    return this.dicts.remove('products', id);
  }
}

// ---------- Spravochniklar: umumiy ro'yxat, xarajat kategoriyalari, tender bosqichlari ----------
@ApiTags('Sales · Spravochniklar')
@Controller('sales/dictionaries')
export class SalesDictionariesController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly dicts: SalesDictionariesService,
  ) {}

  // Faol lid manbalari, rad sabablari, mahsulotlar (+ xarajat kategoriyalari, tender bosqichlari)
  @Get()
  async all() {
    const [active, expenseCategories, tenderStages] = await Promise.all([
      this.dicts.active(),
      this.prisma.expenseCategory.findMany({ orderBy: { name: 'asc' } }),
      this.prisma.tenderStage.findMany({ orderBy: { order: 'asc' } }),
    ]);
    return { ...active, expenseCategories, tenderStages };
  }

  // Xarajat kategoriyalari va tender bosqichlari — keyingi bosqichda alohida endpointlarga o'tadi
  @Post('tender-stages')
  createTenderStage(@Body({ schema: S.tenderStageSchema }) body: z.infer<typeof S.tenderStageSchema>) {
    return this.prisma.tenderStage.create({ data: body });
  }

  @Post(':kind')
  create(@Param('kind', { schema: S.dictKind }) _kind: z.infer<typeof S.dictKind>, @Body({ schema: S.dictItemSchema }) body: { name: string }) {
    return this.prisma.expenseCategory.create({ data: body });
  }

  @Patch(':kind/:id')
  update(@Param('kind', { schema: S.dictKind }) _kind: z.infer<typeof S.dictKind>, @Param('id', { schema: idParam }) id: string, @Body({ schema: S.dictItemSchema }) body: { name: string }) {
    return this.prisma.expenseCategory.update({ where: { id }, data: body });
  }

  @Delete(':kind/:id')
  remove(@Param('kind', { schema: S.dictKind }) _kind: z.infer<typeof S.dictKind>, @Param('id', { schema: idParam }) id: string) {
    return this.prisma.expenseCategory.delete({ where: { id } });
  }
}
