import { z } from 'zod';
import { RULE_CODES } from './reminders.js';
import { CLIENT_STATUS_LABELS, PRIORITY_LABELS } from './sales.constants.js';
import { PLUS_MINUS_BY } from './sales-reports.js';
import { zDate, zDateTime, zId, zMoney, zText, zEmpId } from '../common/zod.js';

const activityType = z.enum(['call', 'letter', 'meeting', 'note']);
const stage = z.enum(['lead', 'contact', 'presentation', 'pilot', 'purchase', 'tender', 'contract', 'active', 'renewal', 'lost']);

// ---------- Tashkilot / kontakt ----------
// Ixtiyoriy matn: bo'sh qator ('') — maydon tozalanadi (null), berilmagan — o'zgarmaydi
const optText = (max = 500) => z.string().trim().max(max).transform((v) => v || null).nullable().optional();
const optInn = z
  .string()
  .trim()
  .refine((v) => v === '' || /^\d{9}$/.test(v), "STIR 9 xonali raqam bo'lishi kerak")
  .transform((v) => v || null)
  .nullable()
  .optional();
const optEmail = z
  .string()
  .trim()
  .refine((v) => v === '' || z.email().safeParse(v).success, "Email noto'g'ri")
  .transform((v) => v || null)
  .nullable()
  .optional();

const keys = <T extends Record<string, string>>(o: T) => Object.keys(o) as [keyof T & string, ...(keyof T & string)[]];
const clientStatuses = keys(CLIENT_STATUS_LABELS);
const priorities = keys(PRIORITY_LABELS);

// FR-05: majburiy — nom va lid manbasi; STIR takrorlansa 409 (mavjud tashkilot nomi bilan)
export const createOrgSchema = z.object({
  name: zText.max(200),
  sourceId: zId,
  inn: optInn,
  industry: optText(100),
  region: optText(100),
  address: optText(),
  phone: optText(100),
  email: optEmail,
  website: optText(200),
  note: optText(2000),
  clientStatus: z.enum(clientStatuses).nullable().optional(),
  priority: z.enum(priorities).nullable().optional(),
  tags: z.array(zText.max(40)).max(20).transform((v) => [...new Set(v)]).optional(),
});
export const updateOrgSchema = createOrgSchema.partial();
export type CreateOrg = z.infer<typeof createOrgSchema>;
export type UpdateOrg = z.infer<typeof updateOrgSchema>;

const contactBase = z.object({
  fullName: zText.max(200),
  position: optText(200),
  phone: optText(50),
  email: optEmail,
  isDecisionMaker: z.boolean(),
});
export const createContactSchema = contactBase.extend({ isDecisionMaker: z.boolean().default(false) });
export const updateContactSchema = contactBase.partial();
export type CreateContact = z.infer<typeof createContactSchema>;
export type UpdateContact = z.infer<typeof updateContactSchema>;

// FR-04: qidiruv — nom, STIR, telefon (tashkilot va kontakt; faqat raqamlar bo'yicha), filtrlar — manba, hudud, soha, bitim holati
export const ORG_DEAL_STATUSES = ['open', 'won', 'lost', 'none'] as const;
export const orgListQuery = z.object({
  q: z.string().trim().optional(),
  sourceId: zId.optional(),
  industry: z.string().optional(),
  region: z.string().optional(),
  dealStatus: z.enum(ORG_DEAL_STATUSES).optional(),
  // Mijozlar bazasi: none — holati aniqlanmagan; sold — holati "sotib olgan" yoki yutilgan bitimi bor
  clientStatus: z.enum([...clientStatuses, 'none']).optional(),
  priority: z.enum(priorities).optional(),
  tag: z.string().trim().min(1).optional(),
  sold: z.stringbool().optional(),
});
// FR-06: apply berilmasa — faqat tekshirish, hech narsa saqlanmaydi
export const orgImportQuery = z.object({ apply: z.stringbool().default(false) });

// ---------- Bitim ----------
export const dealListQuery = z.object({
  ownerId: zEmpId.optional(),
  stage: stage.optional(),
  status: z.enum(['open', 'won', 'lost', 'churned']).optional(),
  orgId: zId.optional(),
  productId: zId.optional(),
  // FR-10: manba (tashkilotniki), xarid yo'li, harakatsizlar (R-05); q — tashkilot nomi, STIR, mahsulot
  sourceId: zId.optional(),
  purchaseMethod: z.enum(['direct', 'tender']).optional(),
  stalled: z.stringbool().optional(),
  q: z.string().trim().optional(),
});
export type DealListQuery = z.infer<typeof dealListQuery>;

