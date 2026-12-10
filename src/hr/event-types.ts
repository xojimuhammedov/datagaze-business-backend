// Hodisa turlari boshlang'ich sozlamalari — faqat seed uchun (migratsiyada ham shu qiymatlar).
// Ish vaqtida sozlamalar EventTypeConfig jadvalidan o'qiladi (EventsService.typeConfig).
import type { ApproverKind, EventType } from '../generated/prisma/enums.js';

export interface EventTypeDefaults {
  name: string;
  code: string;
  color: string;
  l1Approver: ApproverKind;
  l2Approver: ApproverKind | null;
  orderRequired: boolean;
  reportDays: number | null;
  docsNote: string | null;
  docsRequired: boolean;
  allowBackdate: boolean;
}

export const EVENT_FLOW: Record<EventType, EventTypeDefaults> = {
  training: { name: 'Trening', code: 'T', color: 'blue', l1Approver: 'head', l2Approver: 'ceo', orderRequired: true, reportDays: 5, docsNote: 'Sertifikat (ixtiyoriy)', docsRequired: false, allowBackdate: false },
  trip: { name: 'Xizmat safari', code: 'S', color: 'violet', l1Approver: 'head', l2Approver: 'ceo', orderRequired: true, reportDays: 3, docsNote: 'Chiptalar, cheklar', docsRequired: false, allowBackdate: false },
  day_off: { name: 'Dam olish (otgul)', code: 'D', color: 'cyan', l1Approver: 'head', l2Approver: null, orderRequired: false, reportDays: null, docsNote: null, docsRequired: false, allowBackdate: false },
  sick: { name: 'Kasallik', code: 'K', color: 'red', l1Approver: 'hr', l2Approver: null, orderRequired: false, reportDays: null, docsNote: 'Kasallik varaqasi (majburiy)', docsRequired: true, allowBackdate: true },
  vacation: { name: "Mehnat ta'tili", code: 'O', color: 'green', l1Approver: 'head', l2Approver: 'ceo', orderRequired: true, reportDays: null, docsNote: null, docsRequired: false, allowBackdate: false },
};
