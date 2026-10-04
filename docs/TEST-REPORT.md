# Verification report

Verification date: 4 October 2026. All data used was fictional test/demo data.

## Results

| Check                                          | Result                                                                              |
| ---------------------------------------------- | ----------------------------------------------------------------------------------- |
| TypeScript (`tsc --noEmit`, included in build) | Pass                                                                                |
| Vite production build                          | Pass                                                                                |
| Backend integration/security tests             | 36 passed, 0 failed                                                                 |
| Playwright browser scenarios                   | 6 passed, 0 failed                                                                  |
| Receipt print output                           | Actual one-page A4 PDF rendered and visually checked                                |
| Student report card print output               | Actual one-page A4 PDF rendered and visually checked                                |
| Phone layout                                   | 390px viewport; navigation and admission dialog checked, no document-width overflow |

## Backend evidence

`tests/workflows.test.ts` exercises real Fastify HTTP handlers against fresh PostgreSQL-compatible PGlite SQL databases, using real migrations, password hashes and sessions. It is not a mocked service layer.

Coverage includes successful/failed login, Origin/CSRF enforcement, anonymous and wrong-role denial, own-student privacy, teacher roster scope, unique students, edits/search, valid and invalid enrollment, bulk attendance persistence and rollback, stale attendance writes, attendance date permissions, timetable conflicts, examination configuration, grading validation, mark limits and absence, stale marks, unpublished-result privacy, ready/publish transitions, accurate immutable reports, fee generation/concessions, partial payment, payment retry idempotency, overpayment, competing payment requests, reversible-once ledger behavior, private receipts, homework/notice audiences, reports/CSV safety, section filters, class performance aggregation, dashboard totals, promotion/history preservation, archive behavior, password reset/session revocation, active-account enforcement, immutable receipt identity, currency protection, audit integrity and foreign-key rejection.

Parallel-request assertions run through PGlite's transaction implementation. They prove the application rejects double use of a balance in this local environment; they are not a measured PostgreSQL multi-connection or distributed-load test.

## Browser evidence

Playwright used Chromium against the compiled frontend and a real local API/database:

1. Principal: dashboard counts and every administrative route load without page errors.
2. Student management: find a record, edit its date-bearing profile and persist the change.
3. Fees: open a real receipt and verify its intended content remains visible in print media.
4. Student: own profile and published report card; another student's details are absent; actual PDF produced.
5. Teacher: assigned classes/subjects screen, bulk attendance save and assigned-only roster.
6. Mobile: 390px navigation and functional admission form, with contained page width.

The checked desktop dashboard uses a 1440px viewport. Receipt/report PDFs were also checked for page count and text content, then rendered to images and visually inspected for blank pages, clipping and overlap. Example screenshots in `docs/examples` use fictional records and are not live school documents.

## Reproduce

```bash
npm ci
npm test
npm run build
npm run demo
npx playwright install chromium
npm run test:ui:local
```

The browser suite needs the fictional demo seed. It changes a demo phone number and attendance status. `test:ui:local` serves `dist` using the demo database on loopback port 3001 and stops its server afterward. Use `PLAYWRIGHT_CHROMIUM_EXECUTABLE` if selecting an existing compatible Chromium installation. Development verification here used Node 24 and Chromium 153; the lockfile records package versions.

To exercise a separately provided PostgreSQL instance, use `TEST_DATABASE_URL` for an **empty disposable test database only**. The fixture creates schema/data and must never be pointed at a real school database.

## Validation still belonging to deployment

No external cloud account was configured or deployed. Docker execution, production PostgreSQL roles/TLS, multiple app processes, real concurrent-school-user load, cross-network devices, provider backups and `pg_dump`/`pg_restore` recovery were not executed in this development environment. Safari, Firefox, physical printers and assistive-technology audits were not tested.

Run the actual-deployment checks in `DEPLOYMENT.md`, including restricted database-role checks and a restore drill, before accepting real school data. Local correctness and build success do not establish a production host's availability, capacity or backup reliability.
