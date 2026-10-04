import { spawn } from 'node:child_process';
import { connectDatabase, migrate } from '../server/db';
import { buildApp } from '../server/app';
process.env.NODE_ENV = 'development';
process.env.DATABASE_URL = '';
process.env.LOCAL_DB_DIR = '.data/demo';
process.env.APP_ORIGIN = 'http://127.0.0.1:3001';
process.env.UI_BASE_URL = process.env.APP_ORIGIN;
const db = await connectDatabase();
await migrate(db);
const app = await buildApp(db, { testing: true });
await app.listen({ port: 3001, host: '127.0.0.1' });
try {
  const child = spawn(
    process.execPath,
    ['node_modules/playwright/cli.js', 'test', ...process.argv.slice(2)],
    { stdio: 'inherit', env: process.env },
  );
  const code = await new Promise<number>((resolve) =>
    child.on('exit', (code) => resolve(code ?? 1)),
  );
  process.exitCode = code;
} finally {
  await app.close();
  await db.close();
}
