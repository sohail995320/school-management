import 'dotenv/config';
import { connectDatabase, migrate } from '../server/db';
const db = await connectDatabase({
  url: process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL,
});
try {
  await migrate(db);
  console.log('Database migrations are up to date.');
} finally {
  await db.close();
}
