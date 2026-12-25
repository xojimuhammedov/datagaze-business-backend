import { Controller, Get } from '@nestjs/common';
import { Public } from './auth/auth.decorators.js';
import { PrismaService } from './prisma/prisma.service.js';

@Public()
@Controller()
export class AppController {
  constructor(private readonly prisma: PrismaService) {}

  // GET /api — API haqida qisqa ma'lumot va asosiy yo'llar
  @Get()
  index() {
    return {
      name: 'Datagaze CRM API',
      version: '0.1.0',
      docs: '/docs',
      health: '/health',
      admin: ['/api/admin/roles', '/api/admin/permissions', '/api/hr/departments', '/api/hr/positions'],
      hr: ['/api/hr/employees', '/api/hr/vacancies', '/api/hr/candidates', '/api/hr/events', '/api/hr/orders', '/api/hr/dashboard', '/api/hr/approvals'],
      sales: ['/api/sales/deals', '/api/sales/organizations', '/api/sales/pilots', '/api/sales/tenders', '/api/sales/payments', '/api/sales/today', '/api/sales/reports/plus-minus'],
    };
  }

  // Liveness + baza ulanishi
  @Get('health')
  async health() {
    await this.prisma.$queryRaw`SELECT 1`;
    return { status: 'ok', db: 'up' };
  }
}
