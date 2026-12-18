// Demo ma'lumotlarni bazaga yuklaydi: HR — ./seed-data/hr.ts; rollar va Sales — frontend mock'lari (../datagaze-business/src/shared/mock/{roles,sales}.ts).
// Ishga tushirish: npm run db:seed  (har safar bazani tozalab, qaytadan to'ldiradi)
import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
import type { ChecklistKind, ChecklistStatus, TimesheetStatus } from '../src/generated/prisma/enums.js';
import * as H from './seed-data/hr.js';
// @ts-ignore — frontend loyihasi (alias: prisma/tsconfig.seed.json)
import * as S from '@/shared/mock/sales';
// @ts-ignore
import * as R from '@/shared/mock/roles';
import { hashPassword } from '../src/auth/password.js';
import { today } from '../src/common/dates.js';
import { DEFAULT_WORK_TIME, dayKind, timing } from '../src/hr/attendance.js';
import { EVENT_FLOW } from '../src/hr/event-types.js';
import { generateSignals, timesheetRows } from '../src/hr/generators.js';

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

// 'YYYY-MM-DD' → @db.Date
const day = (s?: string | null) => (s ? new Date(`${s}T00:00:00Z`) : null);
// 'YYYY-MM-DD HH:mm' yoki 'YYYY-MM-DDTHH:mm' → Toshkent vaqti
const ts = (s: string) => new Date(`${s.replace(' ', 'T')}:00+05:00`);
const big = (n?: number | null) => (n == null ? null : BigInt(n));

// Xodim ID'lari UUID: mock ID (e1, e7…) → har seed'da yangi tasodifiy UUID.
// Frontenddagi Sales mock'lari xodimlarga email orqali bog'lanadi (datagaze-business: pages/sales/helpers/salesStaff.ts).
const EMP = new Map<string, string>((H.employees as any[]).map((e) => [e.id, randomUUID()]));
function eid(mockId: string): string;
function eid(mockId: string | null | undefined): string | null;
function eid(mockId: string | null | undefined) {
  if (mockId == null) return null;
  const id = EMP.get(mockId);
  if (!id) throw new Error(`Noma'lum xodim ID: ${mockId}`);
  return id;
}

