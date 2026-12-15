import { BadRequestException, createParamDecorator, ExecutionContext } from '@nestjs/common';

// Amalni bajaruvchi xodim ID'sini AuthGuard qo'yadi: sessiya tokenidan (faqat dev rejimida `x-user-id` sarlavhasidan)
export interface RequestWithActor {
  headers: Record<string, string | string[] | undefined> & { authorization?: string };
  actorId?: string | null;
}

export const Actor = createParamDecorator((_data: unknown, ctx: ExecutionContext): string | null => {
  return ctx.switchToHttp().getRequest<RequestWithActor>().actorId ?? null;
});

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function requireActor(actor: string | null): string {
  if (!actor) throw new BadRequestException('x-user-id sarlavhasi (amalni bajaruvchi xodim) majburiy');
  if (!UUID.test(actor)) throw new BadRequestException("x-user-id xodim UUID'si bo'lishi kerak");
  return actor;
}
