import { z } from 'zod';
import { zDate, zDateTime, zEmpId, zId, zMoney, zText } from '../common/zod.js';

const employeeStatus = z.enum(['probation', 'active', 'on_leave', 'dismissed']);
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
  status: employeeStatus,
  leaveBalance: z.number().int().min(0),
  phone: zText,
  email: z.email(),
  birthDate: zDate.nullable().optional(),
});
export const createEmployeeSchema = employeeBase.extend({
  status: employeeStatus.default('probation'),
  leaveBalance: z.number().int().min(0).default(21),
  salary: zMoney,
  orderNumber: z.string().optional(),
});
export type CreateEmployee = z.infer<typeof createEmployeeSchema>;
export const updateEmployeeSchema = employeeBase.partial();
export type UpdateEmployee = z.infer<typeof updateEmployeeSchema>;
export const salaryChangeSchema = z.object({
  amount: zMoney,
  date: zDate,
  reason: z.enum(['hire', 'raise', 'probation_end', 'other']),
  orderNumber: z.string().optional(),
});
export const dismissSchema = z.object({ date: zDate, reason: zText });

// ---------- Rekrutment ----------
export const vacancyListQuery = z.object({ status: z.enum(['requested', 'open', 'paused', 'closed']).optional(), departmentId: zId.optional() });
export const createVacancySchema = z.object({
  title: zText,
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
export type CreateVacancy = z.infer<typeof createVacancySchema>;
export const updateVacancySchema = createVacancySchema.partial();
export const vacancyStatusSchema = z.object({ status: z.enum(['open', 'paused', 'closed']) });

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
export const updateCandidateSchema = createCandidateSchema.omit({ vacancyId: true, sourceId: true }).extend({ isReserve: z.boolean() }).partial();

export const createApplicationSchema = z.object({ candidateId: zId, vacancyId: zId, sourceId: zId.optional() });
export const applicationStatusSchema = z.object({
  status: z.enum(['new', 'scored', 'shortlisted', 'interview', 'offer', 'hired', 'reserve']),
  rejectReason: z.string().optional(),
  score: z.number().int().min(0).max(100).optional(),
  summary: z.string().optional(),
});
export const createInterviewSchema = z.object({ at: zDateTime, format: zText, participantIds: z.array(zEmpId).min(1) });
export const updateInterviewSchema = z.object({ at: zDateTime, result: z.string(), rating: z.number().int().min(1).max(5) }).partial();

// ---------- Hodisalar / buyruqlar / hisobotlar ----------
const eventStatus = z.enum(['draft', 'submitted', 'approved_l1', 'approved_l2', 'order_pending', 'active', 'report_due', 'closed', 'rejected', 'cancelled']);
const orderType = z.enum(['hire', 'dismiss', 'salary', 'training', 'trip', 'vacation', 'day_off', 'other']);

export const eventListQuery = z.object({
  employeeId: zEmpId.optional(),
  type: eventType.optional(),
  // Bir nechta holat vergul bilan: ?status=submitted,approved_l1
  status: z
    .string()
    .transform((s) => s.split(',').map((x) => x.trim()).filter(Boolean))
    .pipe(z.array(eventStatus))
    .optional(),
  from: zDate.optional(),
  to: zDate.optional(),
});
export const createEventSchema = z
  .object({
    employeeId: zEmpId,
    type: eventType,
    start: zDate,
    end: zDate,
    days: z.number().int().positive().optional(),
    place: z.string().optional(),
    purpose: z.string().optional(),
    organizer: z.string().optional(),
    cost: zMoney.optional(),
  })
  .refine((e) => e.end >= e.start, { message: 'Tugash sanasi boshlanishdan oldin bo‘lmasin', path: ['end'] });
export type CreateEvent = z.infer<typeof createEventSchema>;
export const rejectSchema = z.object({ reason: zText });

export const orderListQuery = z.object({ status: z.enum(['draft', 'reviewed', 'signed', 'cancelled']).optional(), type: orderType.optional(), employeeId: zEmpId.optional() });
export const createOrderSchema = z.object({
  type: orderType,
  employeeId: zEmpId,
  date: zDate,
  eventId: zId.optional(),
  number: z.string().optional(),
});
export const cancelOrderSchema = z.object({ replacedBy: z.string().optional() });

export const reportListQuery = z.object({ status: z.enum(['due', 'submitted', 'accepted', 'returned']).optional(), employeeId: zEmpId.optional() });
export const submitReportSchema = z.object({ text: zText, files: z.array(zText).default([]) });

// ---------- Signal / cheklist / davomat / tabel ----------
export const signalListQuery = z.object({ open: z.stringbool().optional(), employeeId: zEmpId.optional() });
export const closeSignalSchema = z.object({ note: z.string().optional() });
export const checklistListQuery = z.object({ kind: z.enum(['onboarding', 'offboarding']).optional(), status: z.enum(['in_progress', 'done']).optional() });
export const createChecklistSchema = z.object({
  employeeId: zEmpId,
  kind: z.enum(['onboarding', 'offboarding']),
  lastDay: zDate.optional(),
  reason: z.string().optional(),
  items: z.array(z.object({ title: zText, owner: zText, due: zDate.optional() })).min(1),
});
export const checklistItemSchema = z.object({ done: z.boolean() });
export const attendanceQuery = z.object({ month, employeeId: zEmpId.optional() });
export const timesheetStatusSchema = z.object({ status: z.enum(['draft', 'closed', 'sent', 'confirmed', 'returned']) });
export const monthParam = month;
export const sourceSchema = z.object({ name: zText });
