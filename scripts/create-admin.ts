// Birinchi administrator yoki kira olmay qolgan adminni tiklash — serverning o'zida, login talab qilmaydi.
//   npm run admin:create -- email@datagaze.uz                 — mavjud xodim
//   npm run admin:create -- email@datagaze.uz "Familiya Ism"  — xodim yo'q bo'lsa yaratiladi
// Xodimga to'liq admin rol biriktiriladi (bo'lsa o'zgarmaydi) va vaqtinchalik parol beriladi; birinchi kirishda almashtiriladi.
import { PrismaPg } from '@prisma/adapter-pg';
import { EMPTY_CAN, HR_PAGES } from '../src/admin/permissions.js';
import { issueTemporaryPassword } from '../src/auth/auth.service.js';
import { isFullAdminRole } from '../src/common/access.js';
import { today } from '../src/common/dates.js';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { isWorking } from '../src/hr/employee-status.js';

try {
  process.loadEnvFile();
} catch {
  /* muhitdan */
}

const [email, fullName] = process.argv.slice(2).map((s) => s.trim());
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

async function adminRoleId(): Promise<string> {
  const roles = await prisma.role.findMany({ where: { isActive: true }, orderBy: { createdAt: 'asc' } });
  const existing = roles.find((r) => r.id === 'admin' && isFullAdminRole(r)) ?? roles.find(isFullAdminRole);
  if (existing) return existing.id;
  const role = await prisma.role.create({
    data: {
      name: 'Tizim administratori',
      description: "Rollar, spravochniklar va parollar (admin:create yaratgan)",
      pages: HR_PAGES.map((p) => p.key),
      can: { ...EMPTY_CAN, admin: 'all', addEmployee: true },
    },
  });
  return role.id;
}

async function findOrCreateEmployee() {
  const include = { role: true } as const;
  const found = (await prisma.employee.findMany({ where: { email: { equals: email, mode: 'insensitive' } }, include })).find((e) => e.email.toLowerCase() === email.toLowerCase());
  if (found) return found;
  if (!fullName) throw new Error(`${email} emailli xodim yo'q. Yaratish uchun F.I.Sh. ni ham bering: npm run admin:create -- ${email} "Familiya Ism"`);
  const department = await prisma.department.upsert({ where: { name: 'Administratsiya' }, create: { name: 'Administratsiya' }, update: {} });
  const position =
    (await prisma.position.findFirst({ where: { departmentId: department.id, name: 'Administrator' } })) ??
    (await prisma.position.create({ data: { name: 'Administrator', departmentId: department.id } }));
  return prisma.employee.create({
    data: { fullName, email, phone: '—', departmentId: department.id, positionId: position.id, hiredAt: today(), status: 'active' },
    include,
  });
}

async function main() {
  if (!email?.includes('@')) throw new Error('Foydalanish: npm run admin:create -- email@datagaze.uz ["Familiya Ism"]');
  const e = await findOrCreateEmployee();
  if (!isWorking(e.status)) throw new Error(`${e.fullName} hozir ishlamaydi (holat: ${e.status}) — admin qilib bo'lmaydi`);
  if (!e.role || !isFullAdminRole(e.role)) await prisma.employee.update({ where: { id: e.id }, data: { roleId: await adminRoleId() } });
  const password = await issueTemporaryPassword(prisma, e.id);
  console.log(`\nAdmin: ${e.fullName} <${e.email}>\nVaqtinchalik parol: ${password}\nBirinchi kirishda yangi parol so'raladi. Bu parol qayta ko'rsatilmaydi.\n`);
}

try {
  await main();
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
