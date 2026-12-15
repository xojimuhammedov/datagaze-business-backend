import { z } from 'zod';
import { zDate, zDateTime, zEmpId, zId, zMoney, zText } from '../common/zod.js';
import { HHMM } from './attendance.js';

const employeeStatus = z.enum(['probation', 'active', 'on_leave', 'dismissed', 'pending_hire', 'hire_cancelled']);
// Qo'lda faqat yaratishda: qolgani buyruq, "Sinovdan o'tdi" va cron orqali o'zgaradi (ADR-0002)
const manualStatus = z.enum(['probation', 'active']);
const eventType = z.enum(['training', 'trip', 'day_off', 'sick', 'vacation']);
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Oy formati: YYYY-MM');

// ---------- Tuzilma ----------
export const departmentSchema = z.object({ name: zText, headId: zEmpId.nullable().optional(), isActive: z.boolean().optional() });
export const updateDepartmentSchema = departmentSchema.partial();
export const positionSchema = z.object({ name: zText, departmentId: zId, isActive: z.boolean().optional() });
export const updatePositionSchema = positionSchema.partial();
export const positionListQuery = z.object({ departmentId: zId.optional(), active: z.stringbool().optional() });
export const departmentListQuery = z.object({ active: z.stringbool().optional() });

// ---------- Xodimlar ----------
export const employeeListQuery = z.object({
  departmentId: zId.optional(),
  roleId: zId.optional(),
  status: employeeStatus.optional(),
  q: z.string().optional(),
});
// Asos — default'siz: Zod 4 .partial() ichida ham default qo'llaydi, PATCH qiymatlarni qayta yozmasligi uchun
const employeeBase = z.object({
  fullName: zText,
  departmentId: zId,
  positionId: zId,
  managerId: zEmpId.nullable().optional(),
  roleId: zId.nullable().optional(),
  hiredAt: zDate,
  probationEnd: zDate.nullable().optional(),
  leaveBalance: z.number().int().min(0),
  phone: zText,
  email: z.email(),
  birthDate: zDate.nullable().optional(),
});
export const createEmployeeSchema = employeeBase.extend({
  status: manualStatus.default('probation'),
  leaveBalance: z.number().int().min(0).default(21),
  salary: zMoney.optional(), // faqat salary: 'edit' bilan yoziladi
  orderNumber: z.string().optional(),
});
export type CreateEmployee = z.infer<typeof createEmployeeSchema>;
export const updateEmployeeSchema = employeeBase.partial();
export type UpdateEmployee = z.infer<typeof updateEmployeeSchema>;
export const salaryChangeSchema = z.object({
  amount: zMoney,
  date: zDate,
  reason: z.enum(['hire', 'raise', 'other']), // probation_end — faqat "Sinovdan o'tdi" orqali
  orderNumber: z.string().optional(),
  note: z.string().trim().max(500).optional(),
});
// "Sinovdan o'tdi" (Q20, Q33): yangi maosh ixtiyoriy, kiritilsa izoh majburiy
export const probationPassSchema = z
  .object({ salary: zMoney.optional(), note: z.string().trim().max(500).optional() })
  .refine((v) => v.salary === undefined || !!v.note, { message: "Maosh o'zgarsa izoh majburiy", path: ['note'] });
export const dismissSchema = z.object({ date: zDate, reason: zText });

// ---------- Rekrutment ----------
export const vacancyListQuery = z.object({
  status: z.enum(['requested', 'open', 'paused', 'closed']).optional(),
  departmentId: zId.optional(),
  from: zDate.optional(), // openedAt >= from
  to: zDate.optional(), // openedAt <= to
});
const salaryRange = (v: { salaryMin?: bigint; salaryMax?: bigint }) => v.salaryMin == null || v.salaryMax == null || v.salaryMin <= v.salaryMax;
const salaryRangeError = { message: 'Maosh min max dan katta bo‘lmasin', path: ['salaryMax'] };
const vacancyBase = z.object({
  title: zText.optional(), // berilmasa — lavozim nomi
  departmentId: zId,
  positionId: zId,
  threshold: z.number().int().min(0).max(100).default(70),
  salaryMin: zMoney.optional(),
  salaryMax: zMoney.optional(),
  mustHave: z.array(zText).default([]),
  niceToHave: z.array(zText).default([]),
  experience: z.number().int().min(0).default(0),
  lang: z.string().optional(),
  postText: z.string().optional(),
  reason: z.string().optional(),
});
export const createVacancySchema = vacancyBase.refine(salaryRange, salaryRangeError);
export type CreateVacancy = z.infer<typeof createVacancySchema>;
// PATCH: default'lar qo'llanmasligi uchun asos default'siz
export const updateVacancySchema = vacancyBase
  .extend({
    title: zText,
    threshold: z.number().int().min(0).max(100),
    mustHave: z.array(zText),
    niceToHave: z.array(zText),
    experience: z.number().int().min(0),
  })
  .partial()
  .refine(salaryRange, salaryRangeError);
