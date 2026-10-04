import 'dotenv/config';
import { connectDatabase, migrate } from '../server/db.js';
import { hashPassword, audit } from '../server/security.js';
import { email, password, text } from '../server/validation.js';
const credentials = {
  email: email.parse(process.env.PRINCIPAL_EMAIL),
  password: password.parse(process.env.PRINCIPAL_PASSWORD),
  name: text.parse(process.env.PRINCIPAL_NAME || 'Principal'),
};
const db = await connectDatabase();
try {
  await migrate(db);
  await db.transaction(async (tx) => {
    await tx.query('SELECT id FROM school_settings WHERE id=1 FOR UPDATE');
    const [existing] = await tx.query("SELECT id FROM users WHERE role='PRINCIPAL'");
    if (existing)
      throw new Error('A Principal already exists. Setup will not overwrite an account.');
    const [user] = await tx.query(
      "INSERT INTO users(email,name,role,password_hash,must_change_password) VALUES($1,$2,'PRINCIPAL',$3,false) RETURNING id",
      [credentials.email, credentials.name, await hashPassword(credentials.password)],
    );
    await audit(tx, null, 'principal_bootstrap', 'users', user.id, null, {
      email: credentials.email,
    });
  });
  console.log('Principal created. Remove PRINCIPAL_PASSWORD from your environment and sign in.');
} finally {
  await db.close();
}
