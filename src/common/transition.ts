import { ConflictException } from '@nestjs/common';

// Holat o'tishlari "o'qi → tekshir → yangila" emas, shartli yangilash bilan qilinadi:
// `updateMany({ where: { id, status: <o'qilgan holat> } })`. Ikki parallel so'rovdan faqat bittasi qatorni oladi,
// ikkinchisi 0 qator ko'radi — o'shanda 409.
export const STALE_STATE = "Holat boshqa so'rov bilan o'zgardi — sahifani yangilab, qayta urinib ko'ring";

export function claimed(r: { count: number }): void {
  if (r.count === 0) throw new ConflictException(STALE_STATE);
}
