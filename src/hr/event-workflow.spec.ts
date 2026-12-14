import { actions, advance, type Actor, cancelEffects, canSee, fillsStage, reportActions, type ReportRow, scopeWhere, type WorkflowConfig, type WorkflowEvent } from './event-workflow.js';

// Rollar seed'dagidek: Rahbar (CEO), Bo'lim boshlig'i, HR mas'ul, Admin, oddiy xodim
const actor = (id: string, can: Actor['can'] = {}, over: Partial<Actor> = {}): Actor => ({ id, departmentId: 'd1', can, scope: 'all', ...over });
const ceo = actor('ceo', { approveL1: 'all', approveL2: true });
const head = actor('head', { approveL1: 'dept' }, { scope: 'dept' });
const otherHead = actor('head2', { approveL1: 'dept' }, { departmentId: 'd2', scope: 'dept' });
const hr = actor('hr', { approveL1: 'hr' });
const admin = actor('admin', { approveL1: 'all', admin: 'all' });
const staff = actor('emp', { ownEventsOnly: true });

const ev = (over: Partial<WorkflowEvent> = {}): WorkflowEvent => ({
  status: 'submitted',
  type: 'vacation',
  employeeId: 'emp',
  employeeDeptId: 'd1',
  createdById: 'emp',
  approvedL1ById: null,
  ...over,
});
const vacation: WorkflowConfig = { l1Approver: 'head', l2Approver: 'ceo', orderRequired: true, allowBackdate: false };
const sick: WorkflowConfig = { l1Approver: 'hr', l2Approver: null, orderRequired: false, allowBackdate: true };
const dayOff: WorkflowConfig = { l1Approver: 'head', l2Approver: null, orderRequired: false, allowBackdate: false };

describe('tasdiqlovchi jadvali (ADR-0001)', () => {
  it("Bo'lim boshlig'i turi: o'z bo'limi boshlig'i yoki zaxira; HR va boshqa bo'lim boshlig'i — yo'q", () => {
    expect(fillsStage(head, ev(), 'head', 1)).toBe(true);
    expect(fillsStage(otherHead, ev(), 'head', 1)).toBe(false);
    expect(fillsStage(hr, ev(), 'head', 1)).toBe(false);
    expect(fillsStage(admin, ev(), 'head', 1)).toBe(true);
  });

  it("HR turi: HR tasdiqlovchisi istalgan turda, bo'lim boshlig'i — yo'q", () => {
    expect(fillsStage(hr, ev({ type: 'training' }), 'hr', 1)).toBe(true);
    expect(fillsStage(head, ev({ type: 'sick' }), 'hr', 1)).toBe(false);
    expect(fillsStage(ceo, ev({ type: 'sick' }), 'hr', 1)).toBe(true); // zaxira
  });

  it("Rahbar turi: 1-tasdiqda approveL2 yoki zaxira, 2-tasdiqda faqat approveL2", () => {
    expect(fillsStage(actor('x', { approveL2: true }), ev(), 'ceo', 1)).toBe(true);
    expect(fillsStage(admin, ev(), 'ceo', 1)).toBe(true);
    expect(fillsStage(ceo, ev(), 'ceo', 2)).toBe(true);
    expect(fillsStage(admin, ev(), 'ceo', 2)).toBe(false); // zaxira 2-tasdiqqa tegishli emas
    expect(fillsStage(ceo, ev(), 'head', 2)).toBe(false); // 2-tasdiq faqat Rahbar turi
  });

  it("hodisa egasi o'z hodisasini hech qaysi bosqichda bera olmaydi", () => {
    const own = ev({ employeeId: 'ceo', createdById: 'ceo' });
    expect(fillsStage(ceo, own, 'head', 1)).toBe(false);
    expect(fillsStage(ceo, own, 'ceo', 2)).toBe(false);
  });
});