export const vacancyStatusSchema = z.object({
  status: z.enum(['open', 'paused', 'closed']),
  note: z.string().trim().max(1000).optional(), // requested → closed bo'lganda majburiy
});

export const candidateListQuery = z.object({ q: z.string().optional(), reserve: z.stringbool().optional() });
export const createCandidateSchema = z.object({
  fullName: zText,
  phone: z.string().optional(),
  email: z.email().optional(),
  telegram: z.string().optional(),
  city: z.string().optional(),
  experience: z.number().int().min(0).default(0),
  skills: z.array(zText).default([]),
  languages: z.string().optional(),
  lastCompany: z.string().optional(),
  expectedSalary: zMoney.optional(),
  resumeFile: z.string().optional(),
  // Ixtiyoriy: darhol vakansiyaga ariza
  vacancyId: zId.optional(),
  sourceId: zId.optional(),
});
export type CreateCandidate = z.infer<typeof createCandidateSchema>;
// Kiruvchi xabardan nomzod (Q32)
export const inboxCandidateSchema = createCandidateSchema;
export const updateCandidateSchema = createCandidateSchema.omit({ vacancyId: true, sourceId: true }).extend({ isReserve: z.boolean() }).partial();

export const createApplicationSchema = z.object({ candidateId: zId, vacancyId: zId, sourceId: zId.optional() });
export const applicationStatusSchema = z.object({
  status: z.enum(['new', 'scored', 'shortlisted', 'interview', 'offer', 'hired', 'reserve']),
  rejectReason: z.string().trim().optional(), // faol RejectReason.name
  rejectComment: z.string().max(1000).optional(),
  score: z.number().int().min(0).max(100).optional(),
  summary: z.string().optional(),
});
// "Ishga olindi" (Q10): bo'lim va lavozim vakansiyadan; kontaktlar nomzoddan oldindan to'ldiriladi; maosh — faqat salary: 'edit'
export const hireSchema = z
  .object({
    startDate: zDate,
    probationEnd: zDate.nullable().optional(),
    salary: zMoney.optional(),
    phone: zText,
    email: z.email(),
  })
  .refine((v) => !v.probationEnd || v.probationEnd >= v.startDate, { message: 'Sinov muddati boshlash sanasidan keyin tugashi kerak', path: ['probationEnd'] });
// Kun — Toshkent vaqti bo'yicha (YYYY-MM-DD)
export const interviewListQuery = z.object({ date: zDate });
export const createInterviewSchema = z.object({ at: zDateTime, format: zText, participantIds: z.array(zEmpId).min(1) });
export const updateInterviewSchema = z.object({ at: zDateTime, result: z.string(), rating: z.number().int().min(1).max(5) }).partial();

// ---------- Hodisalar / buyruqlar / hisobotlar ----------
const eventStatus = z.enum(['draft', 'submitted', 'approved_l1', 'order_pending', 'active', 'report_due', 'closed', 'rejected', 'cancelled']);
const orderType = z.enum(['hire', 'dismiss', 'salary', 'training', 'trip', 'vacation', 'day_off', 'other']);

export const eventListQuery = z.object({
  employeeId: zEmpId.optional(),
  departmentId: zId.optional(),
  type: eventType.optional(),
  // Bir nechta holat vergul bilan: ?status=submitted,approved_l1
  status: z
    .string()
    .transform((s) => s.split(',').map((x) => x.trim()).filter(Boolean))
    .pipe(z.array(eventStatus))
    .optional(),
  from: zDate.optional(),
  to: zDate.optional(),
  pendingMine: z.stringbool().optional(), // faqat actor hozir tasdiqlashi kerak bo'lganlar
});
const endAfterStart = (e: { start?: Date; end?: Date }) => !e.start || !e.end || e.end >= e.start;
const endAfterStartError = { message: 'Tugash sanasi boshlanishdan oldin bo‘lmasin', path: ['end'] };
const eventFields = z.object({
  start: zDate,
  end: zDate.optional(), // day_off / sick uchun ixtiyoriy → end = start
  title: z.string().trim().optional(),
  place: z.string().trim().optional(),
  purpose: z.string().trim().optional(),
  organizer: z.string().trim().optional(),
  cost: zMoney.optional(),
});
export const createEventSchema = eventFields
  .extend({
    employeeId: zEmpId,
    type: eventType,
    draft: z.boolean().default(false), // "Qoralama saqlash" → status = draft
  })
  .refine(endAfterStart, endAfterStartError);
