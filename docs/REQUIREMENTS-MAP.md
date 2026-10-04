# Requirements implementation map

This maps the supplied 52-section School Management System baseline to the delivered project. Features use real server/database operations. The optional fictional demonstration is separate from an empty school installation.

| Baseline section             | Delivered behavior and location                                                                                                                                                           |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Project                   | Complete React application, Node API, relational migrations, tests and operating guides.                                                                                                  |
| 2. Only three roles          | PRINCIPAL, TEACHER and STUDENT in the database, API checks and role-aware navigation.                                                                                                     |
| 3. Principal                 | School administration, enrollment, academic setup, timetable, attendance, examinations, fees, communication, reports and accounts.                                                        |
| 4. Teacher                   | Assignment page, assigned roster, timetable, attendance, subject marks, homework and relevant notices.                                                                                    |
| 5. Student                   | Own profile/history, timetable, attendance, published report cards, homework, fees, payments and notices.                                                                                 |
| 6. Authentication            | Salted password hashing, persistent server sessions, logout, temporary-password change, reset, inactive-account enforcement and protected routes.                                         |
| 7. Dashboards                | `Dashboard.tsx` and `/api/dashboard` query real counts, attendance, collections, homework and notices according to the role.                                                              |
| 8. Students                  | Add, edit, search, filter, paginate, view profile/history, unique admission numbers and explicit status changes in `People.tsx` / `people.ts`.                                            |
| 9. Admissions                | Pending admissions, admission dates, validation and activation with a valid enrollment.                                                                                                   |
| 10. Teachers                 | Staff profiles, contact/qualification details, activity status, academic assignments and linked accounts.                                                                                 |
| 11. Academic years           | Create/edit years, choose current year, close/reopen with confirmation; retain historical data.                                                                                           |
| 12. Promotion                | Promote, repeat, transfer, leave or deactivate through enrollment actions; new history rows and duplicate prevention.                                                                     |
| 13. Classes/sections         | Relational class-section setup and activity status; history protected from deletion.                                                                                                      |
| 14. Subjects                 | Unique subject codes, activity status and class-subject offerings.                                                                                                                        |
| 15. Teacher assignments      | Teacher/year/class/section/subject relationship; backend-derived permissions.                                                                                                             |
| 16. Attendance               | Present/Absent/Late/Leave, bulk daily entry, history, date/month ranges, percentages, filters, duplicate protection and optimistic concurrency.                                           |
| 17. Timetable                | Subject/teacher/class lessons with day, period and time; class and teacher overlap rejection, scoped viewing and audited removal.                                                         |
| 18. Examinations             | Year/class examination, scheduled subjects, maximum/passing marks and Draft/Ready/Published lifecycle.                                                                                    |
| 19. Marks                    | Scoped bulk entry, two-decimal precision, range checks, absent handling, version conflicts and publication locks.                                                                         |
| 20. Results                  | Completeness checks, subject/overall calculations, private student access and immutable published report cards.                                                                           |
| 21. Grading                  | Configurable unique percentage thresholds including zero; grade plus separate pass/fail calculation.                                                                                      |
| 22. Fees                     | Structures, fixed issued obligations, concessions, partial payments, balances, stable request IDs, receipts and one-time reasoned reversals.                                              |
| 23. Homework                 | Authorized assignment selection, title/instructions/due date, editing/closing and enrollment-based reading.                                                                               |
| 24. Notices                  | Draft/published/archived states, publish/expiry dates and whole-school/role/class audiences.                                                                                              |
| 25. Reports                  | Student/staff registers, daily and student attendance, published performance, class performance averages/pass counts, collection/history and outstanding fees; filtered CSV and printing. |
| 26. Search/filter/pagination | Server-side search, relevant academic/date/status filters and pagination; bounded person lookups and CSV exports.                                                                         |
| 27. Audit                    | Append-only actor/time/action/entity/before-after history for important mutations.                                                                                                        |
| 28. School settings          | Identity, contact details, logo, currency, timezone, current year, attendance edit window and receipt/report notes.                                                                       |
| 29. Business rules           | API validation, transactions and database constraints across academic, account and financial workflows.                                                                                   |
| 30. Data model               | Normalized relational SQL schema in `migrations/001_school.sql`, strengthened by migrations 002 and 003.                                                                                  |
| 31. Integrity                | Foreign keys, checks, uniqueness, immutable-history triggers, version checks and serialized school writes.                                                                                |
| 32. Security                 | Server authorization, origin/CSRF checks, safe sessions, password hashing, throttling, parameterized SQL, restricted runtime grants and production headers.                               |
| 33. Performance              | Lazy-loaded feature pages, indexed queries, pagination, batched writes and capped exports. Actual hosting load requires deployment measurement.                                           |
| 34. UI/UX                    | Consistent forms, tables, navigation, validations, success/error states, confirmation and empty states.                                                                                   |
| 35. Responsive design        | Desktop sidebar, phone navigation, adaptive cards/forms and contained table scrolling; 390px mobile browser check.                                                                        |
| 36. Confirmation/safety      | Confirmed consequential actions, publication, reversal, status changes, year changes and timetable removal; historical deletion blocked.                                                  |
| 37. Error handling           | Structured server errors, client timeouts, retryable query errors and useful validation messages.                                                                                         |
| 38. Loading/empty states     | Shared loading, spinner, table-empty and retry components on asynchronous screens.                                                                                                        |
| 39. Printing                 | Portal-based print layouts for real receipts, report cards and report pages; actual A4 PDFs inspected.                                                                                    |
| 40. Backup/recovery          | Working PostgreSQL export script, documented retention/restore process and Principal recovery command. No fake backup UI.                                                                 |
| 41. Testing                  | 36 automated backend checks and 6 browser scenarios covering the critical workflows; see test report.                                                                                     |
| 42. Quality check            | TypeScript/build, role route checks, calculations, negative permission cases, mobile sizing and print review.                                                                             |
| 43. Technology               | React/TypeScript/Vite/Tailwind, Fastify and PostgreSQL; PGlite for local development. Rationale in security architecture.                                                                 |
| 44. Cloud/multiple devices   | Central PostgreSQL production connection, server sessions, 30-second/focus refresh on lists, stale-write detection. Hosting is configured by the deployment operator.                     |
| 45. Code quality             | Feature modules, shared components, validation, typed server boundaries and database helpers; formatted sources.                                                                          |
| 46. Configuration            | `.env.example`, server-only secrets, ignored local data and dependency lockfile.                                                                                                          |
| 47. Deployment readiness     | Production build, Dockerfile, Compose example, SQL migrations, runtime grants and deployment checklist. Live cloud deployment has not been performed.                                     |
| 48. Documentation            | README, start guide, role user guide, deployment, recovery, security, this map and test report.                                                                                           |
| 49. Exclusions               | No extra application roles, payroll, transport, hostel, library-management module, full LMS or unrelated ERP features.                                                                    |
| 50–51. Development/process   | Implementation, automated verification, visual review, corrections and packaged source; no placeholder feature buttons.                                                                   |
| 52. Acceptance               | Principal, Teacher and Student workflows implemented and locally checked. Production-account, network, load and restore validation remain deployment tasks.                               |

## Chosen operating policies

- Attendance is daily per enrollment. Late counts as attended; Leave is excluded from the percentage denominator. Unrecorded dates are not silently marked absent.
- Teacher attendance edits are limited by the school-configured window; closed years block academic changes.
- Publication is permanent. Corrections create a clearly identified corrected examination while keeping the original.
- Payments are recorded by the Principal; there is no online payment gateway. Reversals preserve the original receipt and restore its balance contribution once.
- Fees use two decimal minor units. The currency locks after fees are first issued.
- Official writes require connectivity. The baseline does not require offline synchronization.
- A normal browser print dialog supplies Save as PDF. CSV supplies a reliable spreadsheet-compatible export; no unsupported promise of native Excel workbooks is made.
- The application targets one school. Multi-tenant isolation, multi-school administration and independently scaled write throughput are not included.

See `TEST-REPORT.md` for the evidence and exact validation limits rather than treating this mapping as proof of an unconfigured live deployment.
