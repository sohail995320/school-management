# Production deployment

## Deployment shape

Deploy one Node.js 24 application service behind HTTPS and one private PostgreSQL database. The Node process serves the compiled React frontend and the API from the same origin. This provides a shared, authoritative database for remote users on different networks.

This deliverable is prepared for deployment. No cloud account, domain, paid plan or public deployment has been created by the development task.

## 1. Prepare PostgreSQL

Create a dedicated, empty school database with a migration/owner account. Keep the database private or restrict inbound connections to the app and trusted maintenance locations. Do not expose these tables through a public REST service. If the database is part of a platform offering a browser Data API, use a private schema/database and disable exposure; this project authorizes users through its Node API.

Use a PostgreSQL version compatible with the provided SQL (17 recommended). Configure provider-required TLS and a verified CA. The application does not disable certificate verification.

Keep two credentials:

- **Migration owner:** schema changes and controlled maintenance.
- **Runtime account:** data permissions only; no superuser, schema ownership, role creation, trigger disabling or migration privileges.

After installing dependencies, apply migrations with the owner credential in `MIGRATION_DATABASE_URL`:

```bash
npm run migrate
```

If no separate migration URL is provided, the migration command uses `DATABASE_URL`. Do not leave owner credentials on the running web service.

In the database console, create a runtime account with a private password. Then apply `scripts/grant-runtime.sql` as the owner, substituting the role through psql:

```bash
psql "$MIGRATION_DATABASE_URL" -v app_role=school_app -f scripts/grant-runtime.sql
```

The role must already exist. The grant script is intended for this dedicated school database. It grants normal data writes, limits deletion to sessions/login counters/timetable, and excludes modification of audit and published-result history. Database triggers add further financial and academic protections.

## 2. Configure the application service

Upload the source through your chosen Node or Docker host. Set:

```dotenv
NODE_ENV=production
APP_ORIGIN=https://school.your-domain.example
DATABASE_URL=postgresql://school_app:YOUR_PRIVATE_PASSWORD@YOUR_DB_HOST:5432/school
DATABASE_SSL=true
HOST=0.0.0.0
PORT=3001
TRUST_PROXY=1
```

Use the host’s assigned port if it supplies one. `APP_ORIGIN` must be the exact public HTTPS origin, with no trailing slash or path. `TRUST_PROXY=1` assumes exactly one trusted reverse proxy; prevent direct public traffic from bypassing it. Use `false` without that proxy. For PostgreSQL on a private Docker bridge, TLS can be disabled deliberately; managed public connections should use verified TLS.

Do not place a real connection URL into repository files or frontend variables. Configure secrets in the host’s secret/environment interface.

## 3. Create the Principal

Set these temporary server variables:

```dotenv
PRINCIPAL_NAME=Your Principal Name
PRINCIPAL_EMAIL=your-school-email@example.com
PRINCIPAL_PASSWORD=YOUR_OWN_UNIQUE_PASSWORD_AT_LEAST_12_CHARACTERS
```

Run `npm run setup` once in a trusted job/shell using the runtime credential after migrations/grants are in place. Setup refuses to create a second Principal or overwrite an account. Remove the password variable afterward.

Do not run the demo seeder for the real school.

## 4. Build and start

Standard Node host:

```bash
npm ci
npm test
npm run build
npm prune --omit=dev
npm start
```

The production runtime includes `tsx`, used to execute typed server source. Development-only UI tooling, test frameworks and browser tooling can be removed after the build. Keep `server`, `shared`, `migrations`, `scripts`, `dist`, `package.json`, `package-lock.json` and production dependencies.

Docker host:

```bash
docker build -t scholar-school .
```

Run this image with the server variables above and map its port behind HTTPS. The final image runs as the unprivileged `node` user. The Dockerfile excludes sample/local databases and environment files.

`compose.yaml` is a starting configuration for a private PostgreSQL container and the app behind an external HTTPS proxy. Supply the database password and app connection values in a private `.env`; run migrations and create/grant the runtime role before starting the web service. The PostgreSQL port is not published. The app binds to the host’s loopback port 3001 for the reverse proxy.

## 5. HTTPS reverse proxy

A minimal Nginx location for the app:

```nginx
location / {
    proxy_pass http://127.0.0.1:3001;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_http_version 1.1;
    proxy_read_timeout 60s;
}
```

Configure the certificate and HTTP-to-HTTPS redirect using your host’s normal TLS process. Keep the application reachable through the configured origin, not an unrelated frontend URL. Static Firebase Hosting alone cannot run the API or database, and the current same-origin cookie design is not a split-origin Firebase/Supabase configuration.

## 6. Verify the actual deployment

1. `GET /api/health` responds with `{"ok":true}` through HTTPS.
2. Sign in as Principal. Verify the session cookie is Secure, HttpOnly and SameSite=Lax.
3. Create an academic year, class, section and subject; set the current year.
4. Create a teacher and student with separate accounts. Use private browser sessions to verify each role’s menus and records.
5. Record attendance and check it from another authorized device.
6. Create an examination, enter marks, review and publish; check the student’s report card.
7. Issue a small test fee, record a partial payment, print the receipt, reverse it and confirm the ledger. Use clearly identified test records and retain the audit trail.
8. Confirm the runtime database role cannot alter schema or update/delete audit/result snapshots.
9. Configure scheduled backups and successfully restore one to a separate database.
10. Confirm actual network latency and normal school load meet the desired response time.

Local tests are evidence for application behavior, not a claim that an unconfigured cloud account has passed these deployment checks.

## Upgrades

Back up first. Build and test the new version. Run pending migrations as the owner while the app is stopped or in a maintenance window; then start the new app with runtime credentials. Keep the migration owner’s secrets separate. Apply updated grants when migrations introduce new tables. Never edit a migration already used by a live database; append a new version.
