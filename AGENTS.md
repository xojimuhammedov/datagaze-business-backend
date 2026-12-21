# AGENTS.md

## NestJS

This app's NestJS is likely newer than what you know: https://docs.nestjs.com/llms.txt indexes its docs, including the first-party packages to check before adding a library. The Nest skills in `.agents/skills/` carry checked recipes.

The project is ESM: relative imports end in `.js`, use `import.meta.dirname` (no `__dirname`), and tests run on Vitest (`vi.fn()`).

When a task says how to test, follow it. When it says nothing, cover the behaviour you change with focused tests rather than adding broad e2e suites. `npm run check` is the done-gate (tsc, lint, unit tests; CI runs the same); `npm run test:e2e` additionally needs the database.

## This project

- Frontend: `../datagaze-business` (Vite + TS, `@/` = `src/`). HR pages read everything from this API. The seed's HR data lives here, in `prisma/seed-data/hr.ts`; roles and Sales data come from the frontend's `src/shared/mock/{roles,sales}.ts`, so mock IDs (`dl8`, `k1`) are primary keys. The Sales mock is a kept, data-only file (user decision 2026-12-21: never delete it): no frontend page imports it; Sales app constants live in the frontend's `src/pages/sales/constants/sales.constants.ts`.
- Database: PostgreSQL 17 in Docker (OrbStack), host port **5433**. Prisma **7.10.1** (pinned; `prisma@latest` is an 8.x RC) with `@prisma/adapter-pg`; client generated to `src/generated/prisma`. Before migrations, seeding or e2e runs, read `docs/agents/database.md`.
- Validation: Zod schemas with `StandardSchemaValidationPipe` (`@Body({ schema })`). Money is `BigInt`, serialised to JSON numbers in `main.ts`.
- Every endpoint needs a login (`src/auth/`, global `AuthGuard`); mark exceptions with `@Public()`. The guard sets the actor from the bearer token and `@Actor()` reads it. The `x-user-id` header works only with `AUTH_DEV_HEADER=true` outside production; e2e tests turn it on, `test/auth.e2e-spec.ts` turns it off. See `docs/adr/0003-sessiya-tokeni-va-admin-bergan-parol.md`.
- Roles: `Role` model + `Employee.roleId`; permission catalog in `src/admin/permissions.ts` mirrors the frontend's `src/shared/mock/roles.ts`. Employee IDs are UUIDs (random per seed); the Sales mock refers to employees as `e1`…, and the seed maps them to UUIDs through `prisma/seed-data/hr.ts`.
- Sales stage rules live in `src/sales/deals.service.ts` and mirror `checkTransition` in the frontend's `src/pages/sales/deals/helpers/deal.helpers.ts`.

## Agent skills

### Issue tracker

Issues are local markdown files under `.scratch/<feature>/`. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default roles (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`), recorded on each issue's `Status:` line. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
