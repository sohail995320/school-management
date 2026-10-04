# Security and architecture

## Application boundary

Scholar is a single-school application. React communicates with a same-origin Fastify API; only the server connects to PostgreSQL. Production records are shared across authorized devices, never kept as a browser-local database. PGlite supplies a separate, server-side local database for development and evaluation. Production startup requires `DATABASE_URL` and an HTTPS `APP_ORIGIN`.

This is the PostgreSQL plus application-server equivalent permitted by the requirements. Centralizing authorization, transactions, publication and receipt creation in one API makes these operations reviewable and atomic. It needs a Node-capable host; a static hosting upload alone is insufficient.

The SQL tables are private backend tables. This project does **not** implement Supabase browser access or database RLS for individual school users. Do not expose its database through a public Data API. The runtime database identity represents the trusted server, while the API authenticates and authorizes each school user.

## Exactly three application roles

| Operation                                       | Principal                      | Teacher                                                   | Student                                  |
| ----------------------------------------------- | ------------------------------ | --------------------------------------------------------- | ---------------------------------------- |
| Configure years, classes, sections and subjects | Manage                         | Read relevant academic metadata                           | Read relevant academic metadata          |
| Admit/edit students, manage staff and accounts  | Manage                         | Assigned roster, with private contact fields excluded     | Own profile and history                  |
| Record attendance                               | All classes in open years      | Assigned class/section, within the configured edit window | Read own attendance                      |
| Enter marks                                     | Open draft examinations        | Assigned year/class/section/subject, draft only           | No marks entry                           |
| Publish report cards                            | Yes, after completeness checks | No                                                        | Read own published snapshots             |
| Manage fee structures, concessions and payments | Yes                            | No financial access                                       | Read own balances, payments and receipts |
| Manage homework                                 | All assignments                | Own active teaching assignments                           | Read enrollment-matched homework         |
| Publish notices                                 | Yes                            | Read matching published notices                           | Read matching published notices          |
| Reports, school settings, audit history         | Yes                            | Scoped academic screens only                              | Own information only                     |

Server authorization applies to direct API requests as well as the UI. Teacher access derives from relational assignments. Student access derives from the authenticated account's student ID, never a trusted browser-supplied ID. Administrative scripts are maintenance tools; they do not create another application role.

## Authentication and sessions

- No public sign-up. The Principal provisions staff/student accounts and temporary passwords.
- Passwords are salted and hashed with Node's `scrypt`; comparisons use `timingSafeEqual`. Passwords have a 12-character minimum and a 128-character maximum.
- A random 256-bit opaque session token is stored in an HttpOnly, SameSite=Lax cookie, with Secure enabled in production. Only its SHA-256 digest is stored in PostgreSQL. Sessions expire after eight hours.
- The API checks account activity and session validity on every authenticated request. Writes recheck the session after acquiring the transaction lock. Deactivation and password reset end affected sessions.
- A temporary-password account must change its password before accessing school records. Changing a password revokes its other sessions.
- Login uses a generic error for unknown, incorrect or disabled accounts, a dummy password hash for unknown accounts, per-IP throttling and a database-backed failed-attempt counter per email.
- Unsafe requests require the configured Origin and JSON content type. Authenticated writes also require the session's CSRF token. No tokens or passwords are persisted in browser local storage.

Use a unique Principal password and protect server maintenance access. MFA, email reset delivery and SSO are not implemented; the supplied baseline uses Principal-managed account recovery.

## Validation and database integrity

Zod validates request bodies. SQL uses bound parameters; dynamic table/column names are drawn from fixed application definitions. Dates, monetary precision, grades, subject maxima, linked academic entities and status transitions are validated on the server. Database constraints independently enforce important relationships and ranges.

The schema has unique admission/employee numbers, one user per linked profile, class/section composite relationships, teaching assignments, enrollment history, attendance session uniqueness, marks tied to their examination and enrollment, and student-linked financial obligations. SQL migrations install indexes, foreign keys, checks and protection triggers.

