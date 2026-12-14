// Hodisa workflow: kim nima qila oladi va amaldan keyin hodisa qaysi holatga o'tadi.
// Bazaga murojaat qilmaydi — EventsService yuklaydi, shu modulni chaqiradi va natijani saqlaydi.
// Qarorlar: .scratch/event-workflow/spec.md, docs/adr/0001-hodisa-tasdiqlovchisi-tur-va-rol.md
import type { ActorAccess } from '../common/access.js';
import type { ApproverKind, EventStatus, EventType } from '../generated/prisma/enums.js';

// Buyruq yaratiladigan hodisa turlari (OrderType enumida bor). sick uchun buyruq turi yo'q.
export const ORDER_EVENT_TYPES: readonly EventType[] = ['training', 'trip', 'vacation', 'day_off'];

export const FINAL_STATUSES: readonly EventStatus[] = ['closed', 'rejected', 'cancelled'];

export type Stage = 1 | 2;
export type Actor = Pick<ActorAccess, 'id' | 'departmentId' | 'can' | 'scope'>;

export interface WorkflowEvent {
  status: EventStatus;
  type: EventType;
  employeeId: string; // Hodisa egasi
  employeeDeptId: string;
  createdById: string | null; // Yaratuvchi
  approvedL1ById: string | null;
}

export interface WorkflowConfig {
  l1Approver: ApproverKind;
  l2Approver: ApproverKind | null;
  orderRequired: boolean;
  allowBackdate: boolean;
}

export interface EventActions {
  canSee: boolean;
  canEdit: boolean;
  canSubmit: boolean;
  canCancel: boolean;
  canExtend: boolean;
  canApprove: boolean;
  canReject: boolean;
}

const isOwner = (a: Actor, e: Pick<WorkflowEvent, 'employeeId'>) => a.id === e.employeeId;
const isOwnerOrCreator = (a: Actor, e: Pick<WorkflowEvent, 'employeeId' | 'createdById'>) => isOwner(a, e) || (!!e.createdById && a.id === e.createdById);
const isAdmin = (a: Actor) => a.can.admin === 'all';

// ---------- Ko'rish doirasi ----------

// Xodimning hodisalari actor doirasidami (yaratishda ham shu tekshiriladi)
export function inScope(a: Actor, e: Pick<WorkflowEvent, 'employeeId' | 'employeeDeptId'>): boolean {
  if (isOwner(a, e)) return true;
  if (a.can.ownEventsOnly) return false;
  return a.scope === 'dept' ? e.employeeDeptId === a.departmentId : true;
}

// Yaratuvchi o'zi kiritgan hodisani doim ko'radi (Q3)
export const canSee = (a: Actor, e: Pick<WorkflowEvent, 'employeeId' | 'employeeDeptId' | 'createdById'>) =>
  inScope(a, e) || (!!e.createdById && e.createdById === a.id);

// Ro'yxat uchun Prisma filtri — canSee bilan bir xil qoida
export function scopeWhere(a: Actor) {
  const mine = [{ employeeId: a.id }, { createdById: a.id }];
  if (a.can.ownEventsOnly) return { OR: mine };
  if (a.scope === 'dept') return { OR: [...mine, { employee: { departmentId: a.departmentId } }] };
  return {};
}

// ---------- Tasdiqlovchi jadvali (ADR-0001) ----------

// Actor shu hodisa uchun bosqichni bera oladimi — holatga bog'liq emas. Hodisa egasi hech qachon (Q11: yaratuvchi bera oladi).
export function fillsStage(a: Actor, e: Pick<WorkflowEvent, 'employeeId' | 'employeeDeptId'>, kind: ApproverKind, stage: Stage): boolean {
  if (isOwner(a, e)) return false;
  const l1 = a.can.approveL1;
  const l2 = !!a.can.approveL2;
  if (stage === 2) return kind === 'ceo' && l2;
  if (l1 === 'all') return true; // Zaxira tasdiqlovchi (Q8)
  if (kind === 'head') return l1 === 'dept' && a.departmentId === e.employeeDeptId;
  if (kind === 'hr') return l1 === 'hr';
  return l2; // 1-tasdiq turi Rahbar
}

// 2-tasdiq faqat Rahbar. Tur sozlamasidan 2-tasdiq olib tashlangan bo'lsa ham, approved_l1 da turgan hodisalarni Rahbar yakunlaydi.
export const stageKind = (cfg: Pick<WorkflowConfig, 'l1Approver' | 'l2Approver'>, stage: Stage): ApproverKind =>
  stage === 1 ? cfg.l1Approver : (cfg.l2Approver ?? 'ceo');

