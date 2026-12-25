import { clickupClosed, DEFAULT_RULES, dealReminders, recipients, type ReminderDeal, type Rules, summaryMonday, tenderRollback, weeklySummary } from './reminders.js';

const DAY = 86_400_000;
const T = new Date('2026-12-25T00:00:00Z'); // juma
const at = (n: number) => new Date(T.getTime() + n * DAY);
const ymd = (d: Date) => d.toISOString().slice(0, 10);

const deal = (x: Partial<ReminderDeal> = {}): ReminderDeal => ({ id: 'd1', ownerId: 'own', status: 'open', stageChangedAt: at(0), recontactDate: null, activities: [], pilots: [], contracts: [], ...x });
const step = (n: number) => [{ id: 'a1', at: at(-1), nextStep: 'Taklif', nextStepDate: at(n) }];
const pilot = (end: number) => [{ id: 'p1', status: 'active', start: at(-30), end: at(end) }];
const payment = (due: number, status = 'planned') => ({ id: 'y1', type: 'advance', percent: 30, amount: 30_000_000n, due: at(due), status });
const contract = (end: number, x: Partial<ReminderDeal['contracts'][number]> = {}) => [{ id: 'c1', number: 'SH-1', end: at(end), draft: false, renewals: [], payments: [], ...x }];
const run = (d: ReminderDeal, rules: Rules = DEFAULT_RULES, day = T) => dealReminders([d], day, rules).map((r) => [r.rule, ymd(r.date), !!r.ownerId, r.toManager]);
const withRule = (code: keyof Rules, x: object): Rules => ({ ...DEFAULT_RULES, [code]: { ...DEFAULT_RULES[code], ...x } });