export const createDealSchema = z.object({
  orgId: zId,
  productId: zId,
  ownerId: zEmpId.optional(),
  expectedAmount: zMoney.optional(),
  note: z.string().optional(),
});
export type CreateDeal = z.infer<typeof createDealSchema>;

export const updateDealSchema = z.object({
  productId: zId.optional(),
  expectedAmount: zMoney.optional(),
  purchaseMethod: z.enum(['direct', 'tender']).nullable().optional(),
});
export type UpdateDeal = z.infer<typeof updateDealSchema>;

export const activitySchema = z.object({
  type: activityType,
  contactId: zId.optional(),
  at: zDateTime.optional(),
  result: zText,
  participants: z.string().optional(),
  nextStep: z.string().optional(),
  nextStepDate: zDate.optional(),
});
export type ActivityInput = z.infer<typeof activitySchema>;

export const pilotSchema = z
  .object({ start: zDate, end: zDate, users: z.number().int().positive(), supportId: zEmpId })
  .refine((p) => p.end >= p.start, { message: 'Tugash sanasi boshlanishdan oldin bo‘lmasin', path: ['end'] });
export type PilotInput = z.infer<typeof pilotSchema>;

export const tenderSchema = z.object({
  platform: zText,
  lot: zText,
  stageId: zId,
  announcedAt: zDate.optional(),
  deadline: zDate.nullable().optional(),
  amount: zMoney.optional(),
});
export type TenderInput = z.infer<typeof tenderSchema>;
// Tender ma'lumotlari (FR-21); bosqich — faqat POST /tenders/:id/stage orqali
export const updateTenderSchema = tenderSchema.omit({ stageId: true }).partial();
export type UpdateTenderInput = z.infer<typeof updateTenderSchema>;

// Fayl bu yerda qabul qilinmaydi — POST /sales/contracts/:id/file orqali yuklanadi
export const contractSchema = z
  .object({
    number: zText,
    signedAt: zDate,
    amount: zMoney,
    start: zDate,
    end: zDate,
    advanceDue: zDate.optional(),
    balanceDue: zDate.optional(),
  })
  .refine((c) => c.end >= c.start, { message: 'Tugash sanasi boshlanishdan oldin bo‘lmasin', path: ['end'] });
export type ContractInput = z.infer<typeof contractSchema>;

// Bosqichni o'zgartirish — kirish shartlari shu so'rov ichida yuboriladi (bitta tranzaksiya)
export const moveStageSchema = z.object({
  to: stage,
  comment: z.string().trim().optional(),
  reasonId: zId.optional(),
  recontactDate: zDate.optional(),
  purchaseMethod: z.enum(['direct', 'tender']).optional(),
  expectedAmount: zMoney.optional(),
  activity: activitySchema.optional(),
  pilot: pilotSchema.optional(),
  tender: tenderSchema.optional(),
  contract: contractSchema.optional(),
});
export type MoveStage = z.infer<typeof moveStageSchema>;

export const transferSchema = z.object({ toOwnerId: zEmpId, reason: z.string().optional() });
export type TransferInput = z.infer<typeof transferSchema>;

export const expenseSchema = z.object({
  pilotId: zId.optional(),
  tenderId: zId.optional(),
  categoryId: zId,
  amount: zMoney,
  at: zDate,
  comment: z.string().trim().optional(),
});
export type ExpenseInput = z.infer<typeof expenseSchema>;

export const attachmentSchema = z.object({ name: zText, size: z.string().optional() });
export type AttachmentInput = z.infer<typeof attachmentSchema>;

// ---------- Pilot / tender / to'lov ----------
export const pilotListQuery = z.object({
  state: z.enum(['planned', 'active', 'overdue', 'finished']).optional(),
  supportId: zEmpId.optional(),
  ownerId: zEmpId.optional(),
});
export const extendPilotSchema = z.object({ to: zDate, reason: zText });
export const closePilotSchema = z.object({ outcome: z.enum(['accepted', 'rejected']), conclusion: zText });
export const clickupSchema = z.object({ title: zText, description: z.string().trim().optional() });
export const clickupStatusSchema = z.object({ status: z.enum(['open', 'in_progress', 'closed']) });
export const moveTenderSchema = z.object({ toStageId: zId, reason: z.string().trim().optional() });

export const paymentListQuery = z.object({
  status: z.enum(['planned', 'awaiting_confirm', 'paid', 'overdue']).optional(),
  ownerId: zEmpId.optional(),
  contractId: zId.optional(),
});
export const markReceivedSchema = z.object({ paidAmount: zMoney, paidAt: zDate });
// FR-25: to'lov muddati qo'lda o'zgartiriladi
export const updatePaymentSchema = z.object({ due: zDate });

