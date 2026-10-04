import 'dotenv/config';
import { spawn } from 'node:child_process';
import { mkdir, chmod, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
const url = process.env.BACKUP_DATABASE_URL || process.env.DATABASE_URL;
if (!url)
  throw new Error(
    'Set BACKUP_DATABASE_URL or DATABASE_URL for PostgreSQL backups. For local PGlite, stop the server and copy the entire .data/school directory.',
  );
const output = resolve(
  process.argv[2] || `backups/school-${new Date().toISOString().replace(/[:.]/g, '-')}.dump`,
);
await mkdir(resolve(output, '..'), { recursive: true, mode: 0o700 });
// Pass the connection through the child environment, never shell interpolation or command output.
const result = spawn('pg_dump', ['--format=custom', '--no-owner', '--no-acl', '--file', output], {
  env: { ...process.env, PGDATABASE: url },
  stdio: ['ignore', 'inherit', 'inherit'],
  shell: false,
});
const code = await new Promise<number>((done, reject) => {
  result.on('error', reject);
  result.on('exit', (n) => done(n ?? 1));
});
if (code !== 0)
  throw new Error(`pg_dump failed (exit ${code}). No successful backup was recorded.`);
await chmod(output, 0o600);
const details = await stat(output);
if (!details.size) throw new Error('The backup is empty.');
console.log(
  `Backup created: ${output} (${details.size} bytes). Copy it to protected off-server storage and test restoration regularly.`,
);
