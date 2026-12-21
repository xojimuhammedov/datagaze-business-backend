import { BadRequestException, Body, Controller, Delete, Get, Param, Patch, Post, Query, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { type ActorAccess, ActorAccessPipe, forbid } from '../common/access.js';
import { Actor } from '../common/actor.js';
import { docUpload, type UploadedFileData } from '../common/uploads.js';
import { idParam } from '../common/zod.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { DealsService } from './deals.service.js';
import { SalesDictionariesService } from './dictionaries.service.js';
import { ExecutionService } from './execution.service.js';
import { OrganizationsService } from './organizations.service.js';
import { PanelService } from './panel.service.js';
import { dealActions, dealOwnerFor, ownScope, panelScope, requireActivityWriter, requireDealEditor, requireDictEditor, requireSalesFlag, salesCan } from './sales-access.js';
import { SalesScopeService } from './sales-scope.service.js';
import { TenderStagesService } from './tender-stages.service.js';
import * as S from './sales.schemas.js';

// Har bir endpoint: actor (ActorAccessPipe) va uning Sales darajasi — ruxsatlar jadvali: src/sales/sales-access.ts
const A = () => Actor(ActorAccessPipe);

// ---------- Tashkilotlar va kontaktlar ----------
@ApiTags('Sales · Tashkilotlar')
@Controller('sales')
export class OrganizationsController {
  constructor(private readonly orgs: OrganizationsService) {}

  @Get('organizations')
  list(@Query({ schema: S.orgListQuery }) q: z.infer<typeof S.orgListQuery>, @A() a: ActorAccess) {
    salesCan(a);
    return this.orgs.list(q);
  }

  @Get('organizations/:id')
  async get(@Param('id', { schema: idParam }) id: string, @A() a: ActorAccess) {
    const can = salesCan(a);
    const org = await this.orgs.get(id, can.seeActivity);
    return { ...org, canEdit: can.org, canDelete: can.deleteOrg && !org.deals.length, deals: org.deals.map((d) => ({ ...d, ...dealActions(a, d) })) };
  }

  @Post('organizations')
  create(@Body({ schema: S.createOrgSchema }) body: S.CreateOrg, @A() a: ActorAccess) {
    requireSalesFlag(a, 'org');
    return this.orgs.create(body, a.id);
  }

  @Patch('organizations/:id')
  update(@Param('id', { schema: idParam }) id: string, @Body({ schema: S.updateOrgSchema }) body: S.UpdateOrg, @A() a: ActorAccess) {
    requireSalesFlag(a, 'org');
    return this.orgs.update(id, body, a.id);
  }

  // Spec Q12: faqat Sales admin, faqat bitimsiz tashkilot (aks holda 409)
  @Delete('organizations/:id')
  remove(@Param('id', { schema: idParam }) id: string, @A() a: ActorAccess) {
    requireSalesFlag(a, 'deleteOrg');
    return this.orgs.remove(id, a.id);
  }

  @Post('organizations/:id/contacts')
  addContact(@Param('id', { schema: idParam }) id: string, @Body({ schema: S.createContactSchema }) body: S.CreateContact, @A() a: ActorAccess) {
    requireSalesFlag(a, 'org');
    return this.orgs.addContact(id, body, a.id);
  }

  @Patch('contacts/:id')
  updateContact(@Param('id', { schema: idParam }) id: string, @Body({ schema: S.updateContactSchema }) body: S.UpdateContact, @A() a: ActorAccess) {
    requireSalesFlag(a, 'org');
    return this.orgs.updateContact(id, body, a.id);
  }

  @Delete('contacts/:id')
  removeContact(@Param('id', { schema: idParam }) id: string, @A() a: ActorAccess) {
    requireSalesFlag(a, 'org');
    return this.orgs.removeContact(id, a.id);
  }
}

// ---------- Bitimlar ----------
@ApiTags('Sales · Bitimlar')
@Controller('sales/deals')
export class DealsController {
  constructor(
    private readonly deals: DealsService,
    private readonly scope: SalesScopeService,
  ) {}

  @Get()
  async list(@Query({ schema: S.dealListQuery }) q: S.DealListQuery, @A() a: ActorAccess) {
    const can = salesCan(a);
    const rows = await this.deals.list(q);
    return rows.map(({ activities, ...d }) => ({ ...d, activities: can.seeActivity ? activities : [], ...dealActions(a, d) }));
  }

  @Get('stages')
  stages(@A() a: ActorAccess) {
    salesCan(a);
    return this.deals.stages();
  }

  // Bitim mas'uli tanlovi (spec Q7)
  @Get('owners')
  owners(@A() a: ActorAccess) {
    salesCan(a);
    return this.scope.owners();
  }

  @Get(':id')
  async get(@Param('id', { schema: idParam }) id: string, @A() a: ActorAccess) {
    const can = salesCan(a);
    const d = await this.deals.get(id);
    return { ...d, activities: can.seeActivity ? d.activities : [], ...dealActions(a, d) };
  }

  // FR-13 Lenta: faoliyatlar (ko'ra oladiganga), bosqich o'zgarishlari, mas'ul o'tkazishlar
  @Get(':id/timeline')
  timeline(@Param('id', { schema: idParam }) id: string, @A() a: ActorAccess) {
    return this.deals.timeline(id, salesCan(a).seeActivity);
  }

  @Post()
  async create(@Body({ schema: S.createDealSchema }) body: S.CreateDeal, @A() a: ActorAccess) {
    const ownerId = dealOwnerFor(a, body.ownerId);
    if (!(await this.scope.isOwner(ownerId))) throw new BadRequestException("Mas'ul Sales xodimi bo'lishi kerak");
    return this.deals.create({ ...body, ownerId }, a.id);
  }

  @Patch(':id')
  async update(@Param('id', { schema: idParam }) id: string, @Body({ schema: S.updateDealSchema }) body: S.UpdateDeal, @A() a: ActorAccess) {
    requireDealEditor(a, await this.scope.deal(id));
    return this.deals.update(id, body, a.id);
  }

  @Post(':id/stage')
  async moveStage(@Param('id', { schema: idParam }) id: string, @Body({ schema: S.moveStageSchema }) body: S.MoveStage, @A() a: ActorAccess) {
    requireDealEditor(a, await this.scope.deal(id));
    return this.deals.moveStage(id, body, a.id);
  }

  @Post(':id/transfer')
  async transfer(@Param('id', { schema: idParam }) id: string, @Body({ schema: S.transferSchema }) body: S.TransferInput, @A() a: ActorAccess) {
    requireSalesFlag(a, 'transfer');
    await this.scope.deal(id);
    if (!(await this.scope.isOwner(body.toOwnerId))) throw new BadRequestException("Yangi mas'ul Sales xodimi bo'lishi kerak");
    return this.deals.transfer(id, body, a.id);
  }

  @Get(':id/activities')
  async activities(@Param('id', { schema: idParam }) id: string, @A() a: ActorAccess) {
    requireSalesFlag(a, 'seeActivity');
    await this.scope.deal(id);
    return this.deals.listActivities(id);
  }

  @Post(':id/activities')
  async addActivity(@Param('id', { schema: idParam }) id: string, @Body({ schema: S.activitySchema }) body: S.ActivityInput, @A() a: ActorAccess) {
    requireActivityWriter(a, await this.scope.deal(id), body.type);
    return this.deals.addActivity(id, body, a.id);
  }

  @Post(':id/pilots')
  async addPilot(@Param('id', { schema: idParam }) id: string, @Body({ schema: S.pilotSchema }) body: S.PilotInput, @A() a: ActorAccess) {
    requireDealEditor(a, await this.scope.deal(id));
    return this.deals.addPilot(id, body, a.id);
  }

  @Post(':id/tender')
  async addTender(@Param('id', { schema: idParam }) id: string, @Body({ schema: S.tenderSchema }) body: S.TenderInput, @A() a: ActorAccess) {
    requireDealEditor(a, await this.scope.deal(id));
    return this.deals.addTender(id, body, a.id);
  }

  @Post(':id/contracts')
  async addContract(@Param('id', { schema: idParam }) id: string, @Body({ schema: S.contractSchema }) body: S.ContractInput, @A() a: ActorAccess) {
    requireDealEditor(a, await this.scope.deal(id));
    return this.deals.addContract(id, body, a.id);
  }

  @Post(':id/expenses')
  async addExpense(@Param('id', { schema: idParam }) id: string, @Body({ schema: S.expenseSchema }) body: S.ExpenseInput, @A() a: ActorAccess) {
    requireDealEditor(a, await this.scope.deal(id));
    return this.deals.addExpense(id, body, a.id);
  }

  @Post(':id/attachments')
  async addAttachment(@Param('id', { schema: idParam }) id: string, @Body({ schema: S.attachmentSchema }) body: S.AttachmentInput, @A() a: ActorAccess) {
    requireDealEditor(a, await this.scope.deal(id));
    return this.deals.addAttachment(id, body, a.id);
  }
}

// ---------- Pilot, tender, shartnoma, to'lov, audit, bugun, hisobot ----------
@ApiTags('Sales · Ijro')
@Controller('sales')
export class ExecutionController {
  constructor(
    private readonly exec: ExecutionService,
    private readonly scope: SalesScopeService,
  ) {}

  @Get('pilots')
  async pilots(@Query({ schema: S.pilotListQuery }) q: z.infer<typeof S.pilotListQuery>, @A() a: ActorAccess) {
    salesCan(a);
    return (await this.exec.listPilots(q)).map((p) => ({ ...p, canEdit: dealActions(a, p.deal).canEdit }));
  }

  @Post('pilots/:id/extend')
  async extend(@Param('id', { schema: idParam }) id: string, @Body({ schema: S.extendPilotSchema }) body: z.infer<typeof S.extendPilotSchema>, @A() a: ActorAccess) {
    requireDealEditor(a, await this.scope.pilot(id));
    return this.exec.extendPilot(id, body, a.id);
  }

  @Post('pilots/:id/close')
  async close(@Param('id', { schema: idParam }) id: string, @Body({ schema: S.closePilotSchema }) body: z.infer<typeof S.closePilotSchema>, @A() a: ActorAccess) {
    requireDealEditor(a, await this.scope.pilot(id));
    return this.exec.closePilot(id, body, a.id);
  }

  @Post('pilots/:id/clickup')
  async clickup(@Param('id', { schema: idParam }) id: string, @Body({ schema: S.clickupSchema }) body: z.infer<typeof S.clickupSchema>, @A() a: ActorAccess) {
    requireDealEditor(a, await this.scope.pilot(id));
    return this.exec.addClickup(id, body, a.id);
  }

  @Patch('clickup-tasks/:id')
  async clickupStatus(@Param('id', { schema: idParam }) id: string, @Body({ schema: S.clickupStatusSchema }) body: z.infer<typeof S.clickupStatusSchema>, @A() a: ActorAccess) {
    requireDealEditor(a, await this.scope.clickup(id));
    return this.exec.setClickupStatus(id, body.status, a.id);
  }

  // Chek: multipart/form-data, maydon "file" (PDF, rasm, DOCX, XLSX; 25 MB gacha)
  @Post('expenses/:id/file')
  @UseInterceptors(FileInterceptor('file', docUpload))
  async expenseFile(@Param('id', { schema: idParam }) id: string, @UploadedFile() file: UploadedFileData | undefined, @A() a: ActorAccess) {
    requireDealEditor(a, await this.scope.expense(id));
    if (!file) throw new BadRequestException('Fayl yuborilmadi (maydon: file)');
    return this.exec.setExpenseFile(id, file, a.id);
  }

  @Get('tenders')
  async tenders(@A() a: ActorAccess) {
    salesCan(a);
    return (await this.exec.listTenders()).map((t) => ({ ...t, canEdit: dealActions(a, t.deal).canEdit }));
  }

  @Patch('tenders/:id')
  async updateTender(@Param('id', { schema: idParam }) id: string, @Body({ schema: S.updateTenderSchema }) body: S.UpdateTenderInput, @A() a: ActorAccess) {
    requireDealEditor(a, await this.scope.tender(id));
    return this.exec.updateTender(id, body, a.id);
  }

  @Post('tenders/:id/stage')
  async moveTender(@Param('id', { schema: idParam }) id: string, @Body({ schema: S.moveTenderSchema }) body: z.infer<typeof S.moveTenderSchema>, @A() a: ActorAccess) {
    requireDealEditor(a, await this.scope.tender(id));
    return this.exec.moveTender(id, body, a.id);
  }

  @Get('contracts')
  async contracts(@A() a: ActorAccess) {
    salesCan(a);
    return (await this.exec.listContracts()).map((c) => ({ ...c, canEdit: dealActions(a, c.deal).canEdit }));
  }

  // Shartnoma fayli: multipart/form-data, maydon "file" (PDF, rasm, DOCX, XLSX; 25 MB gacha)
  @Post('contracts/:id/file')
  @UseInterceptors(FileInterceptor('file', docUpload))
  async contractFile(@Param('id', { schema: idParam }) id: string, @UploadedFile() file: UploadedFileData | undefined, @A() a: ActorAccess) {
    requireDealEditor(a, await this.scope.contract(id));
    if (!file) throw new BadRequestException('Fayl yuborilmadi (maydon: file)');
    return this.exec.setContractFile(id, file, a.id);
  }

  @Patch('payments/:id')
  async paymentDue(@Param('id', { schema: idParam }) id: string, @Body({ schema: S.updatePaymentSchema }) body: z.infer<typeof S.updatePaymentSchema>, @A() a: ActorAccess) {
    requireDealEditor(a, await this.scope.payment(id));
    return this.exec.setPaymentDue(id, body.due, a.id);
  }

  @Get('payments')
  async payments(@Query({ schema: S.paymentListQuery }) q: z.infer<typeof S.paymentListQuery>, @A() a: ActorAccess) {
    salesCan(a);
    return (await this.exec.listPayments(q)).map((p) => {
      const x = dealActions(a, p.contract.deal);
      return { ...p, canEdit: x.canEdit, canMarkPaid: x.canMarkPaid, canConfirm: x.canConfirmPayment };
    });
  }

  @Post('payments/:id/received')
  async received(@Param('id', { schema: idParam }) id: string, @Body({ schema: S.markReceivedSchema }) body: z.infer<typeof S.markReceivedSchema>, @A() a: ActorAccess) {
    if (!dealActions(a, await this.scope.payment(id)).canMarkPaid) forbid();
    return this.exec.markReceived(id, body, a.id);
  }

  @Post('payments/:id/confirm')
  async confirm(@Param('id', { schema: idParam }) id: string, @A() a: ActorAccess) {
    if (!dealActions(a, await this.scope.payment(id)).canConfirmPayment) forbid();
    return this.exec.confirmPayment(id, a.id);
  }

  @Get('audit')
  audit(@Query({ schema: S.auditQuery }) q: z.infer<typeof S.auditQuery>, @A() a: ActorAccess) {
    requireSalesFlag(a, 'seeActivity');
    return this.exec.listAudit(q);
  }

  @Get('reports/summary')
  summary(@Query({ schema: S.ownerQuery }) q: z.infer<typeof S.ownerQuery>, @A() a: ActorAccess) {
    return this.exec.summary(ownScope(a, q.ownerId));
  }
}

// ---------- Bugungi ishlar va Sotuv paneli ----------
// Sales xodimi — faqat o'zi (so'ralgan ownerId e'tiborsiz), rahbar va admin — hammasi, Finance — 403.
// Javobdagi scope: 'own' — frontend xodim filtrini ko'rsatmaydi.
@ApiTags('Sales · Panel')
@Controller('sales')
export class PanelController {
  constructor(private readonly panel: PanelService) {}

  // FR-01…FR-03: bugungi va muddati o'tgan ishlar (14 kun oldinga), qotib qolgan bitimlar
  @Get('today')
  async today(@Query({ schema: S.ownerQuery }) q: z.infer<typeof S.ownerQuery>, @A() a: ActorAccess) {
    const { ownerId, scope } = panelScope(a, q.ownerId);
    const res = await this.panel.today(ownerId, { nextSteps: salesCan(a).seeActivity });
    // «Bajarildi» tugmasi — faoliyat yoza oladigan bitimlarda
    const items = res.items.map((it) => ({ ...it, canAddActivity: dealActions(a, { ownerId: it.deal.owner.id }).canAddActivity }));
    return { scope, ...res, items };
  }

  // FR-28: davr tushumi (oldingi davr bilan), testdagi tashkilotlar, test xarajati, konversiya
  @Get('dashboard/kpi')
  async kpi(@Query({ schema: S.panelPeriodQuery }) q: z.infer<typeof S.panelPeriodQuery>, @A() a: ActorAccess) {
    const { ownerId, scope } = panelScope(a, q.ownerId);
    return { scope, ...(await this.panel.kpi({ ownerId, productId: q.productId }, q)) };
  }

  // FR-29: voronka — bosqich bo'yicha soni va kutilgan summa
  @Get('dashboard/funnel')
  async funnel(@Query({ schema: S.panelQuery }) q: z.infer<typeof S.panelQuery>, @A() a: ActorAccess) {
    const { ownerId } = panelScope(a, q.ownerId);
    return this.panel.funnel({ ownerId, productId: q.productId });
  }

  // FR-30: mahsulotlar kesimi
  @Get('dashboard/products')
  async products(@Query({ schema: S.panelPeriodQuery }) q: z.infer<typeof S.panelPeriodQuery>, @A() a: ActorAccess) {
    const { ownerId } = panelScope(a, q.ownerId);
    return this.panel.products({ ownerId, productId: q.productId }, q);
  }

  // FR-31: xavflar
  @Get('dashboard/risks')
  async risks(@Query({ schema: S.panelQuery }) q: z.infer<typeof S.panelQuery>, @A() a: ActorAccess) {
    const { ownerId } = panelScope(a, q.ownerId);
    return this.panel.risks({ ownerId, productId: q.productId });
  }
}

// ---------- Spravochniklar: lid manbalari, rad sabablari, mahsulotlar ----------
// O'qish — Sales darajasi bor barcha rollar; yozish — faqat Sales admin (dict: 'all'), qolganlarga 403.
@ApiTags('Sales · Spravochniklar')
@Controller('sales')
export class SalesDictionaryItemsController {
  constructor(private readonly dicts: SalesDictionariesService) {}

  // --- Lid manbalari ---
  @Get('lead-sources')
  leadSources(@Query({ schema: S.salesDictListQuery }) q: z.infer<typeof S.salesDictListQuery>, @A() a: ActorAccess) {
    salesCan(a);
    return this.dicts.list('lead-sources', q.active);
  }

  @Post('lead-sources')
  createLeadSource(@Body({ schema: S.salesDictCreateSchema }) body: S.SalesDictCreate, @Actor(ActorAccessPipe) a: ActorAccess) {
    requireDictEditor(a, 'all');
    return this.dicts.create('lead-sources', body);
  }

  @Patch('lead-sources/:id')
  updateLeadSource(@Param('id', { schema: idParam }) id: string, @Body({ schema: S.salesDictUpdateSchema }) body: S.SalesDictUpdate, @Actor(ActorAccessPipe) a: ActorAccess) {
    requireDictEditor(a, 'all');
    return this.dicts.update('lead-sources', id, body);
  }

  @Delete('lead-sources/:id')
  removeLeadSource(@Param('id', { schema: idParam }) id: string, @Actor(ActorAccessPipe) a: ActorAccess) {
    requireDictEditor(a, 'all');
    return this.dicts.remove('lead-sources', id);
  }

  // --- Rad sabablari ---
  @Get('lost-reasons')
  lostReasons(@Query({ schema: S.salesDictListQuery }) q: z.infer<typeof S.salesDictListQuery>, @A() a: ActorAccess) {
    salesCan(a);
    return this.dicts.list('lost-reasons', q.active);
  }

  @Post('lost-reasons')
  createLostReason(@Body({ schema: S.salesDictCreateSchema }) body: S.SalesDictCreate, @Actor(ActorAccessPipe) a: ActorAccess) {
    requireDictEditor(a, 'all');
    return this.dicts.create('lost-reasons', body);
  }

  @Patch('lost-reasons/:id')
  updateLostReason(@Param('id', { schema: idParam }) id: string, @Body({ schema: S.salesDictUpdateSchema }) body: S.SalesDictUpdate, @Actor(ActorAccessPipe) a: ActorAccess) {
    requireDictEditor(a, 'all');
    return this.dicts.update('lost-reasons', id, body);
  }

  @Delete('lost-reasons/:id')
  removeLostReason(@Param('id', { schema: idParam }) id: string, @Actor(ActorAccessPipe) a: ActorAccess) {
    requireDictEditor(a, 'all');
    return this.dicts.remove('lost-reasons', id);
  }

  // --- Mahsulotlar ---
  @Get('products')
  products(@Query({ schema: S.salesDictListQuery }) q: z.infer<typeof S.salesDictListQuery>, @A() a: ActorAccess) {
    salesCan(a);
    return this.dicts.list('products', q.active);
  }

  @Post('products')
  createProduct(@Body({ schema: S.productCreateSchema }) body: S.ProductCreate, @Actor(ActorAccessPipe) a: ActorAccess) {
    requireDictEditor(a, 'all');
    return this.dicts.create('products', body);
  }

  @Patch('products/:id')
  updateProduct(@Param('id', { schema: idParam }) id: string, @Body({ schema: S.productUpdateSchema }) body: S.ProductUpdate, @Actor(ActorAccessPipe) a: ActorAccess) {
    requireDictEditor(a, 'all');
    return this.dicts.update('products', id, body);
  }

  @Delete('products/:id')
  removeProduct(@Param('id', { schema: idParam }) id: string, @Actor(ActorAccessPipe) a: ActorAccess) {
    requireDictEditor(a, 'all');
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
    private readonly stages: TenderStagesService,
  ) {}

  // Faol lid manbalari, rad sabablari, mahsulotlar (+ barcha xarajat toifalari va tender bosqichlari, isActive bilan:
  // tanlovda faqat faollari, mavjud yozuvda nomi ko'rinishi uchun faolsizlari ham)
  @Get()
  async all(@A() a: ActorAccess) {
    salesCan(a);
    const [active, expenseCategories, tenderStages] = await Promise.all([
      this.dicts.active(),
      this.prisma.expenseCategory.findMany({ orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] }),
      this.prisma.tenderStage.findMany({ orderBy: { order: 'asc' } }),
    ]);
    return { ...active, expenseCategories, tenderStages };
  }

  // --- Xarajat toifalari: Sales admin va Finance (spec Q6) ---
  @Get('expense-categories')
  expenseCategories(@Query({ schema: S.salesDictListQuery }) q: z.infer<typeof S.salesDictListQuery>, @A() a: ActorAccess) {
    salesCan(a);
    return this.dicts.list('expense-categories', q.active);
  }

  @Post('expense-categories')
  createExpenseCategory(@Body({ schema: S.salesDictCreateSchema }) body: S.SalesDictCreate, @A() a: ActorAccess) {
    requireDictEditor(a, 'expense');
    return this.dicts.create('expense-categories', body);
  }

  @Patch('expense-categories/:id')
  updateExpenseCategory(@Param('id', { schema: idParam }) id: string, @Body({ schema: S.salesDictUpdateSchema }) body: S.SalesDictUpdate, @A() a: ActorAccess) {
    requireDictEditor(a, 'expense');
    return this.dicts.update('expense-categories', id, body);
  }

  @Delete('expense-categories/:id')
  removeExpenseCategory(@Param('id', { schema: idParam }) id: string, @A() a: ActorAccess) {
    requireDictEditor(a, 'expense');
    return this.dicts.remove('expense-categories', id);
  }

  // --- Tender bosqichlari: tartibli, faqat Sales admin (FR-22, FR-37) ---
  @Get('tender-stages')
  tenderStages(@A() a: ActorAccess) {
    salesCan(a);
    return this.stages.list();
  }

  @Post('tender-stages')
  createTenderStage(@Body({ schema: S.tenderStageCreateSchema }) body: S.TenderStageCreate, @A() a: ActorAccess) {
    requireDictEditor(a, 'all');
    return this.stages.create(body);
  }

  @Patch('tender-stages/:id')
  updateTenderStage(@Param('id', { schema: idParam }) id: string, @Body({ schema: S.tenderStageUpdateSchema }) body: S.TenderStageUpdate, @A() a: ActorAccess) {
    requireDictEditor(a, 'all');
    return this.stages.update(id, body);
  }

  // Qo'shni bosqich bilan o'rin almashadi; javob — yangi tartibdagi ro'yxat
  @Post('tender-stages/:id/move')
  moveTenderStage(@Param('id', { schema: idParam }) id: string, @Body({ schema: S.tenderStageMoveSchema }) body: z.infer<typeof S.tenderStageMoveSchema>, @A() a: ActorAccess) {
    requireDictEditor(a, 'all');
    return this.stages.move(id, body.dir);
  }

  @Delete('tender-stages/:id')
  removeTenderStage(@Param('id', { schema: idParam }) id: string, @A() a: ActorAccess) {
    requireDictEditor(a, 'all');
    return this.stages.remove(id);
  }
}
