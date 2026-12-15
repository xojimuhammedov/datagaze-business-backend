import { type CanActivate, type ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { RequestWithActor } from '../common/actor.js';
import { BEFORE_PASSWORD_CHANGE, PUBLIC } from './auth.decorators.js';
import { AuthService } from './auth.service.js';

export const bearer = (header: string | undefined): string | null => /^Bearer (\S+)$/i.exec(header ?? '')?.[1] ?? null;

// Global: har bir so'rov sessiya tokeni bilan. Actor shu yerda aniqlanadi (req.actorId) — `@Actor()` faqat uni o'qiydi.
// x-user-id — faqat AuthService.devHeader yoqilganda va token berilmaganda
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly auth: AuthService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const flag = (key: string) => !!this.reflector.getAllAndOverride<boolean | undefined>(key, [ctx.getHandler(), ctx.getClass()]);
    if (flag(PUBLIC)) return true;
    const req = ctx.switchToHttp().getRequest<RequestWithActor>();
    const token = bearer(req.headers.authorization);
    if (!token && this.auth.devHeader) {
      const id = req.headers['x-user-id'];
      req.actorId = typeof id === 'string' && id.trim() ? id.trim() : null;
      return true;
    }
    const s = token ? await this.auth.session(token) : null;
    if (!s) throw new UnauthorizedException('Tizimga kiring');
    if (s.mustChange && !flag(BEFORE_PASSWORD_CHANGE)) throw new ForbiddenException('Avval vaqtinchalik parolni almashtiring');
    req.actorId = s.employeeId;
    return true;
  }
}
