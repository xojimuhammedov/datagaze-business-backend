import type { SheetRow } from '../common/xlsx.js';
import { checkImport, type ImportContext } from './org-excel.js';

const HEADER = ['Nomi *', 'STIR', 'Lid manbasi *', 'Soha', 'Hudud', 'Telefon', 'Email'];
const ctx: ImportContext = {
  sources: [{ id: 'ls1', name: 'Baza' }, { id: 'ls6', name: "Kiruvchi so'rov" }],
  existing: new Map([['301245781', 'Turon Invest Bank']]),
};
const sheet = (...rows: string[][]): SheetRow[] => rows.map((cells, i) => ({ row: i + 2, cells }));
const errorsOf = (...rows: string[][]) => checkImport(HEADER, sheet(...rows), ctx).rows.map((r) => r.errors);

describe('Tashkilotlar importini tekshirish (FR-06)', () => {
  it('yaroqli qator: manba nomi ID ga, bo\'sh maydon null ga aylanadi', () => {
    const r = checkImport(HEADER, sheet(['Alfa MChJ', '300000001', 'Baza', 'Bank', 'Buxoro', '998901234567', '']), ctx);
    expect(r.rows[0].errors).toEqual([]);
    expect(r.valid).toEqual([{ row: 2, data: expect.objectContaining({ name: 'Alfa MChJ', inn: '300000001', sourceId: 'ls1', industry: 'Bank', email: null }) }]);
  });

  it("registr va apostrof turi ahamiyatsiz, qiymat ro'yxatdagi yozilishga keladi", () => {
    const r = checkImport(HEADER, sheet(['Beta', '', 'KIRUVCHI SOʻROV', 'taʼlim', 'farg‘ona']), ctx);
    expect(r.valid[0].data).toMatchObject({ sourceId: 'ls6', industry: "Ta'lim", region: "Farg'ona", inn: null });
  });

  it("mijoz holati, muhimlik va teglar: yorliqdan kodga; ro'yxatda yo'q holat — xato", () => {
    const head = ['Nomi', 'Lid manbasi', 'Mijoz holati', 'Muhimlik', 'Teglar'];
    const r = checkImport(head, sheet(['A', 'Baza', 'shartnoma imzolangan', 'Oʻrta', 'OneNet, 2026'], ['B', 'Baza'], ['C', 'Baza', 'BANK']), ctx);
    expect(r.valid.map((v) => v.data)).toEqual([
      expect.objectContaining({ clientStatus: 'signed', priority: 'normal', tags: ['OneNet', '2026'] }),
      expect.objectContaining({ clientStatus: null, priority: null, tags: [] }),
    ]);
    expect(r.rows[2].errors).toEqual(['Mijoz holati: "BANK" ro\'yxatda yo\'q']);
  });

  it('majburiy maydonlar va noma\'lum manba, soha', () => {
    expect(errorsOf(['', '', ''], ['Gamma', '', "Yo'q manba", 'Kosmos'])).toEqual([
      ['Nomi majburiy', 'Lid manbasi majburiy'],
      ['Lid manbasi "Yo\'q manba" topilmadi yoki faol emas', 'Soha: "Kosmos" ro\'yxatda yo\'q'],
    ]);
  });

  it("STIR: noto'g'ri format, bazada bor, fayl ichida takror", () => {
    expect(errorsOf(['A', '123', 'Baza'], ['B', '301245781', 'Baza'], ['C', '300000002', 'Baza'], ['D', '300000002', 'Baza'])).toEqual([
      ["STIR 9 xonali raqam bo'lishi kerak"],
      ['Bu STIR bilan tashkilot mavjud: Turon Invest Bank'],
      [],
      ['STIR shu faylning 4-qatorida ham bor'],
    ]);
  });

  it("xato qatordagi STIR band hisoblanmaydi — keyingi to'g'ri qator saqlanadi", () => {
    expect(errorsOf(['', '300000003', 'Baza'], ['E', '300000003', 'Baza'])).toEqual([['Nomi majburiy'], []]);
  });

  it('uzun matn va email xatosi o\'zbekcha', () => {
    expect(errorsOf(['x'.repeat(201), '', 'Baza', '', '', '', 'xato'])).toEqual([["Nomi: ko'pi bilan 200 belgi", "Email noto'g'ri"]]);
  });

  it("ustunlar tartibi ahamiyatsiz; majburiy ustun bo'lmasa — xato", () => {
    const r = checkImport(['Lid manbasi', "Tushum (so'm)", 'Nomi'], sheet(['Baza', '5', 'Zeta']), ctx);
    expect(r.valid[0].data.name).toBe('Zeta');
    expect(() => checkImport(['Nomi'], [], ctx)).toThrow('"Lid manbasi"');
  });
});
