# Database workflow

Postgres 17 runs in the `datagaze-crm-db` container under OrbStack, on host port **5433** (5432 is taken on this machine).

## Gotchas

- **OrbStack must be running.** When `docker ps` says the daemon socket is missing, run `open -a OrbStack`, wait until `docker ps` answers, then `npm run db:up`.
- **New migrations: use `npm run db:migration:new -- <name>`.** `prisma migrate dev --create-only` stops on data-loss warnings when it has no TTY. The script writes the `migrate diff` SQL against the live database to `prisma/migrations/<timestamp>_<name>/`. Review the SQL (renames come out as drop and add), then `npm run db:deploy`.
- **Seed wipes everything.** `npm run db:seed` truncates and reloads. HR data comes from `prisma/seed-data/hr.ts`; roles and Sales data from the frontend mocks at `../datagaze-business/src/shared/mock/{roles,sales}.ts`. Those files use the frontend's `@/` alias, which `prisma/tsconfig.seed.json` maps. Employee IDs become new random UUIDs on each seed.
- **E2e tests need a seeded database.** They create their own rows and remove them in `afterAll`, and look employees up by email. `test/db-up.global-setup.ts` fails fast when the database is down.

## Inspecting data

`npm run db:psql -- -c 'select …'`. Quote Prisma's camelCase identifiers: `"Employee"`, `"roleId"`.
