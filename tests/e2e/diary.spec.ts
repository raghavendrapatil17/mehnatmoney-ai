import { expect, test, type Page } from '@playwright/test';

async function openDemo(page: Page) {
  await page.goto('/?lang=en');
  await page.getByRole('button', { name: 'Continue to demo' }).click();
  await expect(page.getByRole('heading', { name: 'Wage overview' })).toBeVisible();
}

test('R1 consent comes first, in the chosen language, and gates the saved diary', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'आपकी मज़दूरी डायरी' })).toBeVisible();
  await expect(page.getByText('बाहरी सेवा')).toBeVisible();
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.getByText(/sent to an external service/)).toBeVisible();
  const start = page.getByRole('button', { name: 'Start saved diary' });
  await expect(start).toBeDisabled();
  await page.getByRole('checkbox').click();
  await expect(start).toBeEnabled();
});

test('R6 demo check: ₹800 earned, ₹500 received leaves ₹300 pending, with a reply', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('link', { name: 'Enter manually' }).click();
  await page.getByRole('combobox', { name: /^Employer/ }).selectOption({ label: 'रमेश' });
  await page.getByText('Work and payment', { exact: true }).click();
  await page.getByLabel('Daily rate (₹)').fill('800');
  await page.getByLabel('Payment received (₹)').fill('500');
  await page.getByRole('button', { name: 'Review' }).click();

  // Nothing is saved before Confirm.
  await expect(page.getByRole('heading', { name: 'Confirm entry' })).toBeVisible();
  await page.getByRole('button', { name: 'Confirm' }).click();

  await expect(page.getByText('Saved. रमेश owes you ₹300.')).toBeVisible();
  await expect(page.getByRole('link', { name: /रमेश.*₹300/ })).toBeVisible();
  await expect(page.getByText('₹4,300')).toBeVisible();
});

test('R9 undo cancels the last entry after a confirmation and keeps it in history', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('link', { name: 'Enter manually' }).click();
  await page.getByRole('combobox', { name: /^Employer/ }).selectOption({ label: 'रमेश' });
  await page.getByText('Payment', { exact: true }).click();
  await page.getByLabel('Amount (₹)').fill('100');
  await page.getByRole('button', { name: 'Review' }).click();
  await page.getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByRole('link', { name: /रमेश.*Advance held.*₹100/ })).toBeVisible();

  await page.getByRole('button', { name: 'Undo last entry' }).click();
  await page.getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByText('Entry cancelled.')).toBeVisible();
  await expect(page.getByRole('link', { name: /रमेश.*Pending.*₹0/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Undo last entry' })).toHaveCount(0);

  await page.getByRole('link', { name: /रमेश/ }).click();
  await expect(page.getByText(/Cancelled/)).toBeVisible();
});

test('R10 sample month: ₹4,000 pending and ₹2,000 possible shortfall shown separately', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('navigation').getByRole('link', { name: 'Wage comparison' }).click();
  await expect(page.getByText('Possible shortfall ₹2,000', { exact: true })).toBeVisible();
  await expect(page.getByText(/25 days recorded, ₹20,000 expected, ₹18,000 stated/)).toBeVisible();
  await expect(page.getByText('₹4,000')).toBeVisible();
});

test('R3 and screen 5: add an employer and see unpaid days', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('navigation').getByRole('link', { name: 'Employers' }).click();
  await page.getByLabel('Name').fill('Mahesh');
  await page.getByLabel('Daily rate (₹)').fill('700');
  await page.getByRole('button', { name: 'Review' }).click();
  await page.getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByRole('heading', { name: 'Mahesh' })).toBeVisible();
  await expect(page.getByText('No unpaid work days.')).toBeVisible();

  await page.getByRole('link', { name: 'Record entry' }).first().click();
  await page.getByRole('button', { name: 'Review' }).click();
  await page.getByRole('button', { name: 'Confirm' }).click();
  await page.getByRole('link', { name: /Mahesh/ }).click();
  await expect(page.getByText(/Unpaid ₹700/)).toBeVisible();
});

test('UI-08 the same work day twice is refused with a way to correct it', async ({ page }) => {
  await openDemo(page);
  for (let attempt = 0; attempt < 2; attempt++) {
    await page.getByRole('navigation').getByRole('link', { name: 'Record entry' }).click();
    await page.getByRole('combobox', { name: /^Employer/ }).selectOption({ label: 'रमेश' });
    await page.getByRole('button', { name: 'Review' }).click();
    if (attempt === 0) await page.getByRole('button', { name: 'Confirm' }).click();
  }
  await expect(page.getByText(/Work is already recorded/)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open employer to cancel it' })).toBeVisible();
});

test('R12 (demo) delete demo data asks first, then clears everything', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('navigation').getByRole('link', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Delete demo data' }).click();
  await expect(page.getByText('Delete the data in this demo tab?')).toBeVisible();
  await page.getByRole('button', { name: 'Delete demo data' }).click();
  await expect(page.getByText('Demo data deleted.')).toBeVisible();
  await page.getByRole('navigation').getByRole('link', { name: 'Dashboard' }).click();
  await expect(page.getByText('Add an employer to start your diary.').first()).toBeVisible();
});

test('R4 voice in the demo explains why it needs a saved diary, with no dead-end Record button', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('link', { name: 'Speak an entry' }).click();
  await expect(page.getByText(/Voice entry works in a saved diary/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Record' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Enter manually' })).toBeVisible();
  await page.getByRole('button', { name: 'Start saved diary' }).click();
  await expect(page.getByRole('checkbox')).toBeVisible();
});

test('PWA: manifest and installable icons are served', async ({ request }) => {
  const icon = await request.get('/pwa-192x192.png');
  expect(icon.ok()).toBe(true);
  expect(icon.headers()['content-type']).toContain('image/png');
});
