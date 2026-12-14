import type { ApplicationStatus } from '../generated/prisma/enums.js';

// Vakansiyaga ariza holat o'tishlari (spec "Ariza holat o'tishlari", Q24) — sof funksiyalar, DB'siz test qilinadi.
// interview — faqat suhbat yaratilganda, hired — faqat "Ishga olindi" orqali, hired → offer — ishga qabul buyrug'i bekor qilinsa
const OPEN: readonly ApplicationStatus[] = ['new', 'scored', 'shortlisted', 'interview', 'offer'];

// POST /applications/:id/status orqali ruxsat etilgan qo'lda o'tishlar
const MANUAL: Record<ApplicationStatus, readonly ApplicationStatus[]> = {
  new: ['scored', 'reserve'],
  scored: ['shortlisted', 'reserve'],
  shortlisted: ['reserve'],
  interview: ['offer', 'reserve'],
  offer: ['reserve'],
  hired: [],
  reserve: ['shortlisted'],
};

export const manualNext = (from: ApplicationStatus): readonly ApplicationStatus[] => MANUAL[from];
export const canMove = (from: ApplicationStatus, to: ApplicationStatus) => MANUAL[from].includes(to);
// Suhbat: shortlisted → interview, interview da qo'shimcha suhbat
export const canInterview = (s: ApplicationStatus) => s === 'shortlisted' || s === 'interview';
export const canHire = (s: ApplicationStatus) => s === 'offer';
export const isOpen = (s: ApplicationStatus) => OPEN.includes(s);

// Nomzod rezervda: ochiq yoki ishga olingan arizasi yo'q, kamida bittasi rezervda
export const candidateInReserve = (statuses: readonly ApplicationStatus[]) =>
  statuses.includes('reserve') && !statuses.some((s) => isOpen(s) || s === 'hired');

// Amal belgilari — frontend tugmalarni shundan quradi (candidate: 'full' bo'lmasa hammasi bo'sh/false)
export interface ApplicationActions {
  next: ApplicationStatus[];
  canInterview: boolean;
  canHire: boolean;
}

export function applicationActions(editor: boolean, s: ApplicationStatus): ApplicationActions {
  if (!editor) return { next: [], canInterview: false, canHire: false };
  return { next: [...MANUAL[s]], canInterview: canInterview(s), canHire: canHire(s) };
}
