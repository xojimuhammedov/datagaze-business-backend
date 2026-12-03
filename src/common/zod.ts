import { z } from 'zod';

// 'YYYY-MM-DD' → Date (UTC yarim tun, @db.Date ustunlar uchun)
export const zDate = z.iso.date().transform((s) => new Date(`${s}T00:00:00Z`));

// 'YYYY-MM-DDTHH:mm[:ss][offset]' — offset bo'lmasa Toshkent vaqti (+05:00) deb olinadi
export const zDateTime = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/, 'Sana-vaqt formati: YYYY-MM-DDTHH:mm')
  .transform((s) => {
    const iso = s.replace(' ', 'T');
    const hasOffset = /(Z|[+-]\d{2}:?\d{2})$/.test(iso);
    const withSec = /T\d{2}:\d{2}$/.test(iso) ? `${iso}:00` : iso;
    return new Date(hasOffset ? withSec : `${withSec}+05:00`);
  });

// Pul summasi (so'm) — butun son, JSON'da number yoki raqamli string
export const zMoney = z
  .union([z.number().int().nonnegative(), z.string().regex(/^\d+$/)])
  .transform((v) => BigInt(v));

export const zId = z.string().trim().min(1);
export const zText = z.string().trim().min(1);

export const idParam = zId;

// Xodim ID'si — UUID
export const zEmpId = z.uuid("Xodim ID'si UUID formatida bo'lishi kerak");
export const empIdParam = zEmpId;
