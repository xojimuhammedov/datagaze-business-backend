import { Controller, Get, NotFoundException, Param, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { z } from 'zod';
import { type ActorAccess, ActorAccessPipe } from '../common/access.js';
import { Actor } from '../common/actor.js';
import { FILE_KINDS, MIME_BY_EXT, STORED_NAME, UPLOADS_DIR } from '../common/uploads.js';
import { EventsService } from '../hr/events.service.js';
import { salesCan } from '../sales/sales-access.js';
import { PrismaService } from '../prisma/prisma.service.js';

const kindParam = z.enum(FILE_KINDS);
const nameParam = z.string().regex(STORED_NAME, "Fayl nomi noto'g'ri");

// Yuklangan fayllar: faqat login bilan va yozuvni ko'ra oladigan xodimga (spec sales-zanjir Q11).
// Xodim rasmi — har qanday kirgan xodimga (ro'yxatlarda ko'rinadi); xarajat cheki — Sales darajasi bor xodimga
@ApiTags('Fayllar')
@Controller('files')
export class FilesController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventsService,
  ) {}

  @Get(':kind/:name')
  async file(
    @Param('kind', { schema: kindParam }) kind: z.infer<typeof kindParam>,
    @Param('name', { schema: nameParam }) name: string,
    @Actor(ActorAccessPipe) a: ActorAccess,
    @Res() res: Response,
  ) {
    const url = `/uploads/${kind}/${name}`;
    const title = await this.authorize(kind, url, a);
    const ext = name.split('.').pop()!.toLowerCase();
    res.setHeader('Content-Type', MIME_BY_EXT[ext] ?? 'application/octet-stream');
    res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(title ?? name)}`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.sendFile(name, { root: `${UPLOADS_DIR}/${kind}`, dotfiles: 'deny' }, (err) => {
      if (err && !res.headersSent) res.status(404).json({ statusCode: 404, message: 'Fayl topilmadi' });
    });
  }

  // Ruxsatni tekshiradi va asl fayl nomini qaytaradi (rasm uchun null)
  private async authorize(kind: z.infer<typeof kindParam>, url: string, a: ActorAccess): Promise<string | null> {
    const missing = () => new NotFoundException('Fayl topilmadi');
    if (kind === 'employees') {
      if (!(await this.prisma.employee.count({ where: { photoUrl: url } }))) throw missing();
      return null;
    }
    // Hodisa va hisobot fayllari: HR sahifasiz rolga faqat o'ziniki (actorFromRow → ownEventsOnly)
    if (kind === 'events') {
      const f = await this.prisma.eventFile.findFirst({ where: { url }, select: { eventId: true, name: true } });
      if (!f) throw missing();
      await this.events.assertEventVisible(f.eventId, a);
      return f.name;
    }
    if (kind === 'reports') {
      const f = await this.prisma.reportFile.findFirst({ where: { url }, select: { reportId: true, name: true } });
      if (!f) throw missing();
      await this.events.assertReportVisible(f.reportId, a);
      return f.name;
    }
    // Xarajat cheki va shartnoma fayli: bitimni ko'ra oladigan har qanday Sales darajasi (Finance ham — spec Q6)
    if (kind === 'expenses') {
      salesCan(a);
      const x = await this.prisma.expense.findFirst({ where: { file: url }, select: { fileName: true } });
      if (!x) throw missing();
      return x.fileName;
    }
    if (kind === 'contracts') {
      salesCan(a);
      const c = await this.prisma.contract.findFirst({ where: { file: url }, select: { fileName: true } });
      if (!c) throw missing();
      return c.fileName;
    }
    throw missing();
  }
}
