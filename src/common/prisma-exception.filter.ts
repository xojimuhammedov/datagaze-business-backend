import { ArgumentsHost, Catch, ExceptionFilter, HttpStatus } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';

// Prisma xatolarini tushunarli HTTP javoblarga aylantiradi
@Catch(Prisma.PrismaClientKnownRequestError)
export class PrismaExceptionFilter implements ExceptionFilter {
  catch(err: Prisma.PrismaClientKnownRequestError, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<{ status: (n: number) => { json: (b: unknown) => void } }>();
    const map: Record<string, [number, string]> = {
      P2025: [HttpStatus.NOT_FOUND, 'Yozuv topilmadi'],
      P2002: [HttpStatus.CONFLICT, 'Bunday yozuv allaqachon mavjud'],
      P2003: [HttpStatus.BAD_REQUEST, 'Bog‘langan yozuv topilmadi (noto‘g‘ri ID)'],
      P2007: [HttpStatus.BAD_REQUEST, 'Noto‘g‘ri ID formati (xodim ID’si UUID bo‘lishi kerak)'],
    };
    const [status, message] = map[err.code] ?? [HttpStatus.INTERNAL_SERVER_ERROR, 'Bazada xatolik'];
    // Faqat qaysi maydon(lar) — baza ichki tafsilotlari (driverAdapterError) tashqariga chiqmaydi
    const target = (err.meta as { target?: unknown } | undefined)?.target;
    res.status(status).json({ statusCode: status, message, code: err.code, ...(target ? { target } : {}) });
  }
}
