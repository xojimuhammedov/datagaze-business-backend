import { BadRequestException, Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, Query, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { type ActorAccess, ActorAccessPipe, requireAdmin, requireValue, SetupActorPipe } from '../common/access.js';
import { Actor } from '../common/actor.js';
import { empIdParam, idParam } from '../common/zod.js';
import type { EventType } from '../generated/prisma/enums.js';
import { eventFileUpload, EventsService, type UploadedDoc } from './events.service.js';
import { HrAccessGuard, HrOpen, HrOpenForSales, HrSelfService } from './hr-access.guard.js';
import * as H from './hr.schemas.js';
import { AttendanceService } from './attendance.service.js';
import { RecruitingService } from './recruiting.service.js';
import { HrSettingsService } from './settings.service.js';
import { photoUpload, StaffService, type UploadedImage } from './staff.service.js';
import { WorkforceService } from './workforce.service.js';

type I<T extends z.ZodType> = z.infer<T>;

// Nomzod va arizalarni o'zgartirish — candidate: 'full' ('propose' faqat taklif yuboradi)
const requireCandidateEditor = (a: ActorAccess) => requireValue(a, 'candidate', ['full']);

// ---------- Tuzilma va xodimlar ----------
@ApiTags('HR · Xodimlar')
@Controller('hr')
@UseGuards(HrAccessGuard)
export class StaffController {
  constructor(
    private readonly staff: StaffService,
    private readonly ev: EventsService,
  ) {}

  // Sarlavhadagi bo'lim nomi (layout) — har qanday rolga
  @Get('departments')
  @HrOpen()
  departments(@Query({ schema: H.departmentListQuery }) q: I<typeof H.departmentListQuery>) {
    return this.staff.departments(q.active);
  }

  @Post('departments')
  createDepartment(@Body({ schema: H.departmentSchema }) body: I<typeof H.departmentSchema>, @Actor(SetupActorPipe) a: ActorAccess) {
    return this.staff.createDepartment(body, a);
  }

  @Patch('departments/:id')
  updateDepartment(@Param('id', { schema: idParam }) id: string, @Body({ schema: H.updateDepartmentSchema }) body: I<typeof H.updateDepartmentSchema>, @Actor(SetupActorPipe) a: ActorAccess) {
    return this.staff.updateDepartment(id, body, a);
  }

  @Delete('departments/:id')
  removeDepartment(@Param('id', { schema: idParam }) id: string, @Actor(SetupActorPipe) a: ActorAccess) {
    return this.staff.removeDepartment(id, a);
  }

  @Get('positions')
  positions(@Query({ schema: H.positionListQuery }) q: I<typeof H.positionListQuery>) {
    return this.staff.positions(q);
  }

  @Post('positions')
  createPosition(@Body({ schema: H.positionSchema }) body: I<typeof H.positionSchema>, @Actor(SetupActorPipe) a: ActorAccess) {
    return this.staff.createPosition(body, a);
  }

  @Patch('positions/:id')
  updatePosition(@Param('id', { schema: idParam }) id: string, @Body({ schema: H.updatePositionSchema }) body: I<typeof H.updatePositionSchema>, @Actor(SetupActorPipe) a: ActorAccess) {
    return this.staff.updatePosition(id, body, a);
  }

  @Delete('positions/:id')
  removePosition(@Param('id', { schema: idParam }) id: string, @Actor(SetupActorPipe) a: ActorAccess) {
    return this.staff.removePosition(id, a);
  }

  // Tanlov ro'yxatlari (suhbat ishtirokchilari) va dev rol almashtirgichi uchun: doirasiz, maoshsiz. :id dan oldin turishi shart
  @Get('employees/brief')
  @HrOpen()
  employeesBrief() {
    return this.staff.employeesBrief();
  }

  // Sales admin "Foydalanuvchilar" tabi ham ishlatadi
  @Get('employees')
  @HrOpenForSales('admin')
  employees(@Query({ schema: H.employeeListQuery }) q: I<typeof H.employeeListQuery>, @Actor(SetupActorPipe) a: ActorAccess) {
    return this.staff.employees(q, a);
  }

  @Get('employees/:id')
  employee(@Param('id', { schema: empIdParam }) id: string, @Actor(SetupActorPipe) a: ActorAccess) {
    return this.staff.employee(id, a);
  }

  @Post('employees')
  createEmployee(@Body({ schema: H.createEmployeeSchema }) body: H.CreateEmployee, @Actor(SetupActorPipe) a: ActorAccess) {
    return this.staff.createEmployee(body, a);
  }

  @Patch('employees/:id')
  updateEmployee(@Param('id', { schema: empIdParam }) id: string, @Body({ schema: H.updateEmployeeSchema }) body: H.UpdateEmployee, @Actor(SetupActorPipe) a: ActorAccess) {
    return this.staff.updateEmployee(id, body, a);
  }

  // Bog'langan yozuvlari (hodisa, buyruq, bitim…) bor xodim o'chirilmaydi — ishdan bo'shatiladi
  @Delete('employees/:id')
  removeEmployee(@Param('id', { schema: empIdParam }) id: string, @Actor(SetupActorPipe) a: ActorAccess) {
    return this.staff.removeEmployee(id, a);
  }

  // Rasm: multipart/form-data, maydon nomi "file" (jpg/png/webp, 5 MB gacha)
  @Post('employees/:id/photo')
  @UseInterceptors(FileInterceptor('file', photoUpload))
  uploadPhoto(@Param('id', { schema: empIdParam }) id: string, @UploadedFile() file: UploadedImage | undefined, @Actor(SetupActorPipe) a: ActorAccess) {
    if (!file) throw new BadRequestException('Rasm fayli yuborilmadi (maydon: file)');
    return this.staff.setPhoto(id, file, a);
  }

  @Delete('employees/:id/photo')
  removePhoto(@Param('id', { schema: empIdParam }) id: string, @Actor(SetupActorPipe) a: ActorAccess) {
    return this.staff.setPhoto(id, null, a);
  }

  @Post('employees/:id/salary')
  salary(@Param('id', { schema: empIdParam }) id: string, @Body({ schema: H.salaryChangeSchema }) body: I<typeof H.salaryChangeSchema>, @Actor(SetupActorPipe) a: ActorAccess) {
    return this.staff.changeSalary(id, body, a);
  }

  // Holat o'zgarmaydi: bo'shatish buyrug'i qoralamasi + offboarding cheklisti; javob — buyruq (ADR-0002)
  @Post('employees/:id/dismiss')
  dismiss(@Param('id', { schema: empIdParam }) id: string, @Body({ schema: H.dismissSchema }) body: I<typeof H.dismissSchema>, @Actor(SetupActorPipe) a: ActorAccess) {
    return this.ev.startDismissal(id, body, a);
  }

  // "Sinovdan o'tdi" (Q20, Q33)
  @Post('employees/:id/probation-pass')
  probationPass(
    @Param('id', { schema: empIdParam }) id: string,
    @Body({ schema: H.probationPassSchema }) body: I<typeof H.probationPassSchema>,
    @Actor(SetupActorPipe) a: ActorAccess,
  ) {
    return this.staff.probationPass(id, body, a);
  }
}

// ---------- Rekrutment ----------
@ApiTags('HR · Rekrutment')
@Controller('hr')
@UseGuards(HrAccessGuard)
export class RecruitingController {
  constructor(private readonly rec: RecruitingService) {}

  @Get('vacancies')
  vacancies(@Query({ schema: H.vacancyListQuery }) q: I<typeof H.vacancyListQuery>, @Actor(ActorAccessPipe) a: ActorAccess) {
    return this.rec.vacancies(q, a);
  }

  @Get('vacancies/:id')
  vacancy(@Param('id', { schema: idParam }) id: string, @Actor(ActorAccessPipe) a: ActorAccess) {
    return this.rec.vacancy(id, a);
  }

  @Post('vacancies')
  createVacancy(@Body({ schema: H.createVacancySchema }) body: H.CreateVacancy, @Actor(ActorAccessPipe) a: ActorAccess) {
    return this.rec.createVacancy(body, a);
  }

  @Patch('vacancies/:id')
  updateVacancy(
    @Param('id', { schema: idParam }) id: string,
    @Body({ schema: H.updateVacancySchema }) body: I<typeof H.updateVacancySchema>,
    @Actor(ActorAccessPipe) a: ActorAccess,
  ) {
    return this.rec.updateVacancy(id, body, a);
  }

  @Post('vacancies/:id/status')
  vacancyStatus(
    @Param('id', { schema: idParam }) id: string,
    @Body({ schema: H.vacancyStatusSchema }) body: I<typeof H.vacancyStatusSchema>,
    @Actor(ActorAccessPipe) a: ActorAccess,
  ) {
    return this.rec.setVacancyStatus(id, body, a);
  }

  // Chegara yoki mustHave o'zgargach ochiq arizalarni qayta baholash (AI-05 navbati)
  @Post('vacancies/:id/rescore')
  @HttpCode(202)
  rescore(@Param('id', { schema: idParam }) id: string, @Actor(ActorAccessPipe) a: ActorAccess) {
    return this.rec.rescore(id, a);
  }

  @Get('candidates')
  candidates(@Query({ schema: H.candidateListQuery }) q: I<typeof H.candidateListQuery>, @Actor(ActorAccessPipe) a: ActorAccess) {
    return this.rec.candidates(q, a);
  }

  @Get('candidates/:id')
  candidate(@Param('id', { schema: idParam }) id: string, @Actor(ActorAccessPipe) a: ActorAccess) {
    return this.rec.candidate(id, a);
  }

  @Post('candidates')
  createCandidate(@Body({ schema: H.createCandidateSchema }) body: H.CreateCandidate, @Actor(ActorAccessPipe) a: ActorAccess) {
    requireCandidateEditor(a);
    return this.rec.createCandidate(body);
  }

  @Patch('candidates/:id')
  updateCandidate(@Param('id', { schema: idParam }) id: string, @Body({ schema: H.updateCandidateSchema }) body: I<typeof H.updateCandidateSchema>, @Actor(ActorAccessPipe) a: ActorAccess) {
    requireCandidateEditor(a);
    return this.rec.updateCandidate(id, body);
  }

  @Post('applications')
  createApplication(@Body({ schema: H.createApplicationSchema }) body: I<typeof H.createApplicationSchema>, @Actor(ActorAccessPipe) a: ActorAccess) {
    requireCandidateEditor(a);
    return this.rec.createApplication(body);
  }

  @Post('applications/:id/status')
  applicationStatus(@Param('id', { schema: idParam }) id: string, @Body({ schema: H.applicationStatusSchema }) body: I<typeof H.applicationStatusSchema>, @Actor(ActorAccessPipe) a: ActorAccess) {
    requireCandidateEditor(a);
    return this.rec.setApplicationStatus(id, body, a);
  }

  // "Ishga olindi" (Q2, Q10): xodim "Qabul kutilmoqda" + ishga qabul buyrug'i qoralamasi + onboarding; javob — buyruq
  @Post('applications/:id/hire')
  hire(@Param('id', { schema: idParam }) id: string, @Body({ schema: H.hireSchema }) body: I<typeof H.hireSchema>, @Actor(ActorAccessPipe) a: ActorAccess) {
    requireCandidateEditor(a);
    return this.rec.hire(id, body, a);
  }

  @Post('applications/:id/interviews')
  createInterview(@Param('id', { schema: idParam }) id: string, @Body({ schema: H.createInterviewSchema }) body: I<typeof H.createInterviewSchema>, @Actor(ActorAccessPipe) a: ActorAccess) {
    requireCandidateEditor(a);
    return this.rec.createInterview(id, body, a);
  }

  // Bugungi ishlar: kun bo'yicha suhbatlar (bo'lim doirasi bilan)
  @Get('interviews')
  interviews(@Query({ schema: H.interviewListQuery }) q: I<typeof H.interviewListQuery>, @Actor(ActorAccessPipe) a: ActorAccess) {
    return this.rec.interviews(q.date, a);
  }

  @Patch('interviews/:id')
  updateInterview(@Param('id', { schema: idParam }) id: string, @Body({ schema: H.updateInterviewSchema }) body: I<typeof H.updateInterviewSchema>, @Actor(ActorAccessPipe) a: ActorAccess) {
    requireCandidateEditor(a);
    return this.rec.updateInterview(id, body);
  }

  @Get('inbox')
  inbox(@Actor(ActorAccessPipe) a: ActorAccess) {
    return this.rec.inbox(a);
  }

  @Post('inbox/:id/candidate')
  inboxCandidate(@Param('id', { schema: idParam }) id: string, @Body({ schema: H.inboxCandidateSchema }) body: I<typeof H.inboxCandidateSchema>, @Actor(ActorAccessPipe) a: ActorAccess) {
    return this.rec.inboxCandidate(id, body, a);
  }

  // "Rezyume emas"
  @Post('inbox/:id/ignore')
  inboxIgnore(@Param('id', { schema: idParam }) id: string, @Actor(ActorAccessPipe) a: ActorAccess) {
    return this.rec.inboxIgnore(id, a);
  }
}

// ---------- Hodisalar, buyruqlar, hisobotlar ----------
@ApiTags('HR · Hodisalar va buyruqlar')
@Controller('hr')
@UseGuards(HrAccessGuard)
export class EventsController {
  constructor(private readonly ev: EventsService) {}

  @Get('events')
  @HrSelfService()
  events(@Query({ schema: H.eventListQuery }) q: I<typeof H.eventListQuery>, @Actor(ActorAccessPipe) a: ActorAccess) {
    return this.ev.events(q, a);
  }

  @Get('events/:id')
  @HrSelfService()
  event(@Param('id', { schema: idParam }) id: string, @Actor(ActorAccessPipe) a: ActorAccess) {
    return this.ev.event(id, a);
  }

  @Post('events')
  @HrSelfService()
  createEvent(@Body({ schema: H.createEventSchema }) body: H.CreateEvent, @Actor(ActorAccessPipe) a: ActorAccess) {
    return this.ev.createEvent(body, a);
  }

  @Patch('events/:id')
  @HrSelfService()
  updateEvent(@Param('id', { schema: idParam }) id: string, @Body({ schema: H.updateEventSchema }) body: H.UpdateEvent, @Actor(ActorAccessPipe) a: ActorAccess) {
    return this.ev.updateEvent(id, body, a);
  }

  @Post('events/:id/submit')
  @HrSelfService()
  @HttpCode(200)
  submit(@Param('id', { schema: idParam }) id: string, @Actor(ActorAccessPipe) a: ActorAccess) {
    return this.ev.submit(id, a);
  }

  @Post('events/:id/approve')
  approve(@Param('id', { schema: idParam }) id: string, @Actor(ActorAccessPipe) a: ActorAccess) {
    return this.ev.approve(id, a);
  }

  @Post('events/:id/reject')
  reject(@Param('id', { schema: idParam }) id: string, @Body({ schema: H.rejectSchema }) body: I<typeof H.rejectSchema>, @Actor(ActorAccessPipe) a: ActorAccess) {
    return this.ev.reject(id, body.reason, a);
  }

  @Post('events/:id/cancel')
  @HrSelfService()
  cancel(@Param('id', { schema: idParam }) id: string, @Actor(ActorAccessPipe) a: ActorAccess) {
    return this.ev.cancel(id, a);
  }

  // Fayl: multipart/form-data, maydon "file" (PDF, JPG, PNG; 10 MB gacha)
  @Post('events/:id/files')
  @HrSelfService()
  @UseInterceptors(FileInterceptor('file', eventFileUpload))
  uploadEventFile(@Param('id', { schema: idParam }) id: string, @UploadedFile() file: UploadedDoc | undefined, @Actor(ActorAccessPipe) a: ActorAccess) {
    if (!file) throw new BadRequestException('Fayl yuborilmadi (maydon: file)');
    return this.ev.addFile(id, file, a);
  }

  @Delete('events/:id/files/:fileId')
  @HrSelfService()
  removeEventFile(@Param('id', { schema: idParam }) id: string, @Param('fileId', { schema: idParam }) fileId: string, @Actor(ActorAccessPipe) a: ActorAccess) {
    return this.ev.removeFile(id, fileId, a);
  }

  @Get('orders')
  orders(@Query({ schema: H.orderListQuery }) q: I<typeof H.orderListQuery>, @Actor(ActorAccessPipe) a: ActorAccess) {
    return this.ev.orders(q, a);
  }

  @Get('orders/:id')
  order(@Param('id', { schema: idParam }) id: string, @Actor(ActorAccessPipe) a: ActorAccess) {
    return this.ev.order(id, a);
  }

  @Post('orders')
  createOrder(@Body({ schema: H.createOrderSchema }) body: I<typeof H.createOrderSchema>, @Actor(ActorAccessPipe) a: ActorAccess) {
    return this.ev.createOrder(body, a);
  }

  @Patch('orders/:id')
  updateOrder(@Param('id', { schema: idParam }) id: string, @Body({ schema: H.updateOrderSchema }) body: I<typeof H.updateOrderSchema>, @Actor(ActorAccessPipe) a: ActorAccess) {
    return this.ev.updateOrder(id, body, a);
  }

  @Post('orders/:id/review')
  reviewOrder(@Param('id', { schema: idParam }) id: string, @Actor(ActorAccessPipe) a: ActorAccess) {
    return this.ev.reviewOrder(id, a);
  }

  @Post('orders/:id/sign')
  signOrder(@Param('id', { schema: idParam }) id: string, @Actor(ActorAccessPipe) a: ActorAccess) {
    return this.ev.signOrder(id, a);
  }

  @Post('orders/:id/cancel')
  cancelOrder(@Param('id', { schema: idParam }) id: string, @Body({ schema: H.cancelOrderSchema }) body: I<typeof H.cancelOrderSchema>, @Actor(ActorAccessPipe) a: ActorAccess) {
    return this.ev.cancelOrder(id, body, a);
  }

  @Get('reports')
  @HrSelfService()
  reports(@Query({ schema: H.reportListQuery }) q: I<typeof H.reportListQuery>, @Actor(ActorAccessPipe) a: ActorAccess) {
    return this.ev.reports(q, a);
  }

  @Post('reports/:id/submit')
  @HrSelfService()
  submitReport(@Param('id', { schema: idParam }) id: string, @Body({ schema: H.submitReportSchema }) body: I<typeof H.submitReportSchema>, @Actor(ActorAccessPipe) a: ActorAccess) {
    return this.ev.submitReport(id, body, a);
  }

  // Hisobot fayli: multipart/form-data, maydon "file" (PDF, JPG, PNG; 10 MB gacha) — topshirilguncha
  @Post('reports/:id/files')
  @HrSelfService()
  @UseInterceptors(FileInterceptor('file', eventFileUpload))
  uploadReportFile(@Param('id', { schema: idParam }) id: string, @UploadedFile() file: UploadedDoc | undefined, @Actor(ActorAccessPipe) a: ActorAccess) {
    if (!file) throw new BadRequestException('Fayl yuborilmadi (maydon: file)');
    return this.ev.addReportFile(id, file, a);
  }

  @Delete('reports/:id/files/:fileId')
  @HrSelfService()
  removeReportFile(@Param('id', { schema: idParam }) id: string, @Param('fileId', { schema: idParam }) fileId: string, @Actor(ActorAccessPipe) a: ActorAccess) {
    return this.ev.removeReportFile(id, fileId, a);
  }

  @Post('reports/:id/accept')
  acceptReport(@Param('id', { schema: idParam }) id: string, @Actor(ActorAccessPipe) a: ActorAccess) {
    return this.ev.reviewReport(id, true, a);
  }

  @Post('reports/:id/return')
  returnReport(@Param('id', { schema: idParam }) id: string, @Actor(ActorAccessPipe) a: ActorAccess) {
    return this.ev.reviewReport(id, false, a);
  }
}

// ---------- Davomat, tabel, signallar, cheklistlar, dashboard ----------
@ApiTags('HR · Davomat va nazorat')
@Controller('hr')
@UseGuards(HrAccessGuard)
export class WorkforceController {
  constructor(private readonly wf: WorkforceService) {}

  @Get('dashboard')
  dashboard(@Actor(ActorAccessPipe) a: ActorAccess) {
    return this.wf.dashboard(a);
  }

  // Layout (sarlavhadagi tasdiqlar soni) har qanday rol uchun so'raydi; tasdiqlovchi bo'lmasa — bo'sh ro'yxat
  @Get('approvals')
  @HrOpen()
  approvals(@Actor(ActorAccessPipe) a: ActorAccess) {
    return this.wf.approvals(a);
  }

  @Get('signals')
  signals(@Query({ schema: H.signalListQuery }) q: I<typeof H.signalListQuery>, @Actor(ActorAccessPipe) a: ActorAccess) {
    return this.wf.signals(q, a);
  }

  @Post('signals/:id/close')
  closeSignal(@Param('id', { schema: idParam }) id: string, @Body({ schema: H.closeSignalSchema }) body: I<typeof H.closeSignalSchema>, @Actor(ActorAccessPipe) a: ActorAccess) {
    return this.wf.closeSignal(id, body.note, a);
  }

  @Get('checklists')
  checklists(@Query({ schema: H.checklistListQuery }) q: I<typeof H.checklistListQuery>, @Actor(ActorAccessPipe) a: ActorAccess) {
    return this.wf.checklists(q, a);
  }

  @Get('checklists/:id')
  checklist(@Param('id', { schema: idParam }) id: string, @Actor(ActorAccessPipe) a: ActorAccess) {
    return this.wf.checklist(id, a);
  }

  @Post('checklists')
  createChecklist(@Body({ schema: H.createChecklistSchema }) body: I<typeof H.createChecklistSchema>, @Actor(ActorAccessPipe) a: ActorAccess) {
    return this.wf.createChecklist(body, a);
  }

  @Patch('checklist-items/:id')
  checklistItem(@Param('id', { schema: idParam }) id: string, @Body({ schema: H.checklistItemSchema }) body: I<typeof H.checklistItemSchema>, @Actor(ActorAccessPipe) a: ActorAccess) {
    return this.wf.setItemDone(id, body.done, a);
  }

  @Get('timesheets')
  timesheets() {
    return this.wf.timesheets();
  }

  @Get('timesheets/:month')
  timesheet(@Param('month', { schema: H.monthParam }) month: string, @Actor(ActorAccessPipe) a: ActorAccess) {
    return this.wf.timesheet(month, a);
  }

  @Post('timesheets/:month')
  buildTimesheet(@Param('month', { schema: H.monthParam }) month: string, @Actor(ActorAccessPipe) a: ActorAccess) {
    requireValue(a, 'timesheet', ['prepare', 'all']);
    return this.wf.buildTimesheet(month, a);
  }

  @Post('timesheets/:month/status')
  timesheetStatus(@Param('month', { schema: H.monthParam }) month: string, @Body({ schema: H.timesheetStatusSchema }) body: I<typeof H.timesheetStatusSchema>, @Actor(ActorAccessPipe) a: ActorAccess) {
    return this.wf.setTimesheetStatus(month, body.status, a);
  }

  @Get('dictionaries')
  dictionaries() {
    return this.wf.dictionaries();
  }

  @Post('dictionaries/sources')
  createSource(@Body({ schema: H.sourceSchema }) body: I<typeof H.sourceSchema>, @Actor(ActorAccessPipe) a: ActorAccess) {
    return this.wf.createSource(body.name, a);
  }

  @Get('ai-log')
  aiLog() {
    return this.wf.aiLog();
  }
}

// ---------- Spravochniklar: rad sabablari, hodisa turlari ----------
@ApiTags('HR · Spravochniklar')
@Controller('hr')
@UseGuards(HrAccessGuard)
export class HrSettingsController {
  constructor(private readonly settings: HrSettingsService) {}

  @Get('reject-reasons')
  rejectReasons(@Query({ schema: H.rejectReasonListQuery }) q: I<typeof H.rejectReasonListQuery>) {
    return this.settings.rejectReasons(q.active);
  }

  @Post('reject-reasons')
  createRejectReason(@Body({ schema: H.rejectReasonSchema }) body: I<typeof H.rejectReasonSchema>, @Actor(ActorAccessPipe) a: ActorAccess) {
    requireAdmin(a);
    return this.settings.createRejectReason(body);
  }

  @Patch('reject-reasons/:id')
  updateRejectReason(
    @Param('id', { schema: idParam }) id: string,
    @Body({ schema: H.updateRejectReasonSchema }) body: I<typeof H.updateRejectReasonSchema>,
    @Actor(ActorAccessPipe) a: ActorAccess,
  ) {
    requireAdmin(a);
    return this.settings.updateRejectReason(id, body);
  }

  @Delete('reject-reasons/:id')
  removeRejectReason(@Param('id', { schema: idParam }) id: string, @Actor(ActorAccessPipe) a: ActorAccess) {
    requireAdmin(a);
    return this.settings.removeRejectReason(id);
  }

  @Get('event-types')
  eventTypes(@Query({ schema: H.eventTypeListQuery }) q: I<typeof H.eventTypeListQuery>) {
    return this.settings.eventTypes(q.active);
  }

  @Patch('event-types/:type')
  updateEventType(
    @Param('type', { schema: H.eventTypeParam }) type: EventType,
    @Body({ schema: H.updateEventTypeSchema }) body: I<typeof H.updateEventTypeSchema>,
    @Actor(ActorAccessPipe) a: ActorAccess,
  ) {
    requireAdmin(a);
    return this.settings.updateEventType(type, body);
  }
}

// ---------- Davomat, ish vaqti, bayram kunlari (Q5, Q13, Q14, Q26) ----------
@ApiTags('HR · Davomat')
@Controller('hr')
@UseGuards(HrAccessGuard)
export class AttendanceController {
  constructor(private readonly att: AttendanceService) {}

  @Get('attendance')
  attendance(@Query({ schema: H.attendanceQuery }) q: I<typeof H.attendanceQuery>, @Actor(ActorAccessPipe) a: ActorAccess) {
    return this.att.attendance(q, a);
  }

  @Put('attendance')
  saveAttendance(@Body({ schema: H.saveAttendanceSchema }) body: I<typeof H.saveAttendanceSchema>, @Actor(ActorAccessPipe) a: ActorAccess) {
    requireValue(a, 'timesheet', ['prepare', 'all']);
    return this.att.save(body, a);
  }

  // Ish vaqti va bayramlar — shaxsiy ma'lumot emas, hodisa sanalari uchun har qanday rolga
  @Get('settings/work-time')
  @HrOpen()
  workTime() {
    return this.att.workTime();
  }

  @Patch('settings/work-time')
  updateWorkTime(@Body({ schema: H.workTimeSchema }) body: I<typeof H.workTimeSchema>, @Actor(ActorAccessPipe) a: ActorAccess) {
    requireAdmin(a);
    return this.att.updateWorkTime(body);
  }

  // Ish vaqti va bayramlar — shaxsiy ma'lumot emas, hodisa sanalari uchun har qanday rolga
  @Get('holidays')
  @HrOpen()
  holidays(@Query({ schema: H.holidayListQuery }) q: I<typeof H.holidayListQuery>) {
    return this.att.holidays(q);
  }

  @Post('holidays')
  createHoliday(@Body({ schema: H.holidaySchema }) body: I<typeof H.holidaySchema>, @Actor(ActorAccessPipe) a: ActorAccess) {
    requireAdmin(a);
    return this.att.createHoliday(body);
  }

  @Delete('holidays/:id')
  removeHoliday(@Param('id', { schema: idParam }) id: string, @Actor(ActorAccessPipe) a: ActorAccess) {
    requireAdmin(a);
    return this.att.removeHoliday(id);
  }
}
