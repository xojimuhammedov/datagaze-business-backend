import { z } from 'zod';
import { zDate, zDateTime, zId, zMoney, zText, zEmpId } from '../common/zod.js';

const activityType = z.enum(['call', 'letter', 'meeting', 'note']);
const stage = z.enum(['lead', 'contact', 'presentation', 'pilot', 'purchase', 'tender', 'contract', 'active', 'renewal', 'lost']);

// ---------- Tashkilot / kontakt ----------
export const createOrgSchema = z.object({
  name: zText,
  inn: z.string().regex(/^\d{9}$/, 'INN 9 xonali raqam'),
  industry: zText,
  region: zText,
  address: z.string().optional(),
  phone: z.string().optional(),
  email: z.email().optional(),
  website: z.string().optional(),
  sourceId: zId.optional(),
  note: z.string().optional(),
});
export const updateOrgSchema = createOrgSchema.partial();
export type CreateOrg = z.infer<typeof createOrgSchema>;
export type UpdateOrg = z.infer<typeof updateOrgSchema>;

export const createContactSchema = z.object({
  fullName: zText,
  position: z.string().optional(),
  phone: z.string().optional(),
  email: z.email().optional(),
  isDecisionMaker: z.boolean().default(false),
});
export const updateContactSchema = createContactSchema.partial();
export type CreateContact = z.infer<typeof createContactSchema>;
export type UpdateContact = z.infer<typeof updateContactSchema>;

export const orgListQuery = z.object({
  q: z.string().optional(),
  industry: z.string().optional(),
  region: z.string().optional(),
});

// ---------- Bitim ----------
export const dealListQuery = z.object({
  ownerId: zEmpId.optional(),
  stage: stage.optional(),
  status: z.enum(['open', 'won', 'lost', 'churned']).optional(),
  orgId: zId.optional(),
  productId: zId.optional(),
  q: z.string().optional(),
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

export const contractSchema = z.object({
  number: zText,
  signedAt: zDate,
  amount: zMoney,
  start: zDate,
  end: zDate,
  file: z.string().optional(),
  advanceDue: zDate.optional(),
  balanceDue: zDate.optional(),
});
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
  comment: z.string().optional(),
  file: z.string().optional(),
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
export const clickupSchema = z.object({ title: zText });
export const moveTenderSchema = z.object({ toStageId: zId, reason: z.string().trim().optional() });

export const paymentListQuery = z.object({
  status: z.enum(['planned', 'awaiting_confirm', 'paid', 'overdue']).optional(),
  ownerId: zEmpId.optional(),
  contractId: zId.optional(),
});
export const markReceivedSchema = z.object({ paidAmount: zMoney, paidAt: zDate });

export const ownerQuery = z.object({ ownerId: zEmpId.optional() });
export const auditQuery = z.object({
  dealId: zId.optional(),
  entity: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(500).default(100),
});

// ---------- Spravochniklar ----------
export const dictKind = z.enum(['lead-sources', 'lost-reasons', 'expense-categories']);
export const dictItemSchema = z.object({ name: zText });
export const productSchema = z.object({
  name: zText,
  project: zText,
  basePrice: zMoney,
  isActive: z.boolean().default(true),
});
export const updateProductSchema = productSchema.partial();
export const tenderStageSchema = z.object({ name: zText, order: z.number().int().positive() });
