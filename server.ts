import 'dotenv/config';
import { connectDatabase, migrate } from './server/db.js';
import { buildApp } from './server/app.js';

const db = await connectDatabase();
await migrate(db);

const app = await buildApp(db);

await app.listen({
  port: Number(process.env.PORT || 3001),
  host: process.env.HOST || '0.0.0.0'
});
