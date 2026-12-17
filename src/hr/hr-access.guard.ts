import { type CanActivate, type ExecutionContext, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { forbid, hasHrPage, loadActor, type SalesLevel } from '../common/access.js';
import { type RequestWithActor, requireActor } from '../common/actor.js';
import { PrismaService } from '../prisma/prisma.service.js';

const HR_OPEN = 'hr:open';

// HR sahifasiz rol uchun ham ochiq: HR'dan tashqarida (layout, Sales) ishlatiladigan endpointlar
export const HrOpen = () => SetMetadata(HR_OPEN, true);
// O'z arizasi va hisoboti: HR sahifasiz rol ham ishlatadi — doira servisda (actorFromRow ownEventsOnly qo'yadi, faqat o'ziniki)
export const HrSelfService = () => SetMetadata(HR_OPEN, true);
// HR sahifasiz, lekin shu Sales darajasidagi rol uchun ochiq (masalan, Sales admin "Foydalanuvchilar" tabi)
export const HrOpenForSales = (...levels: SalesLevel[]) => SetMetadata(HR_OPEN, levels);

// HR controllerlari: rolda kamida bitta HR sahifasi bo'lishi kerak (access.ts hasHrPage). Global AuthGuard'dan keyin ishlaydi.
// Actorsiz so'rov (faqat dev rejimida) o'tkaziladi — uni pipe'lar hal qiladi: boshlang'ich sozlash (SetupActorPipe) yoki 400
@Injectable()
export class HrAccessGuard implements CanActivate {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const open = this.reflector.getAllAndOverride<true | SalesLevel[] | undefined>(HR_OPEN, [ctx.getHandler(), ctx.getClass()]);
    if (open === true) return true;
    const actorId = ctx.switchToHttp().getRequest<RequestWithActor>().actorId;
    if (!actorId) return true;
    const a = await loadActor(this.prisma, requireActor(actorId));
    if (hasHrPage(a) || (open && a.sales && open.includes(a.sales))) return true;
    return forbid();
  }
}
