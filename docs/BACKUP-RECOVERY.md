# Backup and recovery

## What to preserve

Back up the complete PostgreSQL database: users/password hashes, students, teachers, enrollment history, assignments, attendance, timetables, examinations, marks, immutable results, fees, payments, homework, notices, school settings, logo images and audit logs. Keep the source/migration version and deployment configuration separately. Store secrets in a password manager or the hosting provider’s protected configuration, not inside an ordinary project ZIP.

The school logo and document snapshots are stored in PostgreSQL; there is no separate uploaded-file store in this version. Sessions may be invalidated after recovery rather than kept usable.

## Backup policy

Use provider-managed daily backups and point-in-time recovery when available. Also keep encrypted off-server exports. A starting retention policy is 7 daily, 4 weekly and 12 monthly copies, adjusted to the school’s retention requirements and budget. Restrict access because backups contain personal, academic and financial data.

For a manual export, install the matching PostgreSQL client tools and configure `BACKUP_DATABASE_URL` (or `DATABASE_URL`) privately:

```bash
npm run backup -- backups/school.dump
```

This runs a real `pg_dump --format=custom --no-owner --no-acl`, checks its exit code and file size, and restricts local file permissions. It does not claim to upload, encrypt or schedule the backup. Configure those tasks on your host or backup service. Use client tools compatible with the server’s major version.

## Restore drill

1. Create a separate empty recovery database. Keep the live database intact.
2. Verify the backup date and checksum and select the matching code version.
3. Restore as the database owner:

```bash
pg_restore --no-owner --no-acl --exit-on-error --dbname="$RECOVERY_DATABASE_URL" backups/school.dump
```

4. Apply `scripts/grant-runtime.sql` for the new runtime role. Apply any necessary newer migrations in order.
5. Delete restored sessions with the owner connection so users sign in again:

```sql
DELETE FROM sessions;
```

6. Start a separate app against the recovered database. Confirm user counts, enrollment history, fee balances, receipt totals, published report cards and audit records.
7. Record the backup age and recovery duration. Only switch the live connection after authorized review of the recovered data.

Do a restore drill at least once before real use and regularly thereafter. A backup that has never been restored is not verified.

## Local development database

For `.data/school` or `.data/demo`, stop every server process using it. Copy the entire directory with the source version. Restore only into a separate empty location while the server is stopped. PGlite is for local evaluation/development; production startup requires PostgreSQL.

## Principal account recovery

Teachers and students use Principal-managed password resets. If the Principal cannot sign in, an authorized operator with server access can configure:

```dotenv
CONFIRM_PRINCIPAL_RECOVERY=yes
PRINCIPAL_EMAIL=the-existing-principal-email@example.com
PRINCIPAL_PASSWORD=YOUR_NEW_PRIVATE_TEMPORARY_PASSWORD
```

Then run:

```bash
npm run recover-principal
```

The command finds the existing Principal, changes its hashed password, ends its sessions, requires a password change at next sign-in and appends an audit event. It never prints the password. Remove the temporary environment values afterward. This is a maintenance action, not an extra application role.
