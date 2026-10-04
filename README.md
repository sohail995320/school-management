# Scholar School Management

A centralized, single-school application for admissions, student and teacher records, academic structure, attendance, timetables, examinations, published report cards, fee collection, homework, notices and reports.

The three roles are **PRINCIPAL**, **TEACHER** and **STUDENT**. The Principal handles school administration and fees. There are no administrator, accountant, parent or receptionist roles.

## Architecture

- **Frontend:** React, TypeScript, Vite, Tailwind CSS and a custom responsive component system; Lucide icons; lazy-loaded pages.
- **Backend:** Fastify on Node.js 24; explicit server authorization; validated request bodies; parameterized SQL.
- **Production database:** PostgreSQL 17 or compatible managed PostgreSQL.
- **Development and automated tests:** PGlite runs a PostgreSQL-compatible engine on the server. It is never a browser-local production database.
- **Authentication:** hashed passwords, opaque server sessions, HttpOnly cookies, CSRF checks, active-user verification on every protected request, temporary password changes and login throttling.
- **Hosting:** the Node server serves both the built frontend and `/api` from one HTTPS origin. Docker support is included.

A Node API with PostgreSQL was selected as the allowed equivalent to Supabase. It keeps account provisioning, fees, publication and authorization together, allows the same workflows to be exercised without cloud credentials, and avoids putting privileged database credentials in the browser. It needs a running server; static Firebase Hosting by itself is insufficient.

## Requirements

- Node.js 24 LTS and npm.
- A modern browser.
- PostgreSQL for production.
- PostgreSQL client tools (`pg_dump`, `pg_restore`, `psql`) for production backups and role provisioning.

## Fresh local installation

Open a terminal inside this folder:

```powershell
npm ci
Copy-Item .env.example .env
```

On macOS/Linux use `cp .env.example .env` instead. Edit `.env`:

```dotenv
APP_ORIGIN=http://localhost:5173
DATABASE_URL=
LOCAL_DB_DIR=.data/school
PRINCIPAL_NAME=Your Name
PRINCIPAL_EMAIL=your-real-email@example.com
PRINCIPAL_PASSWORD=your-own-long-private-password
```

Use your own email and a unique password of at least 12 characters. Run:

```powershell
npm run setup
npm run dev
```

Open `http://localhost:5173`. After successful setup, remove `PRINCIPAL_PASSWORD` from `.env`. Setup refuses to overwrite an existing Principal account. It does not create demonstration records.

The development UI also works at `http://127.0.0.1:5173`; only these two equivalent loopback origins are accepted in local mode. Production requires one exact HTTPS origin.

## Separate demonstration

With no `DATABASE_URL` configured and outside production:

```powershell
npm run demo
npm run dev:demo
```

This creates `.data/demo` and `.env.demo`, separate from `.data/school`. It never clears an existing database. See `START-HERE.md` for demonstration credentials. Demo setup is explicitly blocked when a production database URL or production mode is present.

## Environment variables

| Variable                                                  | Purpose                                                                  |
| --------------------------------------------------------- | ------------------------------------------------------------------------ |
| `NODE_ENV`                                                | `development` locally; `production` in deployment                        |
| `APP_ORIGIN`                                              | Exact UI origin, no trailing slash; HTTPS required in production         |
| `DATABASE_URL`                                            | Server-only PostgreSQL connection URL; mandatory in production           |
| `DATABASE_SSL`                                            | `true` to require certificate-verified database TLS                      |
| `DATABASE_CA_FILE`                                        | Optional path to a trusted provider CA certificate                       |
| `MIGRATION_DATABASE_URL`                                  | Optional owner connection for `npm run migrate` only                     |
| `BACKUP_DATABASE_URL`                                     | Optional connection for `npm run backup`                                 |
| `LOCAL_DB_DIR`                                            | Local PGlite data directory; ignored when PostgreSQL is configured       |
| `HOST` / `PORT`                                           | Listening address and port; defaults `0.0.0.0` / `3001`                  |
| `TRUST_PROXY`                                             | `1` behind exactly one trusted proxy; otherwise `false`                  |
| `PRINCIPAL_NAME`, `PRINCIPAL_EMAIL`, `PRINCIPAL_PASSWORD` | One-time setup / authorized recovery values                              |
| `CONFIRM_PRINCIPAL_RECOVERY`                              | Must equal `yes` for the recovery command                                |
| `TEST_DATABASE_URL`                                       | Optional **empty, isolated test database**, never a live school database |

