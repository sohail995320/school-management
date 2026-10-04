import { test, expect, type Page } from '@playwright/test';
const pass = 'SchoolTest2026!';
async function signIn(page: Page, role = 'principal') {
  await page.goto('/');
  await page.getByLabel('Email address').fill(`${role}@school.test`);
  await page.getByLabel('Password', { exact: true }).fill(pass);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: /Welcome back,/ })).toBeVisible();
}
async function nav(page: Page, label: string) {
  const button = page.locator('.sidebar').getByRole('button', { name: label, exact: true });
  if (
    (page.viewportSize()?.width || 1440) <= 900 &&
    !(await page.locator('.sidebar').evaluate((e) => e.classList.contains('open')))
  )
    await page.getByRole('button', { name: 'Open navigation' }).click();
  await button.click();
}
test('Principal: all modules load without page errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await signIn(page);
  await expect(page.getByText('Greenwood Academy', { exact: true })).toBeVisible();
  await expect(page.locator('.stat-number').first()).toHaveText('18');
  await page.screenshot({ path: '.qa/principal-dashboard.png', fullPage: true });
  for (const [label, heading] of [
    ['Students', 'Students'],
    ['Admissions', 'Admissions'],
    ['Teachers', 'Teachers'],
    ['Academic setup', 'Set up for a great year'],
    ['Attendance', 'Attendance'],
    ['Timetable', 'School timetable'],
    ['Exams & results', 'Examinations & results'],
    ['Homework', 'Homework & assignments'],
    ['Fees & payments', 'Fees & payments'],
    ['Noticeboard', 'School noticeboard'],
    ['Reports', 'School reports'],
    ['User accounts', 'User accounts'],
    ['Audit history', 'Audit history'],
    ['School settings', 'School settings'],
  ]) {
    await nav(page, label);
    await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible();
    await expect(page.locator('.error-box')).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});
test('Principal: search, edit date fields and save student', async ({ page }) => {
  await signIn(page);
  await nav(page, 'Students');
  await page.getByRole('textbox', { name: 'Search name or admission number…' }).fill('ADM-001');
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await page.getByRole('button', { name: 'Edit Ali Khan', exact: true }).click();
  await expect(page.getByLabel('Date of birth')).toHaveValue(/\d{4}-\d{2}-\d{2}/);
  await page.getByLabel('Contact number').fill('03001234567');
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Student updated.');
});
test('Principal: fee receipt contains real printable content', async ({ page }) => {
  await signIn(page);
  await nav(page, 'Fees & payments');
  await page.getByRole('button', { name: 'Payment history', exact: true }).click();
  await page.getByRole('button', { name: 'Receipt', exact: true }).first().click();
  await expect(page.locator('#print-area')).toContainText('Fee payment receipt');
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('#print-area')).toBeVisible();
  expect(await page.locator('#print-area').innerText()).toContain('Greenwood Academy');
  await page.pdf({ path: '.qa/fee-receipt.pdf', format: 'A4', printBackground: true });
  await page.emulateMedia({ media: 'screen' });
  await page.screenshot({ path: '.qa/receipt-preview.png' });
});
test('Student: private dashboard, published report card and printable PDF', async ({ page }) => {
  await signIn(page, 'student');
  await expect(
    page.locator('.sidebar').getByRole('button', { name: 'User accounts', exact: true }),
  ).toHaveCount(0);
  await nav(page, 'My profile');
  await expect(page.getByRole('heading', { name: 'My profile' })).toBeVisible();
  await nav(page, 'Exams & results');
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await page.getByRole('button', { name: 'Report card', exact: true }).click();
  await expect(page.locator('#print-area')).toContainText('Ali Khan');
  await expect(page.locator('#print-area')).not.toContainText('Fatima Noor');
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('#print-area')).toBeVisible();
  await page.pdf({ path: '.qa/student-report-card.pdf', format: 'A4', printBackground: true });
  await page.emulateMedia({ media: 'screen' });
});
test('Teacher: bulk attendance persists and only assigned students are visible', async ({
  page,
}) => {
  await signIn(page, 'teacher');
  await expect(
    page.locator('.sidebar').getByRole('button', { name: 'Fees & payments' }),
  ).toHaveCount(0);
  await nav(page, 'My classes & subjects');
  await expect(page.getByRole('heading', { name: 'My classes & subjects' })).toBeVisible();
  await expect(page.locator('tbody')).toContainText('Grade 7');
  await expect(page.locator('tbody')).not.toContainText('Grade 8');
  await nav(page, 'Attendance');
  await page.getByLabel('Class', { exact: true }).selectOption({ label: 'Grade 7' });
  await page.getByLabel('Section', { exact: true }).selectOption({ label: 'A' });
  await expect(page.getByRole('button', { name: 'Ali Khan: Present', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Ali Khan: Present', exact: true }).click();
  await page.getByRole('button', { name: 'Save attendance', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Attendance saved.');
  await nav(page, 'Students');
  await expect(page.getByText('Zain Ahmed', { exact: true })).toHaveCount(0);
});
test('Mobile: navigation and admission form remain functional without page overflow', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page);
  await page.screenshot({ path: '.qa/mobile-dashboard.png', fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(391);
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await page.locator('.sidebar').getByRole('button', { name: 'Admissions', exact: true }).click();
  await page.getByRole('button', { name: 'New admission', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  expect(
    await page.getByRole('dialog').evaluate((e) => e.getBoundingClientRect().width),
  ).toBeLessThanOrEqual(390);
  await page.getByLabel('Full name').fill('Mobile Test');
  await page.screenshot({ path: '.qa/mobile-admission.png' });
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
});
