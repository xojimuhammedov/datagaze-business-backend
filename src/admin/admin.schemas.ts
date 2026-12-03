import { z } from 'zod';
import { zText } from '../common/zod.js';
import { roleCanSchema, rolePagesSchema } from './permissions.js';

const roleBase = z.object({
  name: zText,
  description: z.string().trim().nullable().optional(),
  scope: z.enum(['all', 'dept']).optional(),
  salary: z.enum(['view', 'edit']).nullable().optional(),
  sales: z.enum(['rep', 'manager', 'finance', 'admin']).nullable().optional(),
  pages: rolePagesSchema.optional(),
  can: roleCanSchema.optional(),
  isActive: z.boolean().optional(),
});

export const createRoleSchema = roleBase;
export type CreateRole = z.infer<typeof createRoleSchema>;
export const updateRoleSchema = roleBase.partial();
export type UpdateRole = z.infer<typeof updateRoleSchema>;
export const roleListQuery = z.object({ active: z.stringbool().optional(), q: z.string().trim().optional() });