describe('Eslatma qoidalari (TZ 6-bo‘lim)', () => {
  it('R-01: keyingi qadam kuni — mas‘ulga; ertaga — hali yo‘q; server 2 kun o‘chgan bo‘lsa ham shu sana bilan', () => {
    expect(run(deal({ activities: step(0) }))).toEqual([['R-01', '2026-12-25', true, false]]);
    expect(run(deal({ activities: step(1) }))).toEqual([]);
    expect(run(deal({ activities: step(-2) }))).toEqual([['R-01', '2026-12-23', true, false]]);
    expect(run(deal({ activities: step(-3) }))).toEqual([]);
  });

  it('R-01: faqat oxirgi faoliyatning qadami — yangi faoliyat yozilsa eskisi chiqmaydi', () => {
    expect(run(deal({ activities: [{ id: 'a2', at: at(0), nextStep: null, nextStepDate: null }, ...step(0)] }))).toEqual([]);
  });

  it('R-02: rad etilgan bitimda faqat qayta aloqa, boshqa eslatmalar to‘xtaydi', () => {
    const lost = { status: 'lost', activities: step(0), pilots: pilot(-5), contracts: contract(5, { payments: [payment(-5)] }) };
    expect(run(deal({ ...lost, recontactDate: at(0) }))).toEqual([['R-02', '2026-12-25', true, false]]);
    expect(run(deal(lost))).toEqual([]);
  });

  it('R-03: tugashiga 3 kun va kam qolganda; kalit — tugash sanasi, uzaytirilsa yangi eslatma', () => {
    expect(run(deal({ pilots: pilot(4) }))).toEqual([]);
    expect(run(deal({ pilots: pilot(3) }))).toEqual([['R-03', '2026-12-28', true, false]]);
    expect(run(deal({ pilots: pilot(1) }))).toEqual([['R-03', '2026-12-26', true, false]]);
  });

  it('R-04: har kuni mas‘ulga; 3 kun kechiksa rahbarga ham', () => {
    expect(run(deal({ pilots: pilot(-2) }))).toEqual([['R-04', '2026-12-25', true, false]]);
    expect(run(deal({ pilots: pilot(-3) }))).toEqual([['R-04', '2026-12-25', true, true]]);
  });

  it('R-05: 14 kundan ortiq harakatsiz; kalit — oxirgi harakat, har qotishga bittadan; faqat ochiq bitim', () => {
    expect(run(deal({ stageChangedAt: at(-14) }))).toEqual([]);
    expect(run(deal({ stageChangedAt: at(-15) }))).toEqual([['R-05', '2026-12-10', true, true]]);
    expect(run(deal({ stageChangedAt: at(-15) }), DEFAULT_RULES, at(1))).toEqual([['R-05', '2026-12-10', true, true]]);
    expect(run(deal({ stageChangedAt: at(-15), status: 'won' }))).toEqual([]);
    expect(run(deal({ stageChangedAt: at(-6) }), withRule('R-05', { days: [5] }))).toHaveLength(1);
  });

  it('R-06, R-07: muddatga 3 kun, kechiksa har kuni, 3 kundan keyin rahbar; «keldi» deb belgilangani — yo‘q', () => {
    const pay = (due: number, status?: string) => run(deal({ contracts: contract(200, { payments: [payment(due, status)] }) }));
    expect(pay(4)).toEqual([]);
    expect(pay(2)).toEqual([['R-06', '2026-12-27', true, false]]);
    expect(pay(0)).toEqual([['R-06', '2026-12-25', true, false]]);
    expect(pay(-1)).toEqual([['R-07', '2026-12-25', true, false]]);
    expect(pay(-3)).toEqual([['R-07', '2026-12-25', true, true]]);
    expect(pay(-3, 'awaiting_confirm')).toEqual([]);
  });

  it('R-08: 14 va 7 kun oldin bittadan; qoralama va yangi yili faollashgan shartnoma — yo‘q', () => {
    expect(run(deal({ contracts: contract(15) }))).toEqual([]);
    expect(run(deal({ contracts: contract(14) }))).toEqual([['R-08', '2026-12-25', true, true]]);
    expect(run(deal({ contracts: contract(8) }))).toEqual([['R-08', '2026-12-19', true, true]]); // 14 kunlik eslatma kaliti o'zgarmaydi
    expect(run(deal({ contracts: contract(7) }))).toEqual([['R-08', '2026-12-25', true, true]]);
    expect(run(deal({ contracts: contract(-1) }))).toEqual([]);
    expect(run(deal({ contracts: contract(7, { draft: true }) }))).toEqual([]);
    expect(run(deal({ contracts: contract(7, { renewals: [{ draft: false }] }) }))).toEqual([]);
    expect(run(deal({ contracts: contract(7, { renewals: [{ draft: true }] }) }))).toHaveLength(1);
  });

  it('sozlama: o‘chirilgan qoida chiqmaydi, qabul qiluvchi va kunlar sozlamadan', () => {
    expect(run(deal({ activities: step(0) }), withRule('R-01', { enabled: false }))).toEqual([]);
    expect(run(deal({ activities: step(0) }), withRule('R-01', { toManager: true }))).toEqual([['R-01', '2026-12-25', true, true]]);
    expect(run(deal({ pilots: pilot(5) }), withRule('R-03', { days: [5] }))).toHaveLength(1);
    // mas'ul olib tashlangan: rahbar vaqti kelguncha hech kimga
    expect(run(deal({ pilots: pilot(-1) }), withRule('R-04', { toOwner: false }))).toEqual([]);
  });

  it('R-09, R-10: hodisa paytida; R-09 rahbarga, R-10 mas‘ulga', () => {
    const d = { id: 'd1', ownerId: 'own' };
    expect(tenderRollback(DEFAULT_RULES, T, { changeId: 'h1', from: 'Savdo', to: 'Ariza', reason: 'Hujjat' }, d)).toEqual([
      { rule: 'R-09', ref: 'h1', date: T, text: 'Tender orqaga qaytdi: Savdo → Ariza. Sabab: Hujjat', dealId: 'd1', ownerId: null, toManager: true },
    ]);
    expect(clickupClosed(DEFAULT_RULES, T, { id: 't1', title: 'Xato' }, d)[0]).toMatchObject({ rule: 'R-10', ownerId: 'own', toManager: false });
    expect(clickupClosed(withRule('R-10', { enabled: false }), T, { id: 't1', title: 'Xato' }, d)).toEqual([]);
  });

  it('R-11: dushanba (kech qolsa chorshanbagacha); o‘tgan hafta sanalari', () => {
    expect(summaryMonday(T)).toBeNull(); // juma
    expect(ymd(summaryMonday(at(3))!)).toBe('2026-12-28');
    expect(ymd(summaryMonday(at(5))!)).toBe('2026-12-28');
    expect(summaryMonday(at(6))).toBeNull();
    const [r] = weeklySummary(DEFAULT_RULES, at(3), { revenue: 5n, created: 1, won: 2, lost: 3, overduePayments: 4, stalled: 5 });
    expect(r.text).toContain('21.12.2026 — 27.12.2026');
    expect(r).toMatchObject({ dealId: null, toManager: true });
  });

  it('qabul qiluvchilar: takrorsiz; mas‘ul tizimda bo‘lmasa — rahbarlarga', () => {
    const staff = [{ id: 'own', sales: 'rep' }, { id: 'm1', sales: 'manager' }, { id: 'm2', sales: 'manager' }, { id: 'f', sales: 'finance' }];
    const r = { rule: 'R-01' as const, ref: 'x', date: T, text: '', dealId: 'd1' };
    expect(recipients({ ...r, ownerId: 'own', toManager: false }, staff)).toEqual(['own']);
    expect(recipients({ ...r, ownerId: 'm1', toManager: true }, staff)).toEqual(['m1', 'm2']);
    expect(recipients({ ...r, ownerId: 'ketgan', toManager: false }, staff)).toEqual(['m1', 'm2']);
    expect(recipients({ ...r, ownerId: null, toManager: true }, staff)).toEqual(['m1', 'm2']);
  });
});
