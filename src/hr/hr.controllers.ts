import { BadRequestException, Body, Controller, Delete, Get, Param, Patch, Post, Query, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { Actor, requireActor } from '../common/actor.js';
import { empIdParam, idParam } from '../common/zod.js';
import { EventsService } from './events.service.js';
import * as H from './hr.schemas.js';
import { RecruitingService } from './recruiting.service.js';
import { photoUpload, StaffService, type UploadedImage } from './staff.service.js';
import { WorkforceService } from './workforce.service.js';

type I<T extends z.ZodType> = z.infer<T>;

// ---------- Tuzilma va xodimlar ----------
@ApiTags('HR · Xodimlar')
@Controller('hr')
export class StaffController {
  constructor(private readonly staff: StaffService) {}

  @Get('departments')
  departments(@Query({ schema: H.departmentListQuery }) q: I<typeof H.departmentListQuery>) {
    return this.staff.departments(q.active);
  }

  @Post('departments')
  createDepartment(@Body({ schema: H.departmentSchema }) body: I<typeof H.departmentSchema>) {
    return this.staff.createDepartment(body);
  }

  @Patch('departments/:id')
  updateDepartment(@Param('id', { schema: idParam }) id: string, @Body({ schema: H.updateDepartmentSchema }) body: I<typeof H.updateDepartmentSchema>) {
    return this.staff.updateDepartment(id, body);
  }

  @Delete('departments/:id')
  removeDepartment(@Param('id', { schema: idParam }) id: string) {
    return this.staff.removeDepartment(id);
  }

  @Get('positions')
  positions(@Query({ schema: H.positionListQuery }) q: I<typeof H.positionListQuery>) {
    return this.staff.positions(q);
  }

  @Post('positions')
  createPosition(@Body({ schema: H.positionSchema }) body: I<typeof H.positionSchema>) {
    return this.staff.createPosition(body);
  }

  @Patch('positions/:id')
  updatePosition(@Param('id', { schema: idParam }) id: string, @Body({ schema: H.updatePositionSchema }) body: I<typeof H.updatePositionSchema>) {
    return this.staff.updatePosition(id, body);
  }

  @Delete('positions/:id')
  removePosition(@Param('id', { schema: idParam }) id: string) {
    return this.staff.removePosition(id);
  }

  @Get('employees')
  employees(@Query({ schema: H.employeeListQuery }) q: I<typeof H.employeeListQuery>) {
    return this.staff.employees(q);
  }

  @Get('employees/:id')
  employee(@Param('id', { schema: empIdParam }) id: string) {
    return this.staff.employee(id);
  }

  @Post('employees')
  createEmployee(@Body({ schema: H.createEmployeeSchema }) body: H.CreateEmployee) {
    return this.staff.createEmployee(body);
  }

  @Patch('employees/:id')
  updateEmployee(@Param('id', { schema: empIdParam }) id: string, @Body({ schema: H.updateEmployeeSchema }) body: H.UpdateEmployee) {
    return this.staff.updateEmployee(id, body);
  }

  // Bog'langan yozuvlari (hodisa, buyruq, bitim…) bor xodim o'chirilmaydi — ishdan bo'shatiladi
  @Delete('employees/:id')
  removeEmployee(@Param('id', { schema: empIdParam }) id: string) {
    return this.staff.removeEmployee(id);
  }

  // Rasm: multipart/form-data, maydon nomi "file" (jpg/png/webp, 5 MB gacha)
  @Post('employees/:id/photo')
  @UseInterceptors(FileInterceptor('file', photoUpload))
  uploadPhoto(@Param('id', { schema: empIdParam }) id: string, @UploadedFile() file: UploadedImage | undefined) {
    if (!file) throw new BadRequestException('Rasm fayli yuborilmadi (maydon: file)');
    return this.staff.setPhoto(id, file);
  }

  @Delete('employees/:id/photo')
  removePhoto(@Param('id', { schema: empIdParam }) id: string) {
    return this.staff.setPhoto(id, null);
  }

  @Post('employees/:id/salary')
  salary(@Param('id', { schema: empIdParam }) id: string, @Body({ schema: H.salaryChangeSchema }) body: I<typeof H.salaryChangeSchema>) {
    return this.staff.changeSalary(id, body);
  }

  @Post('employees/:id/dismiss')
  dismiss(@Param('id', { schema: empIdParam }) id: string, @Body({ schema: H.dismissSchema }) body: I<typeof H.dismissSchema>) {
    return this.staff.dismiss(id, body);
  }
}

// ---------- Rekrutment ----------
@ApiTags('HR · Rekrutment')
@Controller('hr')
export class RecruitingController {
  constructor(private readonly rec: RecruitingService) {}

  @Get('vacancies')
  vacancies(@Query({ schema: H.vacancyListQuery }) q: I<typeof H.vacancyListQuery>) {
    return this.rec.vacancies(q);
  }

  @Get('vacancies/:id')
  vacancy(@Param('id', { schema: idParam }) id: string) {
    return this.rec.vacancy(id);
  }

  @Post('vacancies')
  createVacancy(@Body({ schema: H.createVacancySchema }) body: H.CreateVacancy, @Actor() actor: string | null) {
    return this.rec.createVacancy(body, requireActor(actor));
  }

  @Patch('vacancies/:id')
  updateVacancy(@Param('id', { schema: idParam }) id: string, @Body({ schema: H.updateVacancySchema }) body: I<typeof H.updateVacancySchema>) {
    return this.rec.updateVacancy(id, body);
  }

  @Post('vacancies/:id/status')
  vacancyStatus(@Param('id', { schema: idParam }) id: string, @Body({ schema: H.vacancyStatusSchema }) body: I<typeof H.vacancyStatusSchema>) {
    return this.rec.setVacancyStatus(id, body);
  }

  @Get('candidates')
  candidates(@Query({ schema: H.candidateListQuery }) q: I<typeof H.candidateListQuery>) {
    return this.rec.candidates(q);
  }

  @Get('candidates/:id')
  candidate(@Param('id', { schema: idParam }) id: string) {
    return this.rec.candidate(id);
  }

  @Post('candidates')
  createCandidate(@Body({ schema: H.createCandidateSchema }) body: H.CreateCandidate) {
    return this.rec.createCandidate(body);
  }

  @Patch('candidates/:id')
  updateCandidate(@Param('id', { schema: idParam }) id: string, @Body({ schema: H.updateCandidateSchema }) body: I<typeof H.updateCandidateSchema>) {
    return this.rec.updateCandidate(id, body);
  }

  @Post('applications')
  createApplication(@Body({ schema: H.createApplicationSchema }) body: I<typeof H.createApplicationSchema>) {
    return this.rec.createApplication(body);
  }

  @Post('applications/:id/status')
  applicationStatus(@Param('id', { schema: idParam }) id: string, @Body({ schema: H.applicationStatusSchema }) body: I<typeof H.applicationStatusSchema>) {
    return this.rec.setApplicationStatus(id, body);
  }

  @Post('applications/:id/interviews')
  createInterview(@Param('id', { schema: idParam }) id: string, @Body({ schema: H.createInterviewSchema }) body: I<typeof H.createInterviewSchema>) {
    return this.rec.createInterview(id, body);
  }

  @Patch('interviews/:id')
  updateInterview(@Param('id', { schema: idParam }) id: string, @Body({ schema: H.updateInterviewSchema }) body: I<typeof H.updateInterviewSchema>) {
    return this.rec.updateInterview(id, body);
  }

  @Get('inbox')
  inbox() {
    return this.rec.inbox();
  }
}

// ---------- Hodisalar, buyruqlar, hisobotlar ----------
@ApiTags('HR · Hodisalar va buyruqlar')
@Controller('hr')
export class EventsController {
  constructor(private readonly ev: EventsService) {}

  @Get('events')
  events(@Query({ schema: H.eventListQuery }) q: I<typeof H.eventListQuery>) {
    return this.ev.events(q);
  }

  @Get('events/:id')
  event(@Param('id', { schema: idParam }) id: string) {
    return this.ev.event(id);
  }

  @Post('events')
  createEvent(@Body({ schema: H.createEventSchema }) body: H.CreateEvent) {
    return this.ev.createEvent(body);
  }

  @Post('events/:id/approve')
  approve(@Param('id', { schema: idParam }) id: string) {
    return this.ev.approve(id);
  }

  @Post('events/:id/reject')
  reject(@Param('id', { schema: idParam }) id: string, @Body({ schema: H.rejectSchema }) body: I<typeof H.rejectSchema>) {
    return this.ev.reject(id, body.reason);
  }

  @Post('events/:id/cancel')
  cancel(@Param('id', { schema: idParam }) id: string) {
    return this.ev.cancel(id);
  }

  @Get('orders')
  orders(@Query({ schema: H.orderListQuery }) q: I<typeof H.orderListQuery>) {
    return this.ev.orders(q);
  }

  @Get('orders/:id')
  order(@Param('id', { schema: idParam }) id: string) {
    return this.ev.order(id);
  }

  @Post('orders')
  createOrder(@Body({ schema: H.createOrderSchema }) body: I<typeof H.createOrderSchema>) {
    return this.ev.createOrder(body);
  }

  @Post('orders/:id/review')
  reviewOrder(@Param('id', { schema: idParam }) id: string) {
    return this.ev.reviewOrder(id);
  }

  @Post('orders/:id/sign')
  signOrder(@Param('id', { schema: idParam }) id: string, @Actor() actor: string | null) {
    return this.ev.signOrder(id, requireActor(actor));
  }

  @Post('orders/:id/cancel')
  cancelOrder(@Param('id', { schema: idParam }) id: string, @Body({ schema: H.cancelOrderSchema }) body: I<typeof H.cancelOrderSchema>) {
    return this.ev.cancelOrder(id, body);
  }

  @Get('reports')
  reports(@Query({ schema: H.reportListQuery }) q: I<typeof H.reportListQuery>) {
    return this.ev.reports(q);
  }

  @Post('reports/:id/submit')
  submitReport(@Param('id', { schema: idParam }) id: string, @Body({ schema: H.submitReportSchema }) body: I<typeof H.submitReportSchema>) {
    return this.ev.submitReport(id, body);
  }

  @Post('reports/:id/accept')
  acceptReport(@Param('id', { schema: idParam }) id: string) {
    return this.ev.reviewReport(id, true);
  }

  @Post('reports/:id/return')
  returnReport(@Param('id', { schema: idParam }) id: string) {
    return this.ev.reviewReport(id, false);
  }
}

// ---------- Davomat, tabel, signallar, cheklistlar, dashboard ----------
@ApiTags('HR · Davomat va nazorat')
@Controller('hr')
export class WorkforceController {
  constructor(private readonly wf: WorkforceService) {}

  @Get('dashboard')
  dashboard() {
    return this.wf.dashboard();
  }

  @Get('approvals')
  approvals() {
    return this.wf.approvals();
  }

  @Get('signals')
  signals(@Query({ schema: H.signalListQuery }) q: I<typeof H.signalListQuery>) {
    return this.wf.signals(q);
  }

  @Post('signals/:id/close')
  closeSignal(@Param('id', { schema: idParam }) id: string, @Body({ schema: H.closeSignalSchema }) body: I<typeof H.closeSignalSchema>) {
    return this.wf.closeSignal(id, body.note);
  }

  @Get('checklists')
  checklists(@Query({ schema: H.checklistListQuery }) q: I<typeof H.checklistListQuery>) {
    return this.wf.checklists(q);
  }

  @Get('checklists/:id')
  checklist(@Param('id', { schema: idParam }) id: string) {
    return this.wf.checklist(id);
  }

  @Post('checklists')
  createChecklist(@Body({ schema: H.createChecklistSchema }) body: I<typeof H.createChecklistSchema>) {
    return this.wf.createChecklist(body);
  }

  @Patch('checklist-items/:id')
  checklistItem(@Param('id', { schema: idParam }) id: string, @Body({ schema: H.checklistItemSchema }) body: I<typeof H.checklistItemSchema>) {
    return this.wf.setItemDone(id, body.done);
  }

  @Get('attendance')
  attendance(@Query({ schema: H.attendanceQuery }) q: I<typeof H.attendanceQuery>) {
    return this.wf.attendance(q);
  }

  @Get('timesheets')
  timesheets() {
    return this.wf.timesheets();
  }

  @Get('timesheets/:month')
  timesheet(@Param('month', { schema: H.monthParam }) month: string) {
    return this.wf.timesheet(month);
  }

  @Post('timesheets/:month/status')
  timesheetStatus(@Param('month', { schema: H.monthParam }) month: string, @Body({ schema: H.timesheetStatusSchema }) body: I<typeof H.timesheetStatusSchema>) {
    return this.wf.setTimesheetStatus(month, body.status);
  }

  @Get('dictionaries')
  dictionaries() {
    return this.wf.dictionaries();
  }

  @Post('dictionaries/sources')
  createSource(@Body({ schema: H.sourceSchema }) body: I<typeof H.sourceSchema>) {
    return this.wf.createSource(body.name);
  }

  @Get('ai-log')
  aiLog() {
    return this.wf.aiLog();
  }
}
