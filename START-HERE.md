# Scholar School Management — start here

This folder contains the working application, server, PostgreSQL migrations, automated tests, deployment files and user guide.

Only three application roles exist: **Principal, Teacher and Student**.

## Try the complete system on your computer

1. Install **Node.js 24 LTS**.
2. Extract the ZIP. Open PowerShell or a terminal inside the `school-management` folder, where `package.json` is located.
3. Run these commands:

```powershell
npm ci
npm run demo
npm run dev:demo
```

4. Open **http://localhost:5173**.

The demonstration uses fictional school data in a separate local database.

| Role      | Email                 | Password        |
| --------- | --------------------- | --------------- |
| Principal | principal@school.test | SchoolTest2026! |
| Teacher   | teacher@school.test   | SchoolTest2026! |
| Student   | student@school.test   | SchoolTest2026! |

The demo is for evaluation only. Never deploy its known passwords or database with real school information.

## Start a real, empty school

Follow `README.md` → **Fresh local installation**. Create your own Principal account and password. No sample people, fees or marks are added to the real school database.

## Put the school online

Read `docs/DEPLOYMENT.md`. This is a full application with a secure Node.js server and PostgreSQL, so it needs an application host plus a database. Uploading `dist` to Firebase Hosting alone will not run it. All devices use the same central database once deployed.

## Learn the workflow

Open `docs/USER-GUIDE.md`. It contains separate instructions for the Principal, Teacher and Student, including fees, receipts, attendance, marks and publication.

## Check the project

```powershell
npm test
npm run build
```

The quality report is in `docs/TEST-REPORT.md`. Deployment and testing against your actual cloud account are separate from the checks carried out during development.