describe('tasdiqlash va rad etish', () => {
  it('1-bosqich: tur bo‘yicha tasdiqlovchi', () => {
    expect(actions(head, ev(), vacation)).toMatchObject({ canApprove: true, canReject: true });
    expect(actions(hr, ev(), vacation)).toMatchObject({ canApprove: false, canReject: false });
    expect(actions(ceo, ev(), vacation).canApprove).toBe(true); // zaxira
  });

  it('2-bosqich: faqat Rahbar', () => {
    const l1 = ev({ status: 'approved_l1', approvedL1ById: 'head' });
    expect(actions(ceo, l1, vacation)).toMatchObject({ canApprove: true, canReject: true });
    expect(actions(head, l1, vacation).canApprove).toBe(false);
    expect(actions(admin, l1, vacation).canApprove).toBe(false);
  });

  it("2-tasdiq sozlamadan olib tashlangan bo'lsa ham, approved_l1 dagi hodisani Rahbar yakunlaydi", () => {
    const l1 = ev({ status: 'approved_l1', approvedL1ById: 'head' });
    expect(actions(ceo, l1, dayOff)).toMatchObject({ canApprove: true, canReject: true });
    expect(advance(2, 'day_off', dayOff, () => true).status).toBe('active');
  });

  it('yaratuvchi tasdiqlovchi bo‘lsa, o‘zi kiritgan hodisani tasdiqlaydi (Q11)', () => {
    expect(actions(head, ev({ createdById: 'head' }), dayOff).canApprove).toBe(true);
  });

  it('qoralamani hech kim rad eta olmaydi (Q12)', () => {
    for (const a of [ceo, head, admin]) expect(actions(a, ev({ status: 'draft' }), vacation)).toMatchObject({ canApprove: false, canReject: false });
  });

  it('tasdiqlash bosqichidan tashqarida — yo‘q', () => {
    for (const status of ['order_pending', 'active', 'closed'] as const) expect(actions(ceo, ev({ status }), vacation).canApprove).toBe(false);
  });
});

describe("egasi va yaratuvchi amallari (Q10, Q14)", () => {
  const byHr = ev({ status: 'draft', createdById: 'hr' }); // HR xodim uchun kiritgan

  it('qoralamani egasi ham, yaratuvchi ham tahrirlaydi, yuboradi, bekor qiladi', () => {
    for (const a of [staff, hr]) expect(actions(a, byHr, vacation)).toMatchObject({ canEdit: true, canSubmit: true, canCancel: true });
    expect(actions(head, byHr, vacation)).toMatchObject({ canEdit: false, canSubmit: false, canCancel: false });
  });

  it('1-tasdiqdan keyin tahrirlanmaydi; bekor qilish — faqat Admin', () => {
    const l1 = ev({ status: 'approved_l1', approvedL1ById: 'head' });
    expect(actions(staff, l1, vacation)).toMatchObject({ canEdit: false, canCancel: false });
    expect(actions(admin, ev({ status: 'active' }), vacation).canCancel).toBe(true);
    expect(actions(admin, ev({ status: 'closed' }), vacation).canCancel).toBe(false);
  });
});

describe('kasallikni uzaytirish (Q4)', () => {
  const active = ev({ type: 'sick', status: 'active', createdById: 'hr' });

  it("egasi, yaratuvchi va 1-tasdiq bera oladigan kishi uzaytiradi", () => {
    for (const a of [staff, hr, ceo]) expect(actions(a, active, sick).canExtend).toBe(true);
  });

  it("1-tasdiq ruxsati bor, lekin bu turdagi tasdiqlovchi emas — yo'q", () => {
    expect(actions(head, active, sick).canExtend).toBe(false);
    expect(actions(otherHead, ev({ type: 'sick', status: 'active' }), { ...sick, l1Approver: 'head' }).canExtend).toBe(false);
  });

  it('allowBackdate bo‘lmagan tur yoki yopilgan hodisa — yo‘q', () => {
    expect(actions(staff, ev({ status: 'active' }), vacation).canExtend).toBe(false);
    expect(actions(staff, { ...active, status: 'closed' }, sick).canExtend).toBe(false);
  });
});

describe("ko'rish doirasi (Q3)", () => {
  it("yaratuvchi doirasidan tashqaridagi hodisani ham ko'radi", () => {
    const foreign = ev({ employeeId: 'x', employeeDeptId: 'd2', createdById: 'head' });
    expect(canSee(head, foreign)).toBe(true);
    expect(canSee(head, { ...foreign, createdById: 'other' })).toBe(false);
  });

  it("ro'yxat filtri yaratuvchini ham qamraydi", () => {
    expect(scopeWhere(staff)).toEqual({ OR: [{ employeeId: 'emp' }, { createdById: 'emp' }] });
    expect(scopeWhere(head)).toEqual({ OR: [{ employeeId: 'head' }, { createdById: 'head' }, { employee: { departmentId: 'd1' } }] });
    expect(scopeWhere(ceo)).toEqual({});
  });
});