export const ownerQuery = z.object({ ownerId: zEmpId.optional() });
// Sotuv paneli (FR-32): mahsulot, xodim; davr — from/to (oy, chorak, yil frontendda sanaga aylanadi)
export const panelQuery = z.object({ ownerId: zEmpId.optional(), productId: zId.optional() });
export const panelPeriodQuery = panelQuery
  .extend({ from: zDate, to: zDate })
  .refine((q) => q.to >= q.from, { message: "Davr oxiri boshidan oldin bo'lmasin", path: ['to'] });
// Hisobotlar (FR-33…FR-36): panel filtrlari + format=xlsx (ekrandagi natija fayl bo'lib); by — plus/minus kesimi
export const reportQuery = panelPeriodQuery.safeExtend({ format: z.enum(['json', 'xlsx']).default('json') });
export const plusMinusQuery = reportQuery.safeExtend({ by: z.enum(PLUS_MINUS_BY).default('product') });
export const auditQuery = z.object({
  dealId: zId.optional(),
  entity: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(500).default(100),
});

// Eslatma qoidasi (FR-38): to'liq holat yuboriladi. Qaysi qoidada nima sozlanishi — RemindersService.updateRule
const ruleDays = z.number({ error: 'Kun — butun son' }).int('Kun — butun son').min(1, "Kun kamida 1 bo'lsin").max(90, 'Kun 90 dan oshmasin');
export const ruleCodeParam = z.enum(RULE_CODES);
export const reminderRuleSchema = z.object({
  enabled: z.boolean(),
  days: z.array(ruleDays).max(2),
  managerAfter: ruleDays.nullable(),
  toOwner: z.boolean(),
  toManager: z.boolean(),
});
export type ReminderRuleInput = z.infer<typeof reminderRuleSchema>;

// ---------- Sales spravochniklari: lid manbalari, rad sabablari, mahsulotlar ----------
const dictName = z
  .string({ error: 'Nomini kiriting' })
  .trim()
  .min(1, 'Nomini kiriting')
  .max(120, 'Nom 120 belgidan oshmasin');
const sortOrderMsg = 'Tartib — 0 yoki musbat butun son';
const dictSortOrder = z.number({ error: sortOrderMsg }).int(sortOrderMsg).min(0, sortOrderMsg).max(2_147_483_647, sortOrderMsg);
const dictIsActive = z.boolean({ error: 'Faollik — true yoki false' });
const priceMsg = 'Narx — 0 yoki musbat butun son';
const basePrice = z
  .number({ error: priceMsg })
  .int(priceMsg)
  .min(0, priceMsg)
  .max(Number.MAX_SAFE_INTEGER, 'Narx juda katta')
  .transform((v) => BigInt(v));
// Bo'sh string → null; berilmasa (PATCH) o'zgarmaydi
const project = z
  .string({ error: 'Loyiha kodi matn bo‘lishi kerak' })
  .trim()
  .max(50, 'Loyiha kodi 50 belgidan oshmasin')
  .nullish()
  .transform((v) => (v === '' ? null : v));

// ?active=true → faqat faollari; berilmasa — hammasi (faolsizlari ham)
export const salesDictListQuery = z.object({ active: z.stringbool({ error: 'active — true yoki false' }).optional() });

const salesDictBase = z.object({ name: dictName, isActive: dictIsActive, sortOrder: dictSortOrder });
export const salesDictCreateSchema = salesDictBase.partial({ isActive: true, sortOrder: true });
export const salesDictUpdateSchema = salesDictBase.partial();
export type SalesDictCreate = z.infer<typeof salesDictCreateSchema>;
export type SalesDictUpdate = z.infer<typeof salesDictUpdateSchema>;

const productBase = z.object({ name: dictName, project, basePrice: basePrice, isActive: dictIsActive, sortOrder: dictSortOrder });
export const productCreateSchema = productBase.partial({ project: true, isActive: true, sortOrder: true });
export const productUpdateSchema = productBase.partial();
export type ProductCreate = z.infer<typeof productCreateSchema>;
export type ProductUpdate = z.infer<typeof productUpdateSchema>;

// Tender bosqichlari (FR-37): tartib serverda — yangi bosqich oxiriga, surish /move bilan
export const tenderStageCreateSchema = z.object({ name: dictName, isActive: dictIsActive.optional() });
export const tenderStageUpdateSchema = z.object({ name: dictName.optional(), isActive: dictIsActive.optional() });
export const tenderStageMoveSchema = z.object({ dir: z.enum(['up', 'down'], { error: "Yo'nalish — up yoki down" }) });
export type TenderStageCreate = z.infer<typeof tenderStageCreateSchema>;
export type TenderStageUpdate = z.infer<typeof tenderStageUpdateSchema>;
