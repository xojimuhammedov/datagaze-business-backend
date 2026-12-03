import { BadRequestException, createParamDecorator, ExecutionContext } from '@nestjs/common';

// Amalni bajaruvchi xodim ID'si. Autentifikatsiya qo'shilguncha `x-user-id` sarlavhasidan olinadi
// (frontenddagi rol almashtirgich — roles.js dagi userId).
export const Actor = createParamDecorator((_data: unknown, ctx: ExecutionContext): string | null => {
  const req = ctx.switchToHttp().getRequest<{ headers: Record<string, string | string[] | undefined> }>();
  const v = req.headers['x-user-id'];
  return typeof v === 'string' && v.trim() ? v.trim() : null;
});

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function requireActor(actor: string | null): string {
  if (!actor) throw new BadRequestException('x-user-id sarlavhasi (amalni bajaruvchi xodim) majburiy');
  if (!UUID.test(actor)) throw new BadRequestException("x-user-id xodim UUID'si bo'lishi kerak");
  return actor;
}
