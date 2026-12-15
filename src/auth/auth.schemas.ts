import { z } from 'zod';

const newPassword = z.string().min(8, "Parol kamida 8 belgi bo'lsin").max(128, "Parol 128 belgidan oshmasin");

export const loginSchema = z.object({ email: z.string().trim().min(1).max(254), password: z.string().min(1).max(128) });
export const changePasswordSchema = z
  .object({ current: z.string().min(1).max(128), next: newPassword })
  .refine((v) => v.current !== v.next, { message: 'Yangi parol eskisidan farq qilsin', path: ['next'] });