Archived years stay queryable. Promotions, repetitions and transfers create new enrollments instead of overwriting old class membership. Ending an enrollment before existing attendance or marks is rejected. The application exposes no permanent deletion for student, teacher, attendance, enrollment, marks, result or financial history. Timetable removal is confirmed and audited.

## Transactions and concurrent edits

Authenticated domain writes run inside a transaction and lock the singleton school-settings row. This deliberately serializes writes for one school, preventing promotion, timetable, publication and financial checks from racing each other. Attendance and marks additionally carry row versions: a stale form receives a conflict instead of silently replacing another person's changes. Bulk submissions either commit together or roll back together.

Fee balances are computed from fixed obligations, concessions and non-reversed payments. All monetary amounts use integer minor currency units. A payment request UUID provides idempotency, and a database trigger also locks its obligation and rejects overpayment. A reversal can happen once, preserves the original payment and requires a reason. Receipt numbers are unique database-generated numbers, not a promise of gapless numbering.

This conservative locking strategy favors correctness over maximum write throughput. Lists are paginated, lookup results are bounded, exports are capped at 10,000 rows, and attendance/marks batches at 250 students. Production sizing and concurrent-school-user load must be measured against the actual host; the project is not a multi-tenant service.

## Immutable documents and audit

Published results store student, school, subject, grading and marks snapshots. Receipts store the corresponding financial and identity snapshot. Later changes to a name, school setting or fee structure do not rewrite those documents. Database triggers prevent changing published snapshots and payment identity/amount fields. Corrections use a new clearly labeled examination or a payment reversal plus a correct payment.

Important changes append actor, time, action, entity and before/after data to the audit table. Password changes record the action without password values or hashes. Audit and published-result records have no update/delete grants for the runtime role and have protective triggers. A database owner can bypass application safeguards, so owner credentials must remain restricted and separate from the web service.

## Browser and operational protections

The production server sets Helmet security headers and a same-origin Content Security Policy. React renders user-entered text without raw HTML. Logo uploads are bounded PNG/JPEG/WebP data URLs. CSV cells beginning with formula markers or leading whitespace followed by a formula marker are quoted safely for spreadsheet use. API responses use `Cache-Control: no-store`.

The error handler converts validation and common constraint failures into useful messages; unexpected errors are logged server-side and return a generic message. Request logging redacts authentication headers/cookies. Deployment should restrict log access and retention; unexpected database errors can still contain diagnostic data.

Follow `DEPLOYMENT.md` for a private database, verified database TLS, HTTPS, correct trusted-proxy settings, a restricted runtime role and separate migration credentials. Follow `BACKUP-RECOVERY.md` for exports and restore drills. No actual hosting account, TLS certificate, scheduled backup or external PostgreSQL restore was configured during development.

## Source map

| Concern                                              | Main implementation           |
| ---------------------------------------------------- | ----------------------------- |
| HTTP boundary, origin/CSRF, sessions, error handling | `server/app.ts`               |
| Passwords and scope checks                           | `server/security.ts`          |
| Shared validation                                    | `server/validation.ts`        |
| Database adapters and migrations                     | `server/db.ts`, `migrations/` |
| Enrollment, profiles and accounts                    | `server/people.ts`            |
| Academic relationships and timetable                 | `server/academics.ts`         |
| Attendance, marks, publication and communication     | `server/learning.ts`          |
| Obligations, concessions, receipts and reversals     | `server/finance.ts`           |
| Dashboards, reports and CSV exports                  | `server/views.ts`             |
| Deployment permissions                               | `scripts/grant-runtime.sql`   |

Framework references: [Fastify validation](https://fastify.dev/docs/latest/Reference/Validation-and-Serialization/), [PostgreSQL locking](https://www.postgresql.org/docs/17/explicit-locking.html), [PGlite documentation](https://pglite.dev/docs/).