// Hodisa qaysi bosqich tasdig'ini kutmoqda
export function pendingStage(status: EventStatus): Stage | null {
  if (status === 'submitted') return 1;
  if (status === 'approved_l1') return 2;
  return null;
}

// ---------- Amallar ----------

export function actions(a: Actor, e: WorkflowEvent, cfg: WorkflowConfig): EventActions {
  const own = isOwnerOrCreator(a, e);
  const stage = pendingStage(e.status);
  const decide = !!stage && fillsStage(a, e, stageKind(cfg, stage), stage);
  const canEdit = own && (e.status === 'draft' || (e.status === 'submitted' && !e.approvedL1ById));
  const extendable = cfg.allowBackdate && (e.status === 'active' || e.status === 'submitted' || e.status === 'approved_l1');
  return {
    canSee: canSee(a, e),
    canEdit,
    canSubmit: own && e.status === 'draft',
    // Egasi/yaratuvchi — faqat draft/submitted; keyingi bosqichlarda — faqat Admin (Q14)
    canCancel: !FINAL_STATUSES.includes(e.status) && (isAdmin(a) || (own && (e.status === 'draft' || e.status === 'submitted'))),
    // Kasallik: faqat tugash sanasi — egasi, yaratuvchi yoki 1-tasdiq bera oladigan kishi (Q4, Q10)
    canExtend: extendable && (own || fillsStage(a, e, cfg.l1Approver, 1)),
    canApprove: decide,
    canReject: decide, // qoralama rad etilmaydi (Q12)
  };
}

// ---------- O'tishlar ----------

export interface Advance {
  status: Extract<EventStatus, 'submitted' | 'approved_l1' | 'order_pending' | 'active'>;
  skipped: Stage[]; // egasidan boshqa hech kim bera olmagani uchun o'tkazilgan bosqichlar (Q13)
  createOrder: boolean;
  activate: boolean;
}

// `done` bosqich tugagandan keyingi holat (0 — endi yuborildi). hasApprover(stage): egasidan boshqa tasdiqlovchi bormi.
export function advance(done: 0 | Stage, type: EventType, cfg: WorkflowConfig, hasApprover: (stage: Stage) => boolean): Advance {
  const stages: Stage[] = cfg.l2Approver ? [1, 2] : [1];
  const skipped: Stage[] = [];
  for (const s of stages) {
    if (s <= done) continue;
    if (hasApprover(s)) return { status: s === 1 ? 'submitted' : 'approved_l1', skipped, createOrder: false, activate: false };
    skipped.push(s);
  }
  const order = cfg.orderRequired && ORDER_EVENT_TYPES.includes(type);
  return { status: order ? 'order_pending' : 'active', skipped, createOrder: order, activate: !order };
}

// Bekor qilish effektlari: imzolanmagan buyruq bekor bo'ladi, faol ta'til kunlari qaytadi
export function cancelEffects(e: Pick<WorkflowEvent, 'type' | 'status'>, orderStatus: string | null) {
  return {
    cancelOrder: orderStatus === 'draft' || orderStatus === 'reviewed',
    refundLeave: e.type === 'vacation' && (e.status === 'active' || e.status === 'report_due'),
  };
}

// ---------- Hodisa hisoboti (spec Q23) ----------

export interface ReportRow {
  employeeId: string;
  employeeDeptId: string;
  status: 'due' | 'submitted' | 'accepted' | 'returned';
  eventCreatedById: string | null;
}

export interface ReportActions {
  canSubmit: boolean; // matn va fayllar — egasi yoki hodisa yaratuvchisi, due/returned holatida
  canReview: boolean; // qabul qilish / qaytarish — reviewReport, o'z doirasida; muallif (egasi yoki yaratuvchi) emas
}

export function reportActions(a: Actor, r: ReportRow): ReportActions {
  const author = a.id === r.employeeId || (!!r.eventCreatedById && a.id === r.eventCreatedById);
  const deptOk = a.scope !== 'dept' || r.employeeDeptId === a.departmentId;
  return {
    canSubmit: author && (r.status === 'due' || r.status === 'returned'),
    canReview: !!a.can.reviewReport && r.status === 'submitted' && !author && deptOk,
  };
}
