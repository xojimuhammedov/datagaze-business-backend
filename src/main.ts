import { StandardSchemaValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module.js';
import { PrismaExceptionFilter } from './common/prisma-exception.filter.js';
import { UPLOADS_DIR } from './hr/staff.service.js';

try {
  process.loadEnvFile();
} catch {
  // .env bo'lmasa — muhit o'zgaruvchilari tashqaridan beriladi
}

// Pul summalari BigInt — JSON'da oddiy son sifatida qaytadi
(BigInt.prototype as unknown as { toJSON: () => number }).toJSON = function (this: bigint) {
  return Number(this);
};

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  app.setGlobalPrefix('api', { exclude: ['health'] });
  // Yuklangan fayllar (xodim rasmlari): http://localhost:4000/uploads/...
  app.useStaticAssets(UPLOADS_DIR, { prefix: '/uploads', maxAge: '7d', index: false });
  app.enableCors({
    origin: (process.env.CORS_ORIGINS ?? 'http://localhost:5174').split(',').map((s) => s.trim()),
  });
  app.useGlobalPipes(new StandardSchemaValidationPipe());
  app.useGlobalFilters(new PrismaExceptionFilter());
  app.enableShutdownHooks();

  const config = new DocumentBuilder()
    .setTitle('Datagaze CRM API')
    .setDescription('HR va Sales modullari. `POST /api/auth/login` tokeni bilan: `Authorization: Bearer …`. `x-user-id` — faqat dev (AUTH_DEV_HEADER=true).')
    .setVersion('0.1.0')
    .addBearerAuth()
    .addSecurityRequirements('bearer')
    .addGlobalParameters({ in: 'header', name: 'x-user-id', required: false, schema: { type: 'string', format: 'uuid' } })
    .build();
  SwaggerModule.setup('docs', app, () => SwaggerModule.createDocument(app, config));

  const port = Number(process.env.PORT ?? 4000);
  await app.listen(port);
  console.log(`API: http://localhost:${port}/api · Swagger: http://localhost:${port}/docs`);
}
await bootstrap();