async function truncateAll() {
  const rows = await prisma.$queryRawUnsafe<{ tablename: string }[]>(
    `SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`,
  );
  if (!rows.length) return;
  const list = rows.map((r) => `"public"."${r.tablename}"`).join(', ');
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${list} CASCADE`);
}

async function seedHr() {
  await prisma.department.createMany({
    data: H.departments.map((d: any) => ({ id: d.id, name: d.name })),
  });
  await prisma.position.createMany({ data: H.positions });

  // Frontend mock'ida eski "Faqat kasallik" (approveL1: 'sick') qolgan bo'lsa — endi 'hr' (HR tasdiqlovchisi)
  const legacyCan = (can: any): any => (can?.approveL1 === 'sick' ? { ...can, approveL1: 'hr' } : can);

  // Rollar xodimlardan oldin (Employee.roleId FK)
  await prisma.role.createMany({
    data: Object.entries(H.salesRoles(R.ROLES)).map(([id, r]: [string, any]) => ({
      id,
      name: r.label,
      description: r.description,
      isSystem: true,
      isActive: true,
      scope: r.scope,
      salary: r.salary ?? null,
      sales: r.sales ?? null,
      pages: r.pages,
      can: legacyCan(r.can),
    })),
  });

  await prisma.employee.createMany({
    data: H.employees.map((e: any) => ({
      id: eid(e.id),
      roleId: H.employeeRoles[e.id] ?? null,
      fullName: e.fullName,
      departmentId: e.departmentId,
      positionId: e.positionId,
      hiredAt: day(e.hiredAt)!,
      probationEnd: day(e.probationEnd),
      dismissedAt: day(e.dismissedAt),
      status: e.status,
      leaveBalance: e.leaveBalance,
      phone: e.phone,
      email: e.email,
      birthDate: day(e.birthDate),
      salary: BigInt(e.salary),
    })),
  });
  for (const e of H.employees) {
    if (e.managerId) await prisma.employee.update({ where: { id: eid(e.id) }, data: { managerId: eid(e.managerId) } });
  }
  for (const d of H.departments) {
    await prisma.department.update({ where: { id: d.id }, data: { headId: eid(d.headId) } });
  }

  await prisma.salaryHistory.createMany({
    data: Object.entries(H.salaryHistory as Record<string, any[]>).flatMap(([employeeId, rows]) =>
      rows.map((r) => ({ employeeId: eid(employeeId), date: day(r.date)!, amount: BigInt(r.amount), reason: r.reason, orderNumber: r.order })),
    ),
  });

  await prisma.candidateSource.createMany({ data: H.sources });
  // Frontend reads these from the API now (datagaze-business bec1dd7), so the seed owns them.
  const rejectReasons = ['Tajriba yetarli emas', 'Maosh kutilmasi mos emas', "Suhbatdan o'tmadi", 'Nomzod voz kechdi', 'Lokatsiya mos emas', 'Boshqa'];
  await prisma.rejectReason.createMany({ data: rejectReasons.map((name: string, i: number) => ({ name, sortOrder: i })) });
  await prisma.eventTypeConfig.createMany({ data: Object.entries(EVENT_FLOW).map(([type, c]) => ({ type: type as any, ...c })) });

  await prisma.vacancy.createMany({
    data: H.vacancies.map((v: any) => ({
      id: v.id,
      title: v.title,
      departmentId: v.departmentId,
      positionId: v.positionId,
      status: v.status,
      openedAt: day(v.openedAt),
      closedAt: day(v.closedAt),
      threshold: v.threshold,
      salaryMin: big(v.salaryMin),
      salaryMax: big(v.salaryMax),
      requestedById: eid(v.requestedBy),
      mustHave: v.mustHave,
      niceToHave: v.niceToHave,
      experience: v.experience,
      lang: v.lang,
      postText: v.postText,
      reason: v.reason ?? null,
    })),
  });

  await prisma.candidate.createMany({
    data: H.candidates.map((c: any) => ({ ...c, expectedSalary: big(c.expectedSalary) })),
  });

  await prisma.application.createMany({
    data: H.applications.map((a: any) => ({
      id: a.id,
      candidateId: a.candidateId,
      vacancyId: a.vacancyId,
      sourceId: a.sourceId,
      status: a.status,
      score: a.score,
      summary: a.summary,
      matched: a.matched,
      missing: a.missing,
      rejectReason: a.rejectReason ?? null,
      createdAt: day(a.createdAt)!,
    })),
  });

  for (const i of H.interviews) {
    await prisma.interview.create({
      data: {
        id: i.id,
        applicationId: i.applicationId,
        at: ts(i.at),
        format: i.format,
        result: i.result,
        rating: i.rating,
        participants: { connect: i.participants.map((id: string) => ({ id: eid(id) })) },
      },
    });
  }

  await prisma.inboundMessage.createMany({
    data: H.inboundMessages.map((m: any) => ({ ...m, receivedAt: ts(m.receivedAt), error: m.error ?? null })),
  });

  await prisma.event.createMany({
    data: H.events.map((e: any) => ({
      id: e.id,
      employeeId: eid(e.employeeId),
      type: e.type,
      start: day(e.start)!,
      end: day(e.end)!,
      days: e.days,
      place: e.place ?? null,
      purpose: e.purpose ?? null,
      organizer: e.organizer ?? null,
      cost: big(e.cost),
      status: e.status,
      rejectReason: e.rejectReason ?? null,
    })),
  });

  await prisma.order.createMany({
    data: H.orders.map((o: any) => ({
      id: o.id,
      number: o.number,
      type: o.type,
      employeeId: eid(o.employeeId),
      date: day(o.date)!,
      status: o.status,
      signedById: eid(o.signedBy),
      eventId: o.eventId ?? null,
      replacedBy: o.replacedBy ?? null,
    })),
  });

  const eventIds = new Set(H.events.map((e: any) => e.id));
  await prisma.report.createMany({
    data: H.reports.map((r: any) => ({
      id: r.id,
      eventId: eventIds.has(r.eventId) ? r.eventId : null,
      employeeId: eid(r.employeeId),
      due: day(r.due)!,
      submittedAt: day(r.submittedAt),
      status: r.status,
      text: r.text,
      aiSummary: r.aiSummary ?? null,
      place: r.place ?? null,
      typeName: r.typeName ?? null,
    })),
  });
  // Mock'dagi fayl nomlari — fayl o'zi yo'q (url null)
  await prisma.reportFile.createMany({
    data: H.reports.flatMap((r: any) =>
      (r.files ?? []).map((name: string, i: number) => ({ id: `rf_${r.id}_${i + 1}`, reportId: r.id, name, uploadedById: eid(r.employeeId) })),
    ),
  });

  for (const c of H.checklists) {
    await prisma.checklist.create({
      data: {
        id: c.id,
        employeeId: eid(c.employeeId),
        kind: c.kind as ChecklistKind,
        status: c.status as ChecklistStatus,
        lastDay: day(c.lastDay),
        reason: c.reason ?? null,
        items: {
          create: c.items.map((it: any, idx: number) => ({
            position: idx,
            title: it.title,
            owner: it.owner,
            due: day(it.due),
            done: it.done,
          })),
        },
      },
    });
  }

  // Davomat: noyabr oyi (dam olish kunlarisiz)
  const attendance = H.employees.flatMap((e: any) =>
    (H.attendanceFor(e.id) as any[])
      .map((d) => ({
        employeeId: eid(e.id),
        date: day(d.date)!,
        checkIn: d.in,
        checkOut: d.out,
        // Kechikish va erta ketish ish vaqtidan
        ...timing(d.in, d.out, dayKind(d.date, DEFAULT_WORK_TIME, new Set()), DEFAULT_WORK_TIME),
        absent: d.absent,
      })),
  );
  await prisma.attendance.createMany({ data: attendance });

  // Signal va tabel — generatorlar orqali (Q30): noyabr davomatidan va bugungi holatdan.
  // Avvalgi oylar (davomati yo'q) — qatorsiz, holati mock'dan
  const novDays = (H.attendanceFor(H.employees[0].id) as any[]).map((d) => d.date as string);
  await generateSignals(prisma, today(), novDays);
  for (const m of H.timesheetMonths) {
    const rows = m.month === '2026-11' ? await timesheetRows(prisma, m.month, today()) : [];
    await prisma.timesheet.create({ data: { month: m.month, status: m.status as TimesheetStatus, rows: { create: rows } } });
  }

  // The TS frontend mocks no longer carry an AI log; seed it only if they do.
  await prisma.aiLog.createMany({
    data: ((H as any).aiLog ?? []).map((l: any) => ({
      id: l.id,
      at: ts(l.at),
      action: l.action,
      entity: l.entity,
      model: l.model,
      tokens: l.tokens,
      cost: l.cost,
      status: l.status,
      by: l.by ?? null,
    })),
  });
}

async function seedSales() {
  // Sales spravochniklari: ID — mock ID (sp1, ls1, lr1), tartib — mock'dagi o'rni
  await prisma.product.createMany({
    data: S.products.map((p: any, i: number) => ({ ...p, project: p.project || null, basePrice: BigInt(p.basePrice), sortOrder: i })),
  });
  await prisma.leadSource.createMany({ data: S.leadSources.map((s: any, i: number) => ({ id: s.id, name: s.name, sortOrder: i })) });
  await prisma.lostReason.createMany({ data: S.lostReasons.map((r: any, i: number) => ({ id: r.id, name: r.name, sortOrder: i })) });
  await prisma.expenseCategory.createMany({ data: S.expenseCategories });
  await prisma.tenderStage.createMany({ data: S.tenderStages });

  await prisma.organization.createMany({
    data: S.organizations.map((o: any) => ({ ...o, inn: o.inn || null, industry: o.industry || null, region: o.region || null, address: o.address || null, phone: o.phone || null, email: o.email || null, website: o.website || null, note: o.note || null, createdAt: day(o.createdAt)! })),
  });
  await prisma.contact.createMany({ data: S.contacts.map((c: any) => ({ ...c, position: c.position || null, phone: c.phone || null, email: c.email || null })) });

  await prisma.deal.createMany({
    data: S.deals.map((d: any) => ({
      id: d.id,
      orgId: d.orgId,
      productId: d.productId,
      ownerId: eid(d.ownerId),
      stage: d.stage,
      status: d.status,
      purchaseMethod: d.purchaseMethod,
      expectedAmount: BigInt(d.expectedAmount),
      lostFrom: d.lostFrom ?? null,
      lostReasonId: d.lostReasonId ?? null,
      lostComment: d.lostComment ?? null,
      recontactDate: day(d.recontactDate),
      createdAt: day(d.createdAt)!,
      stageChangedAt: day(d.stageChangedAt)!,
    })),
  });

  await prisma.dealStageHistory.createMany({
    data: S.dealHistory.map((h: any) => ({
      dealId: h.dealId,
      from: h.from,
      to: h.to,
      at: day(h.at)!,
      byId: h.by === 'system' ? null : eid(h.by),
      comment: h.comment,
    })),
  });

  await prisma.dealTransfer.create({
    data: { dealId: 'dl9', fromId: eid('e7'), toId: eid('e8'), byId: eid('e2'), at: day('2026-11-20')!, reason: "Nilufar ta'tilga chiqdi" },
  });

  await prisma.activity.createMany({
    data: S.activities.map((a: any) => ({
      dealId: a.dealId,
      contactId: a.contactId ?? null,
      type: a.type,
      at: ts(a.at),
      result: a.result,
      participants: a.participants ?? null,
      nextStep: a.nextStep,
      nextStepDate: day(a.nextStepDate),
      byId: eid(a.by),
    })),
  });

  for (const p of S.pilots) {
    await prisma.pilot.create({
      data: {
        id: p.id,
        dealId: p.dealId,
        start: day(p.start)!,
        end: day(p.end)!,
        users: p.users,
        supportId: eid(p.supportId),
        status: p.status,
        outcome: p.outcome,
        conclusion: p.conclusion,
        extensions: {
          create: p.extensions.map((x: any) => ({
            from: day(x.from)!,
            to: day(x.to)!,
            reason: x.reason,
            at: day(x.at)!,
            byId: eid(x.by),
          })),
        },
      },
    });
  }

  for (const t of S.tenders) {
    await prisma.tender.create({
      data: {
        id: t.id,
        dealId: t.dealId,
        platform: t.platform,
        lot: t.lot,
        announcedAt: day(t.announcedAt)!,
        deadline: day(t.deadline)!,
        stageId: t.stageId,
        amount: BigInt(t.amount),
        history: {
          create: t.history.map((h: any) => ({
            fromId: h.from,
            toId: h.to,
            rollback: h.rollback,
            reason: h.reason,
            byId: eid(h.by),
            at: day(h.at)!,
          })),
        },
      },
    });
  }

  await prisma.expense.createMany({
    data: S.expenses.map((x: any) => ({
      id: x.id,
      dealId: x.dealId,
      pilotId: x.pilotId ?? null,
      tenderId: x.tenderId ?? null,
      categoryId: x.categoryId,
      amount: BigInt(x.amount),
      at: day(x.at)!,
      comment: x.comment,
      // Mock'dagi fayl nomlari soxta — chek faqat yuklash orqali qo'shiladi
      file: null,
    })),
  });

  await prisma.clickupTask.createMany({
    data: S.clickupTasks.map((c: any) => ({ ...c, syncedAt: ts(c.syncedAt) })),
  });

  // Ota shartnoma oldin (k8 → k7)
  const contracts = [...S.contracts].sort((a: any, b: any) => Number(!!a.parentId) - Number(!!b.parentId));
  await prisma.contract.createMany({
    data: contracts.map((c: any) => ({
      id: c.id,
      dealId: c.dealId,
      number: c.number,
      signedAt: day(c.signedAt),
      amount: BigInt(c.amount),
      start: day(c.start)!,
      end: day(c.end)!,
      yearNo: c.yearNo,
      parentId: c.parentId,
      file: null, // mock'dagi fayl nomlari soxta — shartnoma fayli faqat yuklash orqali
      draft: c.draft,
    })),
  });

  await prisma.payment.createMany({
    data: S.payments.map((p: any) => ({
      id: p.id,
      contractId: p.contractId,
      type: p.type,
      percent: p.percent,
      amount: BigInt(p.amount),
      due: day(p.due)!,
      paidAmount: big(p.paidAmount),
      paidAt: day(p.paidAt),
      status: p.status,
      confirmedById: eid(p.confirmedBy),
    })),
  });

  await prisma.attachment.createMany({
    data: S.attachments.map((f: any) => ({ id: f.id, dealId: f.dealId, name: f.name, size: f.size, at: day(f.at)!, byId: eid(f.by) })),
  });

  // src/store/sales.js dagi boshlang'ich audit yozuvlari
  const audit = [
    { at: '2026-12-01 16:12', by: 'e8', entity: 'payment', ref: 'py1', action: 'Avans «kutilmoqda tasdiq» deb belgilandi', deal: 'dl17' },
    { at: '2026-11-30 10:30', by: 'system', entity: 'deal', ref: 'dl23', action: 'Bosqich: Faol mijoz → Yangilanish (14 kun qoldi, R-08)', deal: 'dl23' },
    { at: '2026-11-28 10:05', by: 'e7', entity: 'deal', ref: 'dl18', action: "Bosqich: Xarid yo'li → Shartnoma", deal: 'dl18' },
    { at: '2026-11-27 18:00', by: 'e7', entity: 'pilot', ref: 'pl1', action: 'Test muddati uzaytirildi: 30 noy → 10 dek', deal: 'dl8' },
    { at: '2026-11-26 11:40', by: 'e7', entity: 'tender', ref: 'td1', action: 'Tender orqaga qaytdi: Texnik baholash → Ariza topshirildi', deal: 'dl14' },
    { at: '2026-11-20 09:00', by: 'e2', entity: 'deal', ref: 'dl9', action: "Mas'ul o'zgardi: Nilufar Qodirova → Otabek Ergashev", deal: 'dl9' },
  ];
  await prisma.auditLog.createMany({
    data: audit.map((a) => ({
      at: ts(a.at),
      byId: a.by === 'system' ? null : eid(a.by),
      entity: a.entity,
      ref: a.ref,
      action: a.action,
      dealId: a.deal,
    })),
  });
}

// Login sinovi uchun: SEED_PASSWORD berilsa, rolli xodimlar shu parol bilan kiradi. Standart parol yo'q
async function seedPasswords(password: string | undefined) {
  if (!password) return;
  const employees = await prisma.employee.findMany({ where: { roleId: { not: null } }, select: { id: true } });
  for (const { id } of employees) {
    await prisma.credential.create({ data: { employeeId: id, passwordHash: await hashPassword(password), mustChange: false } });
  }
}

async function main() {
  await truncateAll();
  await seedHr();
  await seedPasswords(process.env.SEED_PASSWORD);
  await seedSales();
  const [emp, deals, acts, att] = await Promise.all([
    prisma.employee.count(),
    prisma.deal.count(),
    prisma.activity.count(),
    prisma.attendance.count(),
  ]);
  console.log(`Seed tayyor: ${emp} xodim, ${deals} bitim, ${acts} faoliyat, ${att} davomat yozuvi`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
