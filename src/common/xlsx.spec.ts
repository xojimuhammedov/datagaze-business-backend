import { addListValidation, addSheet, newWorkbook, readSheet, sheetBuffer, workbookBuffer } from './xlsx.js';

describe('xlsx yordamchisi', () => {
  it("yozilgan varaq o'qilganda bir xil: STIR matn, bigint summa, bo'sh qator o'tkaziladi, raqam Excel'dagidek", async () => {
    const buffer = await sheetBuffer<{ inn: string | null; sum: bigint | null }>({
      name: 'Test',
      columns: [{ header: 'STIR', format: 'text', value: (r) => r.inn }, { header: "So'm", format: 'money', value: (r) => r.sum }],
      rows: [{ inn: '001245781', sum: 62_000_000n }, { inn: null, sum: null }, { inn: "G'ijduvon", sum: 0n }],
    });
    expect(await readSheet({ buffer }, 10)).toEqual({
      header: ['STIR', "So'm"],
      rows: [{ row: 2, cells: ['001245781', '62000000'] }, { row: 4, cells: ["G'ijduvon", '0'] }],
    });
    await expect(readSheet({ buffer }, 1)).rejects.toThrow("ko'pi bilan 1 ta qator");
  });

  it("havola, bo'yalgan matn va formula natijasi oddiy matn bo'lib o'qiladi", async () => {
    const wb = newWorkbook();
    wb.addWorksheet('A').addRows([['h'], [{ text: 'a@b.uz', hyperlink: 'mailto:a@b.uz' }, { richText: [{ text: 'Al' }, { text: 'fa' }] }, { formula: '1+1', result: 2 }]]);
    expect((await readSheet({ buffer: await workbookBuffer(wb) }, 10)).rows[0].cells).toEqual(['a@b.uz', 'Alfa', '2']);
  });

  it('buzuq fayl — tushunarli xato', async () => {
    await expect(readSheet({ buffer: Buffer.from('xato') }, 10)).rejects.toThrow('.xlsx');
  });

  // Ustma-ust diapazonlar Excel'da "fayl buzilgan" xatosiga olib kelishi mumkin
  it("tanlov ro'yxati bitta diapazon bilan yoziladi", () => {
    const ws = addSheet(newWorkbook(), { name: 'A', columns: [], rows: [] });
    addListValidation(ws, 3, 2001, 'B!$A$2:$A$7');
    expect(Object.keys((ws as unknown as { dataValidations: { model: object } }).dataValidations.model)).toEqual(['C2:C2001']);
  });
});
