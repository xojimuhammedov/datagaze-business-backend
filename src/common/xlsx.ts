import { BadRequestException } from '@nestjs/common';
import ExcelJS from 'exceljs';
import { MIME_BY_EXT, type UploadedFileData } from './uploads.js';

// Excel (.xlsx) yozish va o'qish — Sales eksport, import va hisobotlar uchun bitta yordamchi (sales-zanjir Q10).
// O'qish faqat workbook.xlsx.load orqali (exceljs'ning stream o'quvchisi ishlatilmaydi: u zaif `unzipper` ga tayanadi)

export const XLSX_MIME = MIME_BY_EXT.xlsx;

export interface XlsxColumn<T> {
  header: string;
  width?: number;
  // text — uzun raqamlar (STIR, telefon) matn bo'lib qolsin; money — 1 234 567; date — 25.12.2026
  format?: 'text' | 'money' | 'date';
  value: (row: T) => string | number | bigint | Date | null | undefined;
}

export interface XlsxSheet<T> {
  name: string;
  columns: XlsxColumn<T>[];
  rows: T[];
}

const NUM_FMT = { text: '@', money: '#,##0', date: 'dd.mm.yyyy' } as const;

// Sarlavha qalin va qotirilgan. Matn formula emas, oddiy satr bo'lib yoziladi
export function addSheet<T>(wb: ExcelJS.Workbook, { name, columns, rows }: XlsxSheet<T>): ExcelJS.Worksheet {
  const ws = wb.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = columns.map((c) => ({ header: c.header, width: c.width ?? 18, style: c.format ? { numFmt: NUM_FMT[c.format] } : {} }));
  ws.getRow(1).font = { bold: true };
  for (const r of rows) {
    ws.addRow(
      columns.map((c) => {
        const v = c.value(r);
        return typeof v === 'bigint' ? Number(v) : (v ?? null);
      }),
    );
  }
  return ws;
}

// Ustunga tanlov ro'yxati (2-qatordan lastRow gacha) — bitta diapazon bilan. Katakma-katak qo'yilsa exceljs ustma-ust
// diapazonlar yozadi va Excel faylni buzilgan deb hisoblashi mumkin. `dataValidations` exceljs turlarida e'lon qilinmagan
export function addListValidation(ws: ExcelJS.Worksheet, column: number, lastRow: number, formula: string) {
  const { letter } = ws.getColumn(column);
  const { dataValidations } = ws as unknown as { dataValidations: { add: (range: string, v: ExcelJS.DataValidation) => void } };
  dataValidations.add(`${letter}2:${letter}${lastRow}`, { type: 'list', allowBlank: true, formulae: [formula] });
}

export const newWorkbook = () => new ExcelJS.Workbook();
export const workbookBuffer = async (wb: ExcelJS.Workbook) => Buffer.from(await wb.xlsx.writeBuffer());

export async function sheetBuffer<T>(sheet: XlsxSheet<T>): Promise<Buffer> {
  const wb = newWorkbook();
  addSheet(wb, sheet);
  return workbookBuffer(wb);
}

// Yuklash: tur kengaytma bo'yicha (brauzer MIME'ni bo'sh yoki octet-stream yuborishi mumkin), haqiqiyligini readSheet tekshiradi
export const xlsxUpload = {
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req: unknown, file: { originalname: string }, cb: (err: Error | null, ok: boolean) => void) =>
    /\.xlsx$/i.test(file.originalname) ? cb(null, true) : cb(new BadRequestException('Faqat .xlsx fayl yuklash mumkin'), false),
};

// Katak → matn: son, havola (Excel email'ni o'zi havola qiladi), bo'yalgan matn, formula natijasi
function cellText(v: ExcelJS.CellValue): string {
  if (v == null) return '';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v !== 'object') return String(v).trim();
  if ('richText' in v) return v.richText.map((x) => x.text).join('').trim();
  if ('hyperlink' in v) return cellText(v.text as ExcelJS.CellValue);
  if ('formula' in v || 'sharedFormula' in v) return cellText(v.result as ExcelJS.CellValue);
  return '';
}

export interface SheetRow {
  row: number; // Excel'dagi haqiqiy qator raqami
  cells: string[];
}

// Birinchi varaq: sarlavha (1-qator) va bo'sh bo'lmagan qatorlar. Buzuq fayl yoki ortiqcha qator — 400
export async function readSheet(file: Pick<UploadedFileData, 'buffer'>, maxRows: number): Promise<{ header: string[]; rows: SheetRow[] }> {
  const wb = newWorkbook();
  try {
    await wb.xlsx.load(file.buffer as unknown as ExcelJS.Buffer);
  } catch {
    throw new BadRequestException("Fayl o'qilmadi — u .xlsx formatida ekanini tekshiring");
  }
  const ws = wb.worksheets[0];
  if (!ws) throw new BadRequestException("Faylda varaq yo'q");
  const read = (r: ExcelJS.Row) => Array.from({ length: r.cellCount }, (_, i) => cellText(r.getCell(i + 1).value));
  const rows: SheetRow[] = [];
  ws.eachRow((r, row) => {
    if (row === 1) return;
    const cells = read(r);
    if (cells.some(Boolean)) rows.push({ row, cells });
  });
  if (rows.length > maxRows) throw new BadRequestException(`Bitta faylda ko'pi bilan ${maxRows} ta qator bo'lishi mumkin (faylda ${rows.length} ta)`);
  return { header: read(ws.getRow(1)), rows };
}