describe("o'tishlar va bosqichni o'tkazib yuborish (Q13)", () => {
  const all = () => true;

  it("yuborilgan hodisa 1-tasdiqni kutadi; 1-tasdiqdan keyin 2-tasdiqni", () => {
    expect(advance(0, 'vacation', vacation, all)).toMatchObject({ status: 'submitted', skipped: [] });
    expect(advance(1, 'vacation', vacation, all)).toMatchObject({ status: 'approved_l1', skipped: [] });
  });

  it("oxirgi bosqichdan keyin: buyruq kerak bo'lsa order_pending, aks holda active", () => {
    expect(advance(2, 'vacation', vacation, all)).toEqual({ status: 'order_pending', skipped: [], createOrder: true, activate: false });
    expect(advance(1, 'sick', sick, all)).toEqual({ status: 'active', skipped: [], createOrder: false, activate: true });
    // sick uchun buyruq turi yo'q — orderRequired bo'lsa ham faollashadi
    expect(advance(1, 'sick', { ...sick, orderRequired: true }, all).status).toBe('active');
  });

  it("Rahbarning o'z ta'tili: 1-tasdiqdan keyin 2-tasdiq o'tkaziladi", () => {
    expect(advance(1, 'vacation', vacation, (s) => s === 1)).toEqual({ status: 'order_pending', skipped: [2], createOrder: true, activate: false });
  });

  it("ikkala bosqichni ham hech kim bera olmasa — yuborilishi bilan buyruqqa o'tadi", () => {
    expect(advance(0, 'vacation', vacation, () => false)).toMatchObject({ status: 'order_pending', skipped: [1, 2] });
  });
});

describe('bekor qilish effektlari', () => {
  it("imzolanmagan buyruq bekor bo'ladi, faol ta'til kunlari qaytadi", () => {
    expect(cancelEffects(ev({ status: 'order_pending' }), 'draft')).toEqual({ cancelOrder: true, refundLeave: false });
    expect(cancelEffects(ev({ status: 'active' }), 'signed')).toEqual({ cancelOrder: false, refundLeave: true });
    expect(cancelEffects(ev({ status: 'active', type: 'trip' }), null)).toEqual({ cancelOrder: false, refundLeave: false });
  });
});

describe('hodisa hisoboti (Q23)', () => {
  const reviewer = actor('rev', { reviewReport: true }, { scope: 'dept' });
  const rep = (over: Partial<ReportRow> = {}): ReportRow => ({ employeeId: 'emp', employeeDeptId: 'd1', status: 'due', eventCreatedById: 'creator', ...over });

  it('egasi va hodisa yaratuvchisi due/returned holatida topshiradi; boshqasi — yo\'q', () => {
    expect(reportActions(staff, rep()).canSubmit).toBe(true);
    expect(reportActions(actor('creator'), rep({ status: 'returned' })).canSubmit).toBe(true);
    expect(reportActions(ceo, rep()).canSubmit).toBe(false);
    expect(reportActions(staff, rep({ status: 'submitted' })).canSubmit).toBe(false);
    expect(reportActions(staff, rep({ status: 'accepted' })).canSubmit).toBe(false);
  });

  it("reviewReport: faqat topshirilgan, o'z bo'limida, muallif emas", () => {
    expect(reportActions(reviewer, rep({ status: 'submitted' })).canReview).toBe(true);
    expect(reportActions(reviewer, rep({ status: 'due' })).canReview).toBe(false);
    expect(reportActions(reviewer, rep({ status: 'submitted', employeeDeptId: 'd2' })).canReview).toBe(false);
    expect(reportActions(reviewer, rep({ status: 'submitted', employeeId: 'rev' })).canReview).toBe(false);
    expect(reportActions(reviewer, rep({ status: 'submitted', eventCreatedById: 'rev' })).canReview).toBe(false); // yaratuvchi topshirgan
    expect(reportActions(staff, rep({ status: 'submitted' })).canReview).toBe(false);
  });
});