Do not put secrets in variables prefixed with `VITE_`. No secret variables are needed by the frontend. If using `DATABASE_SSL=true`, omit competing SSL parameters such as `sslmode` from the URL and use the documented CA configuration.

## Commands

| Command                                 | Result                                                                 |
| --------------------------------------- | ---------------------------------------------------------------------- |
| `npm run setup`                         | Apply migrations and create the first Principal                        |
| `npm run migrate`                       | Apply versioned SQL migrations using migration credentials if provided |
| `npm run dev`                           | Run API and Vite UI for the empty/local school                         |
| `npm run demo`                          | Create or retain a separate fictional demo school                      |
| `npm run dev:demo`                      | Run the demonstration                                                  |
| `npm test`                              | Run backend security, integrity and workflow tests                     |
| `npm run typecheck`                     | Check all TypeScript sources                                           |
| `npm run build`                         | Type-check and produce the frontend in `dist`                          |
| `npm start`                             | Run the Node server, serving `dist` and the API                        |
| `npm run test:ui`                       | Run browser checks against an already running demonstration            |
| `npm run test:ui:local`                 | Start a local server and run browser checks against `dist`             |
| `npm run backup -- backups/school.dump` | Create a PostgreSQL custom-format backup                               |
| `npm run recover-principal`             | Perform explicitly configured server-side Principal recovery           |
| `npm run format`                        | Format source code and documentation                                   |

## Testing

`npm test` uses a fresh in-memory database by default and covers permissions through real HTTP handlers and SQL transactions. Never point `TEST_DATABASE_URL` at production: it is intended for an empty disposable database.

For browser tests:

```powershell
npm run demo
npm run build
npx playwright install chromium
npm run test:ui:local
```

For an existing demo server, use `npm run test:ui`. Set `UI_BASE_URL` if it is not at `http://localhost:5173`. An optional `PLAYWRIGHT_CHROMIUM_EXECUTABLE` selects an already installed Chromium binary. The browser suite changes a fictional demo phone number and an attendance status. It does not use real school data.

## Production

Read `docs/DEPLOYMENT.md`. Production startup rejects missing PostgreSQL configuration and an insecure HTTP origin. Use a private database, a restricted runtime role and a separate owner connection for migrations. The frontend and API share an origin for secure cookies and straightforward deployment.

## Project layout

- `src/pages`: role-aware feature pages.
- `src/components`: reusable forms, tables, dialogs, filters and print layouts.
- `server`: authentication, authorization, database and domain-specific API modules.
- `shared`: common types and calculation helpers.
- `migrations`: ordered relational schema, constraints, triggers and indexes.
- `scripts`: setup, migrations, recovery, backups and demo seeding.
- `tests`: HTTP/database integration tests and Playwright browser tests.
- `docs`: deployment, user guide, security decisions, requirements mapping and test report.

## Operating rules

- Attendance is one record per enrollment per day. Present and Late count as attended; Leave is excluded from the percentage denominator. Missing attendance is unrecorded, not silently treated as absent.
- Teachers work only in their assigned class, section, subject and academic year. The server checks each request.
- Marks support two decimal places. A missed exam is recorded as absent with zero marks.
- Results move from Draft to Ready to Published. Published report cards are immutable snapshots. Use a clearly named corrected examination if a published result needs correction, keeping the original for history.
- Fees use integer minor currency units. Overpayments are rejected. Partial payments and concessions are supported. Currency cannot change after the first fee is issued.
- Fee generation is idempotent for the same student, fee structure and period, including after a section transfer. Payment retries reuse a stable request ID. Payment reversal restores the balance once and retains the receipt.
- Promotion, repetition and transfer create new enrollments and retain old ones. Existing attendance and marks limit how far an enrollment end date can move backward.
- No permanent deletion is exposed for students, teachers, enrollment, attendance, marks, results or financial history. Timetable lessons can be removed with confirmation and audit logging.
- Visible lists are paginated. Relevant pages refresh every 30 seconds and on window focus. Unsaved attendance and marks forms are not auto-refreshed. This version requires a connection for official writes; offline synchronization was not part of the supplied baseline.

## Documentation

- `START-HERE.md` — shortest path to trying the system.
- `docs/USER-GUIDE.md` — daily workflows for each role.
- `docs/DEPLOYMENT.md` — production deployment and database setup.
- `docs/BACKUP-RECOVERY.md` — backup schedule and restore practice.
- `docs/SECURITY-ARCHITECTURE.md` — permissions and integrity boundaries.
- `docs/REQUIREMENTS-MAP.md` — where the approved requirements are implemented.
- `docs/TEST-REPORT.md` — checks performed and remaining deployment validation.
