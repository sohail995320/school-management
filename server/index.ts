import 'dotenv/config';
import { connectDatabase, migrate } from './db.js';
import { buildApp } from './app.js';
const db = await connectDatabase();
await migrate(db);
const app = await buildApp(db);
await app.listen({ port: Number(process.env.PORT || 3001), host: process.env.HOST || '0.0.0.0' });
for (const signal of ['SIGINT', 'SIGTERM'])
  process.on(signal, async () => {
    await app.close();
    await db.close();
    process.exit(0);
  });
