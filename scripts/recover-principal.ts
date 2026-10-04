import 'dotenv/config';
import { connectDatabase } from '../server/db';
import { password, email } from '../server/validation';
import { hashPassword, audit } from '../server/security';
if (process.env.CONFIRM_PRINCIPAL_RECOVERY !== 'yes')
  throw new Error('Set CONFIRM_PRINCIPAL_RECOVERY=yes only during an authorized recovery.');
const account = email.parse(process.env.PRINCIPAL_EMAIL),
  newPassword = password.parse(process.env.PRINCIPAL_PASSWORD),
  db = await connectDatabase();
try {
  await db.transaction(async (tx) => {
    await tx.query('SELECT id FROM school_settings WHERE id=1 FOR UPDATE');
    const [u] = await tx.query("SELECT id FROM users WHERE role='PRINCIPAL' AND email=$1", [
      account,
    ]);
    if (!u) throw new Error('Principal account not found.');
    await tx.query(
      'UPDATE users SET password_hash=$1,active=true,must_change_password=true WHERE id=$2',
      [await hashPassword(newPassword), u.id],
    );
    await tx.query('DELETE FROM sessions WHERE user_id=$1', [u.id]);
    await audit(tx, null, 'principal_recovery', 'users', u.id, null, { email: account });
  });
  console.log(
    'Principal password reset. Remove the recovery variables and sign in to change the temporary password.',
  );
} finally {
  await db.close();
}
