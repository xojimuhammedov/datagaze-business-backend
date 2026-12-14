import { connect } from 'node:net';

// E2e tests run against the seeded Postgres container; fail fast with the fix when it is down.
export default async function () {
  try {
    process.loadEnvFile();
  } catch {
    /* from environment */
  }
  const url = new URL(
    process.env.DATABASE_URL ?? 'postgresql://localhost:5433',
  );
  const port = Number(url.port || 5432);
  const up = await new Promise<boolean>((resolve) => {
    const socket = connect({ host: url.hostname, port, timeout: 1500 });
    socket.once('connect', () => (socket.destroy(), resolve(true)));
    socket.once('error', () => resolve(false));
    socket.once('timeout', () => (socket.destroy(), resolve(false)));
  });
  if (!up) {
    throw new Error(
      `Postgres is not reachable at ${url.hostname}:${port}. Start OrbStack, then \`npm run db:up\` (and \`npm run db:seed\` on a fresh database).`,
    );
  }
}
