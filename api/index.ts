import { connectDatabase } from '../server/db.js';
import { buildApp } from '../server/app.js';

const db = await connectDatabase();
const app = await buildApp(db);

export default app;
