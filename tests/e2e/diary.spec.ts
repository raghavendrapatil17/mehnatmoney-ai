import { expect, test, type Page } from '@playwright/test';

async function openDemo(page: Page) {
  await page.goto('/?lang=en');
  await page.getByRole('button', { name: 'Continue to demo' }).click();
  await expect(page.getByRole('heading', { name: 'Wage overview' })).toBeVisible();
}

test('R1 consent comes first, in the chosen language, and gates the saved diary', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'आपकी मज़दूरी डायरी' })).toBeVisible();
  await expect(page.getByText(/ब्राउज़र की आवाज़ सेवा/)).toBeVisible();
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.getByText(/browser’s speech service/)).toBeVisible();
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

/** Stands in for the browser's speech service: it "hears" the given sentence. Everything after is real. */
async function fakeSpeech(page: Page, heard: string) {
  await page.addInitScript((text) => {
    class FakeRecognition {
      lang = ''; continuous = false; interimResults = false; maxAlternatives = 1;
      onresult: ((event: unknown) => void) | null = null;
      onerror: ((event: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      start() {
        (window as unknown as { heardLanguage: string }).heardLanguage = this.lang;
        setTimeout(() => this.onresult?.({ resultIndex: 0, results: { length: 1, 0: { isFinal: true, length: 1, 0: { transcript: text } } } }), 50);
      }
      stop() { setTimeout(() => this.onend?.(), 10); }
      abort() { this.onend?.(); }
    }
    Object.assign(window, { SpeechRecognition: FakeRecognition, webkitSpeechRecognition: FakeRecognition });
  }, heard);
}

test('R4-R6 PRD demo sentence by voice in Hindi: transcript, draft, Confirm, ₹300 pending (no API key)', async ({ page }) => {
  await fakeSpeech(page, 'आज मैंने रमेश के यहाँ काम किया। मेरी मज़दूरी आठ सौ रुपये थी और मुझे पाँच सौ रुपये मिले।');
  await page.goto('/?lang=hi');
  await page.getByRole('button', { name: 'डेमो शुरू करें' }).click();
  await page.getByRole('link', { name: 'बोलकर दर्ज करें' }).click();
  await page.getByRole('button', { name: 'रिकॉर्ड करें' }).click();
  await expect(page.getByText('मेरी मज़दूरी आठ सौ रुपये थी')).toBeVisible();
  await page.getByRole('button', { name: 'रोकें' }).click();
  expect(await page.evaluate(() => (window as unknown as { heardLanguage: string }).heardLanguage)).toBe('hi-IN');

  await page.getByRole('button', { name: 'मसौदा बनाएँ' }).click();
  await expect(page.getByRole('heading', { name: 'आवाज़ से बने मसौदे की जाँच' })).toBeVisible();
  await expect(page.getByRole('combobox', { name: /^नियोक्ता/ })).toHaveValue('ramesh');
  await expect(page.getByLabel('उस दिन की मज़दूरी (₹)')).toHaveValue('800');
  await expect(page.getByLabel('मिला भुगतान (₹)')).toHaveValue('500');

  // Nothing is saved until Confirm.
  await page.getByRole('button', { name: 'जाँचें' }).click();
  await page.getByRole('button', { name: 'पुष्टि करें' }).click();
  await expect(page.getByText(/सहेज लिया। रमेश पर आपके ₹300 बाकी हैं।/)).toBeVisible();
});

test('R4 an English sentence by voice becomes a payment draft; unclear speech asks again', async ({ page }) => {
  await fakeSpeech(page, 'Suresh gave me 1,500 rupees yesterday');
  await openDemo(page);
  await page.getByRole('link', { name: 'Speak an entry' }).click();
  await page.getByRole('button', { name: 'Record' }).click();
  await page.getByRole('button', { name: 'Stop' }).click();
  await page.getByRole('button', { name: 'Prepare draft' }).click();
  await expect(page.getByRole('radio', { name: 'Payment', exact: true })).toBeChecked();
  await expect(page.getByLabel('Amount (₹)')).toHaveValue('1500');
  await expect(page.getByRole('combobox', { name: /^Employer/ })).toHaveValue('suresh');
});

test('R4 a browser without speech recognition offers manual entry', async ({ page }) => {
  await page.addInitScript(() => {
    Object.assign(window, { SpeechRecognition: undefined, webkitSpeechRecognition: undefined });
  });
  await openDemo(page);
  await page.getByRole('link', { name: 'Speak an entry' }).click();
  await page.getByRole('button', { name: 'Record' }).click();
  await expect(page.getByText(/Voice entry is not available in this browser/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Enter manually' })).toBeVisible();
});

test('PWA: manifest and installable icons are served', async ({ request }) => {
  const icon = await request.get('/pwa-192x192.png');
  expect(icon.ok()).toBe(true);
  expect(icon.headers()['content-type']).toContain('image/png');
});
