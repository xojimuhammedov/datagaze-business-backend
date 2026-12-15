import { Body, Controller, Get, Headers, HttpCode, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { z } from 'zod';
import { type ActorAccess, ActorAccessPipe, requireAdmin } from '../common/access.js';
import { Actor, requireActor } from '../common/actor.js';
import { empIdParam } from '../common/zod.js';
import { BeforePasswordChange, Public } from './auth.decorators.js';
import { bearer } from './auth.guard.js';
import { changePasswordSchema, loginSchema } from './auth.schemas.js';
import { AuthService } from './auth.service.js';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  // Frontend: dev rejimidagi rol almashtirgichni ko'rsatish mumkinmi
  @Public()
  @Get('config')
  config() {
    return { devHeader: this.auth.devHeader };
  }

  @Public()
  @Post('login')
  @HttpCode(200)
  login(@Body({ schema: loginSchema }) body: z.infer<typeof loginSchema>) {
    return this.auth.login(body.email, body.password);
  }

  @BeforePasswordChange()
  @Get('me')
  me(@Actor() actor: string | null) {
    return this.auth.me(requireActor(actor));
  }

  @BeforePasswordChange()
  @Post('logout')
  @HttpCode(204)
  async logout(@Headers('authorization') header: string | undefined) {
    await this.auth.logout(bearer(header) ?? '');
  }

  @BeforePasswordChange()
  @Post('password')
  @HttpCode(204)
  async changePassword(@Body({ schema: changePasswordSchema }) body: z.infer<typeof changePasswordSchema>, @Actor() actor: string | null, @Headers('authorization') header: string | undefined) {
    await this.auth.changePassword(requireActor(actor), bearer(header) ?? '', body.current, body.next);
  }

  // Admin: xodimga vaqtinchalik parol berish / tiklash
  @Post('employees/:id/password')
  resetPassword(@Param('id', { schema: empIdParam }) id: string, @Actor(ActorAccessPipe) a: ActorAccess) {
    requireAdmin(a);
    return this.auth.resetPassword(id);
  }
}
