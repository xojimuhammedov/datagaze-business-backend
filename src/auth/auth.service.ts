import { BadRequestException, ForbiddenException, HttpException, HttpStatus, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { isWorking } from '../hr/employee-status.js';
import type { EmployeeStatus } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { hashPassword, hashToken, newToken, temporaryPassword, verifyPassword } from './password.js';

export const SESSION_HOURS = 12;
const MAX_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

const WRONG = "Email yoki parol noto'g'ri";

// Tizimga kira oladigan xodim: ishlayotgan (ADR-0002) va faol rolli
type LoginSubject = { status: EmployeeStatus; role: { isActive: boolean } | null };
export const canLogin = (e: LoginSubject) => isWorking(e.status) && !!e.role?.isActive;

// x-user-id sarlavhasi (rol almashtirgich) — faqat dev: aniq yoqilgan va production emas
export const devHeaderEnabled = (env: NodeJS.ProcessEnv = process.env) => env.AUTH_DEV_HEADER === 'true' && env.NODE_ENV !== 'production';

@Injectable()
export class AuthService {
  readonly devHeader = devHeaderEnabled();
  // Email topilmaganda ham xesh hisoblanadi — javob vaqti hisob borligini oshkor qilmasin
  private readonly dummyHash = hashPassword(newToken());

  constructor(private readonly prisma: PrismaService) {}

  async login(email: string, password: string) {
    // Prisma'ning insensitive `equals` i ILIKE ishlatadi (`_` va `%` — niqob), shuning uchun aniq tenglik qayta tekshiriladi
    const found = await this.prisma.employee.findMany({
      where: { email: { equals: email, mode: 'insensitive' } },
      select: { id: true, email: true, status: true, role: { select: { isActive: true } }, credential: { select: { employeeId: true } } },
    });
    const e = found.find((x) => x.email.toLowerCase() === email.toLowerCase());
    if (!e?.credential) {
      await verifyPassword(password, await this.dummyHash);
      throw new UnauthorizedException(WRONG);
    }
    await this.checkPassword(e.id, password, () => new UnauthorizedException(WRONG));
    if (!canLogin(e)) throw new ForbiddenException(isWorking(e.status) ? "Sizga faol rol biriktirilmagan — administratorga murojaat qiling" : 'Hisobingiz faol emas');

    const token = newToken();
    const expiresAt = new Date(Date.now() + SESSION_HOURS * 3_600_000);
    await this.prisma.$transaction([
      this.prisma.session.deleteMany({ where: { expiresAt: { lte: new Date() } } }),
      this.prisma.session.create({ data: { tokenHash: hashToken(token), employeeId: e.id, expiresAt } }),
    ]);
    return { token, expiresAt };
  }

  // Parolni tekshiradi; ketma-ket 5 xatodan keyin hisob 15 daqiqa qulflanadi
  private async checkPassword(employeeId: string, password: string, wrong: () => HttpException) {
    const c = await this.prisma.credential.findUniqueOrThrow({ where: { employeeId } });
    if (c.lockedUntil && c.lockedUntil > new Date()) {
      throw new HttpException(`Juda ko'p xato urinish. ${LOCK_MINUTES} daqiqadan keyin qayta urinib ko'ring`, HttpStatus.TOO_MANY_REQUESTS);
    }
    if (await verifyPassword(password, c.passwordHash)) {
      if (c.failedAttempts) await this.prisma.credential.update({ where: { employeeId }, data: { failedAttempts: 0, lockedUntil: null } });
      return;
    }
    const { failedAttempts } = await this.prisma.credential.update({ where: { employeeId }, data: { failedAttempts: { increment: 1 } } });
    if (failedAttempts >= MAX_ATTEMPTS) {
      await this.prisma.credential.update({ where: { employeeId }, data: { failedAttempts: 0, lockedUntil: new Date(Date.now() + LOCK_MINUTES * 60_000) } });
    }
    throw wrong();
  }

  // Har so'rovda: sessiya amalda va xodim hali kira oladimi (bo'shatilgan yoki roli olingan — darhol chiqadi)
  async session(token: string) {
    const s = await this.prisma.session.findUnique({
      where: { tokenHash: hashToken(token) },
      select: { expiresAt: true, employee: { select: { id: true, status: true, role: { select: { isActive: true } }, credential: { select: { mustChange: true } } } } },
    });
    if (!s || s.expiresAt <= new Date() || !s.employee.credential || !canLogin(s.employee)) return null;
    return { employeeId: s.employee.id, mustChange: s.employee.credential.mustChange };
  }

  async me(employeeId: string) {
    const { role, credential, ...employee } = await this.prisma.employee.findUniqueOrThrow({
      where: { id: employeeId },
      select: {
        id: true, fullName: true, email: true, departmentId: true, positionId: true, roleId: true, status: true, photoUrl: true,
        role: true,
        credential: { select: { mustChange: true } },
      },
    });
    return { employee, role, mustChangePassword: credential?.mustChange ?? false };
  }

  async logout(token: string) {
    await this.prisma.session.deleteMany({ where: { tokenHash: hashToken(token) } });
  }

  // O'z parolini almashtirish: boshqa qurilmalardagi sessiyalar yopiladi
  async changePassword(employeeId: string, token: string, current: string, next: string) {
    await this.checkPassword(employeeId, current, () => new BadRequestException("Joriy parol noto'g'ri"));
    const passwordHash = await hashPassword(next);
    await this.prisma.$transaction([
      this.prisma.credential.update({ where: { employeeId }, data: { passwordHash, mustChange: false } }),
      this.prisma.session.deleteMany({ where: { employeeId, tokenHash: { not: hashToken(token) } } }),
    ]);
  }

  // Admin: vaqtinchalik parol (birinchi marta yoki unutilganda). Parol faqat shu javobda ko'rinadi
  async resetPassword(employeeId: string) {
    const e = await this.prisma.employee.findUnique({ where: { id: employeeId }, select: { status: true, role: { select: { isActive: true } } } });
    if (!e) throw new NotFoundException('Xodim topilmadi');
    if (!isWorking(e.status)) throw new BadRequestException("Ishlamayotgan xodimga parol berib bo'lmaydi");
    if (!canLogin(e)) throw new BadRequestException('Avval xodimga faol rol biriktiring');
    return { password: await issueTemporaryPassword(this.prisma, employeeId) };
  }
}

// Vaqtinchalik parol yozadi, qulfni ochadi va barcha sessiyalarni yopadi (admin:create buyrug'i ham ishlatadi)
export async function issueTemporaryPassword(prisma: Pick<PrismaService, 'credential' | 'session' | '$transaction'>, employeeId: string): Promise<string> {
  const password = temporaryPassword();
  const data = { passwordHash: await hashPassword(password), mustChange: true, failedAttempts: 0, lockedUntil: null };
  await prisma.$transaction([
    prisma.credential.upsert({ where: { employeeId }, create: { employeeId, ...data }, update: data }),
    prisma.session.deleteMany({ where: { employeeId } }),
  ]);
  return password;
}
