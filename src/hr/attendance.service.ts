import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { z } from 'zod';
import { type ActorAccess, deptScope, requireInScope } from '../common/access.js';
import { addDays, monthRange, today, ymd } from '../common/dates.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { COVERING_STATUSES, coveringEvent, DEFAULT_WORK_TIME, dayKind, monthDays, timing, type WorkTimeRule } from './attendance.js';
import { NOT_HIRED, NOT_WORKING } from './employee-status.js';
import type { attendanceQuery, holidayListQuery, holidaySchema, saveAttendanceSchema, workTimeSchema } from './hr.schemas.js';

// Tabel shu holatlarda bo'lsa oy davomati o'zgartirilmaydi (qayta ochish: closed → draft yoki returned)
const LOCKED_SHEETS = ['closed', 'sent', 'confirmed'] as const;

// Davomat (Q5), ish vaqti (Q13), bayram kunlari (Q14)
@Injectable()
export class AttendanceService {
  constructor(private readonly prisma: PrismaService) {}

  // ---------- Ish vaqti ----------
  async workTime(): Promise<WorkTimeRule> {
    const row = await this.prisma.workTime.findUnique({ where: { id: 1 } });
    return row ? { start: row.start, end: row.end, weekendDays: row.weekendDays } : DEFAULT_WORK_TIME;
  }

  async updateWorkTime(dto: z.infer<typeof workTimeSchema>) {
    const next = { ...(await this.workTime()), ...dto };
    if (next.start >= next.end) throw new BadRequestException('Ish tugash vaqti boshlanishdan keyin bo\'lishi kerak');
    await this.prisma.workTime.upsert({ where: { id: 1 }, create: { id: 1, ...next }, update: next });
    return next;
  }

  // ---------- Bayram kunlari ----------
  async holidays(q: z.infer<typeof holidayListQuery>) {
    const rows = await this.prisma.holiday.findMany({
      where: q.year ? { date: { gte: new Date(Date.UTC(q.year, 0, 1)), lt: new Date(Date.UTC(q.year + 1, 0, 1)) } } : undefined,
      orderBy: { date: 'asc' },
    });
    return rows.map((h) => ({ ...h, date: ymd(h.date) }));
  }

  async createHoliday(dto: z.infer<typeof holidaySchema>) {
    const h = await this.prisma.holiday.create({ data: dto });
    return { ...h, date: ymd(h.date) };
  }

  async removeHoliday(id: string) {
    const { count } = await this.prisma.holiday.deleteMany({ where: { id } });
    if (!count) throw new NotFoundException('Bayram kuni topilmadi');
    return { id };
  }

  private async holidaySet(from: Date, to: Date) {
    const rows = await this.prisma.holiday.findMany({ where: { date: { gte: from, lt: to } }, select: { date: true, name: true } });
    return new Map(rows.map((h) => [ymd(h.date), h.name]));
  }