export type CreateEvent = z.infer<typeof createEventSchema>;
export const updateEventSchema = eventFields.partial().refine(endAfterStart, endAfterStartError);
export type UpdateEvent = z.infer<typeof updateEventSchema>;
export const rejectSchema = z.object({ reason: zText });

// ---------- Rad sabablari ----------
export const rejectReasonListQuery = z.object({ active: z.stringbool().optional() });
const rejectReasonBase = z.object({
  name: zText.max(120),
  isActive: z.boolean(),
  sortOrder: z.number().int().min(0),
});
export const rejectReasonSchema = rejectReasonBase.partial({ isActive: true, sortOrder: true });
export const updateRejectReasonSchema = rejectReasonBase.partial();

// ---------- Hodisa turlari ----------
const approverKind = z.enum(['head', 'hr', 'ceo']);
export const eventTypeListQuery = z.object({ active: z.stringbool().optional() });
export const eventTypeParam = eventType;
export const updateEventTypeSchema = z
  .object({
    name: zText,
    code: zText.max(3),
    color: zText,
    l1Approver: approverKind,
    l2Approver: z.literal('ceo').nullable(), // 2-tasdiq faqat Rahbar (CEO) yoki yo'q
    orderRequired: z.boolean(),
    reportDays: z.number().int().min(1).max(60).nullable(),
    docsNote: z.string().nullable(),
    docsRequired: z.boolean(),
    allowBackdate: z.boolean(),
    isActive: z.boolean(),
  })
  .partial();

export const orderListQuery = z.object({ status: z.enum(['draft', 'reviewed', 'signed', 'cancelled']).optional(), type: orderType.optional(), employeeId: zEmpId.optional() });
export const createOrderSchema = z.object({
  type: orderType,
  employeeId: zEmpId,
  date: zDate,
  eventId: zId.optional(),
  number: z.string().optional(),
});
export const cancelOrderSchema = z.object({ replacedBy: z.string().optional() });
export const updateOrderSchema = z.object({ text: zText });

export const reportListQuery = z.object({ status: z.enum(['due', 'submitted', 'accepted', 'returned']).optional(), employeeId: zEmpId.optional() });
export const submitReportSchema = z.object({ text: zText }); // fayllar — POST /hr/reports/:id/files

// ---------- Signal / cheklist / davomat / tabel ----------
export const signalListQuery = z.object({ open: z.stringbool().optional(), employeeId: zEmpId.optional() });
export const closeSignalSchema = z.object({ note: z.string().optional() });
export const checklistListQuery = z.object({ kind: z.enum(['onboarding', 'offboarding']).optional(), status: z.enum(['in_progress', 'done', 'cancelled']).optional() });
export const createChecklistSchema = z.object({
  employeeId: zEmpId,
  kind: z.enum(['onboarding', 'offboarding']),
  lastDay: zDate.optional(),
  reason: z.string().optional(),
  items: z.array(z.object({ title: zText, owner: zText, due: zDate.optional() })).min(1),
});
export const checklistItemSchema = z.object({ done: z.boolean() });
export const attendanceQuery = z.object({ month, employeeId: zEmpId.optional() });

// ---------- Davomat, ish vaqti, bayramlar (Q5, Q13, Q14) ----------
const hhmm = z.string().regex(HHMM, 'Vaqt formati: HH:MM');
const attendanceRecord = z
  .object({
    employeeId: zEmpId,
    date: z.iso.date(),
    checkIn: hhmm.nullable().default(null),
    checkOut: hhmm.nullable().default(null),
    absent: z.boolean().default(false),
  })
  .refine((r) => !r.absent || (!r.checkIn && !r.checkOut), { message: 'Kelmagan kunda kelish/ketish vaqti bo\'lmaydi', path: ['absent'] })
  .refine((r) => !r.checkIn || !r.checkOut || r.checkIn < r.checkOut, { message: 'Ketish vaqti kelishdan keyin bo\'lishi kerak', path: ['checkOut'] });
// Bo'sh yozuv (vaqtlarsiz va absent=false) — o'sha kun davomati o'chiriladi
export const saveAttendanceSchema = z.object({ records: z.array(attendanceRecord).min(1).max(500) });

export const workTimeSchema = z
  .object({
    start: hhmm,
    end: hhmm,
    weekendDays: z.array(z.number().int().min(0).max(6)).max(6).refine((d) => new Set(d).size === d.length, 'Kunlar takrorlanmasin'),
  })
  .partial();

export const holidayListQuery = z.object({ year: z.coerce.number().int().min(2000).max(2100).optional() });
export const holidaySchema = z.object({ date: zDate, name: zText });
export const timesheetStatusSchema = z.object({ status: z.enum(['draft', 'closed', 'sent', 'confirmed', 'returned']) });
export const monthParam = month;
export const sourceSchema = z.object({ name: zText });
