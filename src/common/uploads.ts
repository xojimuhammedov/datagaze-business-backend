import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { BadRequestException } from '@nestjs/common';

// Yuklangan fayllar diskda: backend/uploads/<tur>/<uuid>.<kengaytma>. Bazada yo'l: /uploads/<tur>/<nom>.
// Ochiq statik manzil yo'q — fayl faqat GET /api/files/<tur>/<nom> orqali, login va ruxsat bilan (src/files)
export const UPLOADS_DIR = join(process.cwd(), 'uploads');

export const FILE_KINDS = ['employees', 'events', 'reports', 'expenses', 'contracts'] as const;
export type FileKind = (typeof FILE_KINDS)[number];

// Diskdagi nom: tasodifiy UUID + kengaytma (yo'l bilan chalkashtirib bo'lmaydi)
export const STORED_NAME = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(pdf|jpe?g|png|webp|docx|xlsx)$/i;

export const MIME_BY_EXT: Record<string, string> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

// Sales hujjatlari (shartnoma, chek, bitim fayli — sales-zanjir 06, 07): 25 MB gacha
const DOC_TYPES: Record<string, string> = Object.fromEntries(Object.entries(MIME_BY_EXT).filter(([ext]) => ext !== 'jpeg').map(([ext, mime]) => [mime, `.${ext}`]));
export const docUpload = {
  limits: { fileSize: 25 * 1024 * 1024, files: 1 },
  fileFilter: (_req: unknown, file: { mimetype: string }, cb: (err: Error | null, ok: boolean) => void) =>
    DOC_TYPES[file.mimetype] ? cb(null, true) : cb(new BadRequestException('Faqat PDF, JPG, PNG, WEBP, DOCX yoki XLSX fayl yuklash mumkin'), false),
};

export type UploadedFileData = { buffer: Buffer; mimetype: string; size: number; originalname: string };

// Faylni diskka yozadi va bazaga yoziladigan yo'lni qaytaradi. Asl nom multer'da latin1 — utf8 ga o'giriladi
export async function storeUpload(kind: string, file: UploadedFileData) {
  const ext = DOC_TYPES[file.mimetype];
  if (!ext) throw new BadRequestException("Fayl turi qo'llab-quvvatlanmaydi");
  const name = `${randomUUID()}${ext}`;
  await mkdir(join(UPLOADS_DIR, kind), { recursive: true });
  await writeFile(join(UPLOADS_DIR, kind, name), file.buffer);
  return { url: `/uploads/${kind}/${name}`, name: Buffer.from(file.originalname, 'latin1').toString('utf8'), size: file.size };
}