  // ---------- Davomat ----------
  // Oy jadvali: har bir xodim × har bir kun. Hodisa kodi faol, hisobot kutilayotgan yoki yakunlangan hodisadan
  // hisoblanadi (HR qo'lda yozmaydi); dam olish va bayram kunlari belgilanadi.
  async attendance(q: z.infer<typeof attendanceQuery>, a: ActorAccess) {
    const [from, to] = monthRange(q.month);
    const departmentId = deptScope(a);
    const [wt, holidays, codes, employees] = await Promise.all([
      this.workTime(),
      this.holidaySet(from, to),
      this.prisma.eventTypeConfig.findMany({ select: { type: true, code: true } }),
      this.prisma.employee.findMany({
        where: {
          id: q.employeeId,
          departmentId,
          status: { notIn: [...NOT_HIRED] },
          // Bo'shatilganlar — faqat shu oyda davomati bo'lsa
          OR: [{ status: { notIn: [...NOT_WORKING] } }, { attendance: { some: { date: { gte: from, lt: to } } } }],
        },
        select: {
          id: true,
          fullName: true,
          attendance: { where: { date: { gte: from, lt: to } } },
          events: { where: { status: { in: [...COVERING_STATUSES] }, start: { lt: to }, end: { gte: from } }, select: { type: true, status: true, start: true, end: true } },
        },
        orderBy: { fullName: 'asc' },
      }),
    ]);
    const code = new Map(codes.map((c) => [c.type, c.code]));
    const days = monthDays(q.month).map((date) => ({ date, kind: dayKind(date, wt, new Set(holidays.keys())), holiday: holidays.get(date) ?? null }));
    return {
      month: q.month,
      workTime: wt,
      days,
      employees: employees.map((e) => {
        const rows = new Map(e.attendance.map((r) => [ymd(r.date), r]));
        const events = e.events.map((ev) => ({ ...ev, start: ymd(ev.start), end: ymd(ev.end) }));
        return {
          id: e.id,
          fullName: e.fullName,
          days: days.map(({ date }) => {
            const r = rows.get(date);
            const ev = coveringEvent(date, events);
            return {
              date,
              checkIn: r?.checkIn ?? null,
              checkOut: r?.checkOut ?? null,
              lateMinutes: r?.lateMinutes ?? 0,
              earlyMinutes: r?.earlyMinutes ?? 0,
              absent: r?.absent ?? false,
              eventType: ev?.type ?? null,
              code: ev ? (code.get(ev.type) ?? null) : null,
              flag: r?.flag ?? null,
            };
          }),
        };
      }),
    };
  }

  // Bir yoki bir nechta kun kiritish. Kechikish va erta ketish ish vaqtidan hisoblanadi.
  // Vaqtlarsiz va absent=false yozuv — o'sha kun davomatini o'chiradi.
  async save(dto: z.infer<typeof saveAttendanceSchema>, a: ActorAccess) {
    const keys = dto.records.map((r) => `${r.employeeId}|${r.date}`);
    if (new Set(keys).size !== keys.length) throw new BadRequestException('Bir xodimning bir kuni ikki marta kiritilgan');
    const now = ymd(today());
    if (dto.records.some((r) => r.date > now)) throw new BadRequestException('Kelajakdagi kun uchun davomat kiritilmaydi');

    const ids = [...new Set(dto.records.map((r) => r.employeeId))];
    const emps = await this.prisma.employee.findMany({ where: { id: { in: ids } }, select: { id: true, departmentId: true, status: true } });
    if (emps.length !== ids.length) throw new NotFoundException('Xodim topilmadi');
    for (const e of emps) {
      requireInScope(a, e.departmentId);
      if (NOT_HIRED.includes(e.status)) throw new BadRequestException('Ishga qabul qilinmagan xodim uchun davomat kiritilmaydi');
    }

    const months = [...new Set(dto.records.map((r) => r.date.slice(0, 7)))];
    const locked = await this.prisma.timesheet.findFirst({ where: { month: { in: months }, status: { in: [...LOCKED_SHEETS] } }, select: { month: true } });
    if (locked) throw new ConflictException(`${locked.month} tabeli yopilgan — davomatni o'zgartirish uchun tabelni qoralamaga qaytaring`);

    const dates = dto.records.map((r) => r.date).sort();
    const wt = await this.workTime();
    const last = new Date(`${dates[dates.length - 1]}T00:00:00Z`);
    const holidays = new Set((await this.holidaySet(new Date(`${dates[0]}T00:00:00Z`), addDays(last, 1))).keys());

    return this.prisma.$transaction(async (tx) => {
      const saved = [];
      for (const r of dto.records) {
        const date = new Date(`${r.date}T00:00:00Z`);
        const where = { employeeId_date: { employeeId: r.employeeId, date } };
        if (!r.checkIn && !r.checkOut && !r.absent) {
          await tx.attendance.deleteMany({ where: { employeeId: r.employeeId, date } });
          saved.push({ employeeId: r.employeeId, date: r.date, deleted: true as const });
          continue;
        }
        const data = { checkIn: r.checkIn, checkOut: r.checkOut, absent: r.absent, ...timing(r.checkIn, r.checkOut, dayKind(r.date, wt, holidays), wt) };
        const row = await tx.attendance.upsert({ where, create: { employeeId: r.employeeId, date, ...data }, update: data });
        saved.push({ ...row, date: r.date });
      }
      return saved;
    });
  }
}
