import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { type ActorAccess, requireAdmin, SetupActorPipe } from '../common/access.js';
import { Actor } from '../common/actor.js';
import { idParam } from '../common/zod.js';
import { createRoleSchema, type CreateRole, roleListQuery, updateRoleSchema, type UpdateRole } from './admin.schemas.js';
import { catalog } from './permissions.js';
import { RolesService } from './roles.service.js';

@ApiTags('Admin · Rollar')
@Controller('admin')
// Rollarni o'qish ochiq (rol almashtirgich); yozish — to'liq admin yoki boshlang'ich sozlash
export class AdminController {
  constructor(private readonly roles: RolesService) {}

  // Rol muharriri uchun: sahifalar, amallar va ularning ruxsat etilgan qiymatlari
  @Get('permissions')
  permissions() {
    return catalog();
  }

  @Get('roles')
  list(@Query({ schema: roleListQuery }) q: z.infer<typeof roleListQuery>) {
    return this.roles.roles(q.active, q.q);
  }

  @Get('roles/:id')
  get(@Param('id', { schema: idParam }) id: string) {
    return this.roles.role(id);
  }

  @Post('roles')
  create(@Body({ schema: createRoleSchema }) body: CreateRole, @Actor(SetupActorPipe) a: ActorAccess) {
    requireAdmin(a);
    return this.roles.createRole(body);
  }

  @Patch('roles/:id')
  update(@Param('id', { schema: idParam }) id: string, @Body({ schema: updateRoleSchema }) body: UpdateRole, @Actor(SetupActorPipe) a: ActorAccess) {
    requireAdmin(a);
    return this.roles.updateRole(id, body);
  }

  @Delete('roles/:id')
  remove(@Param('id', { schema: idParam }) id: string, @Actor(SetupActorPipe) a: ActorAccess) {
    requireAdmin(a);
    return this.roles.removeRole(id);
  }
}
