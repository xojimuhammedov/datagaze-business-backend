import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { idParam } from '../common/zod.js';
import { createRoleSchema, type CreateRole, roleListQuery, updateRoleSchema, type UpdateRole } from './admin.schemas.js';
import { catalog } from './permissions.js';
import { RolesService } from './roles.service.js';

@ApiTags('Admin · Rollar')
@Controller('admin')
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
  create(@Body({ schema: createRoleSchema }) body: CreateRole) {
    return this.roles.createRole(body);
  }

  @Patch('roles/:id')
  update(@Param('id', { schema: idParam }) id: string, @Body({ schema: updateRoleSchema }) body: UpdateRole) {
    return this.roles.updateRole(id, body);
  }

  @Delete('roles/:id')
  remove(@Param('id', { schema: idParam }) id: string) {
    return this.roles.removeRole(id);
  }
}
