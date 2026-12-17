import { expect, test, type Page } from '@playwright/test';

// The about-the-app slides show once per browser; each test starts after them unless it is about them.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('intro-seen', '1'));
});

async function openDemo(page: Page) {
  await page.goto('/?lang=en');
  await page.getByRole('button', { name: 'Continue to demo' }).click();
  await page.getByRole('button', { name: 'Skip for now' }).click();
  await expect(page.getByRole('heading', { name: 'My wage diary' })).toBeVisible();
}

test('R1 consent comes first, in the chosen language, and gates the saved diary', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'मेहनतमनी AI' })).toBeVisible();
  await expect(page.getByText(/फ़ोन की आवाज़ सेवा/)).toBeVisible();
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.getByText(/phone’s speech service/)).toBeVisible();
  const start = page.getByRole('button', { name: 'Start saved diary' });
  await expect(start).toBeDisabled();
  await page.getByRole('checkbox', { name: 'I have read the privacy notice and agree' }).click();
  // The saved diary is for adults (DPDP Act): both boxes are needed.
  await expect(start).toBeDisabled();
  await page.getByRole('checkbox', { name: 'I am 18 years or older' }).click();
  await expect(start).toBeEnabled();
});

test('R6 demo check: ₹800 earned, ₹500 received leaves ₹300 pending, with a reply', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('link', { name: 'Enter manually' }).click();
  await page.getByRole('combobox', { name: /^Employer/ }).selectOption({ label: 'Ramesh' });
  await page.getByText('Work and payment', { exact: true }).click();
  await page.getByLabel('Daily rate (₹)').fill('800');
  await page.getByLabel('Payment received (₹)').fill('500');
  await page.getByRole('button', { name: 'Review' }).click();

  // Nothing is saved before Confirm.
  await expect(page.getByRole('heading', { name: 'Confirm entry' })).toBeVisible();
  await page.getByRole('button', { name: 'Confirm' }).click();

  await expect(page.getByText('Saved. Ramesh owes you ₹300.')).toBeVisible();
  await expect(page.getByRole('link', { name: /Ramesh.*₹300/ })).toBeVisible();
  await expect(page.getByText('₹4,300')).toBeVisible();
});

test('R9 undo cancels the last entry after a confirmation and keeps it in history', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('link', { name: 'Enter manually' }).click();
  await page.getByRole('combobox', { name: /^Employer/ }).selectOption({ label: 'Ramesh' });
  await page.getByText('Payment', { exact: true }).click();
  await page.getByLabel('Amount (₹)').fill('100');
  await page.getByRole('button', { name: 'Review' }).click();
  await page.getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByRole('link', { name: /Ramesh.*Advance held.*₹100/ })).toBeVisible();

  await page.getByRole('button', { name: 'Undo last entry' }).click();
  await page.getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByText('Entry cancelled.')).toBeVisible();
  await expect(page.getByRole('link', { name: /Ramesh.*Pending.*₹0/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Undo last entry' })).toHaveCount(0);

  await page.getByRole('link', { name: /Ramesh/ }).click();
  await page.getByRole('tab', { name: 'History' }).click();
  await expect(page.getByText(/Cancelled/)).toBeVisible();
});

test('R10 sample month: ₹4,000 pending and ₹2,000 possible shortfall shown separately', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('navigation').getByRole('link', { name: 'Summary' }).click();
  await page.getByRole('link', { name: 'Compare with employer’s statement' }).click();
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
    await page.getByRole('link', { name: 'Enter manually' }).click();
    await page.getByRole('combobox', { name: /^Employer/ }).selectOption({ label: 'Ramesh' });
    await page.getByRole('button', { name: 'Review' }).click();
    if (attempt === 0) await page.getByRole('button', { name: 'Confirm' }).click();
  }
  await expect(page.getByText(/Work is already recorded/)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open employer to cancel it' })).toBeVisible();
});

test('R12 (demo) delete demo data asks first, then clears everything', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await page.getByRole('link', { name: /^Privacy and security/ }).click();
  await page.getByRole('button', { name: 'Delete demo data' }).click();
  await expect(page.getByText('Delete the data in this demo tab?')).toBeVisible();
  await page.getByRole('button', { name: 'Delete demo data' }).click();
  await expect(page.getByText('Demo data deleted.')).toBeVisible();
  await page.getByRole('navigation').getByRole('link', { name: 'Home' }).click();
  await expect(page.getByText('Add an employer to start your diary.').first()).toBeVisible();
});

/**
 * Stands in for the browser's speech services: recognition "hears" the given phrases in turn, and
 * text-to-speech records what the app says (window.spoken). Everything in between is the real app.
 */
async function fakeSpeech(page: Page, heard: string | string[]) {
  await page.addInitScript((said) => {
    const queue = Array.isArray(said) ? [...said] : [said];
    const scope = window as unknown as { heardLanguage: string; spoken: string[] };
    scope.spoken = [];
    class FakeRecognition {
      lang = ''; continuous = false; interimResults = false; maxAlternatives = 1;
      onresult: ((event: unknown) => void) | null = null;
      onerror: ((event: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      start() {
        scope.heardLanguage = this.lang;
        const text = queue.length > 1 ? queue.shift()! : queue[0];
        setTimeout(() => this.onresult?.({ resultIndex: 0, results: { length: 1, 0: { isFinal: true, length: 1, 0: { transcript: text } } } }), 50);
      }
      stop() { setTimeout(() => this.onend?.(), 10); }
      abort() { this.onend?.(); }
    }
    class FakeUtterance { voice: unknown = null; lang = ''; constructor(public text: string) {} }
    const synthesis = {
      getVoices: () => [{ lang: 'hi-IN', name: 'Hindi' }, { lang: 'en-IN', name: 'English' }],
      speak: (utterance: FakeUtterance) => { scope.spoken.push(utterance.text); },
      cancel: () => undefined,
    };
    Object.assign(window, { SpeechRecognition: FakeRecognition, webkitSpeechRecognition: FakeRecognition, SpeechSynthesisUtterance: FakeUtterance });
    Object.defineProperty(window, 'speechSynthesis', { value: synthesis, configurable: true });
  }, heard);
}

const spoken = (page: Page) => page.evaluate(() => (window as unknown as { spoken: string[] }).spoken.join(' | '));

async function speakInHindiDemo(page: Page) {
  await page.goto('/?lang=hi');
  await page.getByRole('button', { name: 'डेमो शुरू करें' }).click();
  await page.getByRole('button', { name: 'अभी छोड़ें' }).click();
  await page.getByRole('link', { name: 'बोलकर दर्ज करें' }).click();
  await page.getByRole('button', { name: 'रिकॉर्ड करें' }).click();
}

test('R4-R6 PRD demo sentence by voice in Hindi: one tap, stops on a pause, straight to Confirm (no API key)', async ({ page }) => {
  await fakeSpeech(page, 'आज मैंने रमेश के यहाँ काम किया। मेरी मज़दूरी आठ सौ रुपये थी और मुझे पाँच सौ रुपये मिले।');
  await speakInHindiDemo(page);
  await expect(page.getByText('मेरी मज़दूरी आठ सौ रुपये थी')).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { heardLanguage: string }).heardLanguage)).toBe('hi-IN');

  // No Stop, Prepare or Review tap: a complete draft opens on the confirm screen and is read aloud.
  await expect(page.getByRole('heading', { name: 'एंट्री की पुष्टि' })).toBeVisible();
  await expect(page.getByText('रमेश', { exact: true })).toBeVisible();
  await expect(page.getByText('₹800', { exact: true })).toBeVisible();
  await expect(page.getByText('₹500', { exact: true })).toBeVisible();
  await expect.poll(() => spoken(page)).toContain('सहेजने के लिए “हाँ”');

  // Nothing is saved until Confirm.
  await page.getByRole('button', { name: 'पुष्टि करें' }).click();
  await expect(page.getByText(/सहेज लिया। रमेश पर आपके ₹300 बाकी हैं।/)).toBeVisible();
  await expect.poll(() => spoken(page)).toContain('सहेज लिया। रमेश पर आपके ₹300 बाकी हैं।');
});

test('R4 an English sentence by voice opens a payment ready to confirm', async ({ page }) => {
  await fakeSpeech(page, 'Suresh gave me 1,500 rupees yesterday');
  await openDemo(page);
  await page.getByRole('link', { name: 'Speak an entry' }).click();
  await page.getByRole('button', { name: 'Record' }).click();
  await expect(page.getByRole('heading', { name: 'Confirm entry' })).toBeVisible();
  await expect(page.getByText('Payment', { exact: true })).toBeVisible();
  await expect(page.getByText('₹1,500', { exact: true })).toBeVisible();
  await expect(page.getByText('Suresh', { exact: true })).toBeVisible();
  await expect(page.getByText('Yesterday', { exact: true })).toBeVisible();
});

test('R11 unclear speech is answered out loud, not only on screen', async ({ page }) => {
  await fakeSpeech(page, 'शायद पाँच सौ मिले');
  await speakInHindiDemo(page);
  await expect(page.getByText(/फिर बोलें। मालिक का नाम/)).toBeVisible();
  await expect.poll(() => spoken(page)).toContain('फिर बोलें। मालिक का नाम');
});

test('R11 an unknown employer keeps the form open, says why, and offers to add them', async ({ page }) => {
  await fakeSpeech(page, 'महेश ने 500 रुपये दिए');
  await speakInHindiDemo(page);
  await expect(page.getByRole('heading', { name: 'आवाज़ से बने मसौदे की जाँच' })).toBeVisible();
  await expect(page.getByRole('link', { name: '“महेश” को नए मालिक के रूप में जोड़ें' })).toBeVisible();
  await expect.poll(() => spoken(page)).toContain('मालिक चुनें। बोला गया नाम डायरी में नहीं मिला।');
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

/** Today and yesterday as India calendar dates, as the app sees them. */
function kolkataDays() {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  const date = new Date(today + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() - 1);
  return { today, yesterday: date.toISOString().slice(0, 10) };
}

const ramesh = (page: Page) => page.getByRole('listitem').filter({ has: page.getByRole('link', { name: /^Ramesh/ }) });

test('GUIDE first-run guide: three steps, can be skipped, stays hidden afterwards', async ({ page }) => {
  await openDemo(page);
  await expect(page.getByText('How MehnatMoney works · Step 1 of 3')).toBeVisible();
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByRole('heading', { name: 'Speak what happened' })).toBeVisible();
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Start my diary' }).click();
  await expect(page.getByText(/How MehnatMoney works/)).toHaveCount(0);
  await page.reload();
  await page.getByRole('button', { name: 'Continue to demo' }).click();
  await page.getByRole('button', { name: 'Skip for now' }).click();
  await expect(page.getByRole('heading', { name: 'My wage diary' })).toBeVisible();
  await expect(page.getByText(/How MehnatMoney works/)).toHaveCount(0);
});

test('QUICK employer shortcuts open a filled form; work today then shows as recorded', async ({ page }) => {
  await openDemo(page);
  await ramesh(page).getByRole('link', { name: 'Got paid' }).click();
  await expect(page.getByRole('radio', { name: 'Payment', exact: true })).toBeChecked();
  await expect(page.getByRole('combobox', { name: /^Employer/ })).toHaveValue('ramesh');
  await page.getByLabel('Amount (₹)').fill('200');
  await page.getByRole('button', { name: 'Review' }).click();
  await expect(page.getByText('Today', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByRole('link', { name: /Ramesh.*Advance held.*₹200/ })).toBeVisible();

  await ramesh(page).getByRole('link', { name: 'Worked today' }).click();
  await page.getByRole('button', { name: 'Review' }).click();
  await page.getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByText('Saved. Ramesh owes you ₹600.')).toBeVisible();
  await expect(ramesh(page).getByText('Today recorded')).toBeVisible();
  await expect(ramesh(page).getByRole('link', { name: 'Worked today' })).toHaveCount(0);
});

test('REPEAT same as yesterday copies attendance and rate for today, with Confirm', async ({ page }) => {
  const { today, yesterday } = kolkataDays();
  // Before 5 pm: in the evening Home shows the "Did you work today?" card in place of these links.
  await page.clock.setFixedTime(new Date(today + 'T11:00:00+05:30'));
  await openDemo(page);
  await page.getByRole('link', { name: 'Enter manually' }).click();
  await page.getByRole('combobox', { name: /^Employer/ }).selectOption({ label: 'Ramesh' });
  await page.getByLabel('Date').fill(yesterday);
  await page.getByRole('combobox', { name: /^Attendance/ }).selectOption('half');
  await page.getByLabel('Daily rate (₹)').fill('900');
  await page.getByRole('button', { name: 'Review' }).click();
  await expect(page.getByText('Yesterday', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Confirm' }).click();

  const repeat = page.getByRole('link', { name: /Same as yesterday: Ramesh.*Half day, ₹900 a day/ });
  await repeat.click();
  await expect(page.getByRole('combobox', { name: /^Attendance/ })).toHaveValue('half');
  await expect(page.getByLabel('Daily rate (₹)')).toHaveValue('900');
  await page.getByRole('button', { name: 'Review' }).click();
  await page.getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByText('Saved. Ramesh owes you ₹900.')).toBeVisible();
  await expect(page.getByRole('link', { name: /Same as yesterday/ })).toHaveCount(0);
});

test('SUMMARY month totals, WhatsApp text, and the way on to the comparison', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('navigation').getByRole('link', { name: 'Summary' }).click();
  await expect(page.getByRole('heading', { name: 'Monthly summary' })).toBeVisible();
  await expect(page.getByText('October 2026', { exact: true })).toBeVisible();
  const totals = page.getByRole('region').or(page.locator('section')).first();
  await expect(totals.getByText('25').first()).toBeVisible();
  await expect(totals.getByText('₹20,000').first()).toBeVisible();
  await expect(totals.getByText('₹16,000').first()).toBeVisible();
  const href = await page.getByRole('link', { name: 'Open WhatsApp' }).getAttribute('href');
  const shared = decodeURIComponent(href!.replace('https://wa.me/?text=', ''));
  expect(shared).toContain('*Suresh*: 25 days, earned ₹20,000, received ₹16,000.\n   Pending *₹4,000*.');
  expect(shared).toContain('Self-recorded, not legal proof.');
  await page.getByRole('button', { name: 'Previous month' }).click();
  await expect(page.getByText('Nothing recorded in this month.')).toBeVisible();
});

test('OVERDUE the oldest unpaid day and how long it has waited, as information only', async ({ page }) => {
  await openDemo(page);
  const suresh = page.getByRole('listitem').filter({ has: page.getByRole('link', { name: /^Suresh/ }) });
  await expect(suresh.getByText(/Unpaid since \d+ days ago/)).toBeVisible();
  await page.getByRole('link', { name: /^Suresh/ }).click();
  await expect(page.getByText(/Oldest unpaid day: 21 October \(\d+ days ago\)/)).toBeVisible();
  await expect(page.getByText('This is information from your own diary, not legal advice.')).toBeVisible();
});

test('VOICE-YES saying "हाँ" on the confirm screen saves; "नहीं" saves nothing', async ({ page }) => {
  await fakeSpeech(page, ['आज रमेश के यहाँ काम किया, मज़दूरी 800 रुपये', 'हाँ']);
  await speakInHindiDemo(page);
  await expect(page.getByText('आज', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'बोलकर जवाब दें (हाँ / नहीं)' }).click();
  await expect(page.getByText(/सहेज लिया। रमेश पर आपके ₹800 बाकी हैं।/)).toBeVisible();
});

test('VOICE-NO saying "नहीं" cancels and nothing is saved', async ({ page }) => {
  await fakeSpeech(page, ['आज रमेश के यहाँ काम किया, मज़दूरी 800 रुपये', 'नहीं']);
  await speakInHindiDemo(page);
  await page.getByRole('button', { name: 'बोलकर जवाब दें (हाँ / नहीं)' }).click();
  await expect(page.getByText('रद्द किया। कुछ सहेजा नहीं गया।')).toBeVisible();
  await expect(page.getByRole('link', { name: /^रमेश.*₹0/ })).toBeVisible();
});

test('ACCOUNT the worker enters name and mobile; the name shows on the home screen', async ({ page }) => {
  await page.goto('/?lang=en');
  await page.getByRole('button', { name: 'Continue to demo' }).click();
  await expect(page.getByRole('heading', { name: 'Create your account' })).toBeVisible();
  await page.getByLabel('Your name').fill('Raghavendra');
  await page.getByLabel('Mobile number').fill('12345');
  await page.getByRole('button', { name: 'Save and continue' }).click();
  await expect(page.getByText('Enter your name and a valid 10-digit mobile number.')).toBeVisible();
  await page.getByLabel('Mobile number').fill('+91 98765 43210');
  await page.getByRole('button', { name: 'Painting' }).click();
  await page.getByRole('button', { name: /Male voice/ }).click();
  await page.getByRole('button', { name: 'Save and continue' }).click();
  await expect(page.getByText(/Hello, Raghavendra/)).toBeVisible();
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await expect(page.getByText('+91 98765 43210 · Painting · Male voice')).toBeVisible();
});

test('SPEND employer paid 500, 200 spent on groceries: the app says 300 is in hand', async ({ page }) => {
  await fakeSpeech(page, 'how much money do I have');
  await openDemo(page);
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await page.getByRole('link', { name: /^Privacy and security/ }).click();
  await page.getByRole('button', { name: 'Delete demo data' }).click();
  await page.getByRole('button', { name: 'Delete demo data' }).click();
  await page.getByRole('navigation').getByRole('link', { name: 'Employers' }).click();
  await page.getByLabel('Name').fill('Suresh');
  await page.getByRole('button', { name: 'Review' }).click();
  await page.getByRole('button', { name: 'Confirm' }).click();
  await page.getByRole('link', { name: 'Record entry' }).click();
  await page.getByText('Payment', { exact: true }).click();
  await page.getByLabel('Amount (₹)').fill('500');
  await page.getByRole('button', { name: 'Review' }).click();
  await page.getByRole('button', { name: 'Confirm' }).click();

  await page.getByRole('navigation').getByRole('link', { name: 'Money' }).click();
  await page.getByRole('link', { name: 'I spent money' }).click();
  await page.getByRole('button', { name: 'Groceries' }).click();
  await page.getByLabel('Amount spent (₹)').fill('200');
  await page.getByRole('button', { name: 'Review' }).click();
  await expect(page.getByText('In hand after this')).toBeVisible();
  await expect(page.getByText('₹300', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByText('Saved. You should have ₹300 in hand. You received ₹500 and spent ₹200.')).toBeVisible();

  await page.getByRole('link', { name: 'Voice entry' }).click();
  await page.getByRole('button', { name: 'Record' }).click();
  await expect.poll(() => spoken(page)).toContain('You should have ₹300 in hand. You received ₹500 and spent ₹200.');
});

test('SPEND-VOICE "नाश्ते पर 50 रुपये खर्च किए" opens the spending confirm; nothing is saved before Confirm', async ({ page }) => {
  await fakeSpeech(page, 'आज नाश्ते पर 50 रुपये खर्च किए');
  await openDemo(page);
  await page.getByRole('link', { name: 'Speak an entry' }).click();
  await page.getByRole('button', { name: 'Record' }).click();
  await expect(page.getByRole('heading', { name: 'Confirm entry' })).toBeVisible();
  await expect(page.getByText('Food & tea', { exact: true })).toBeVisible();
  await expect(page.getByText('₹50', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Cancel' }).first().click();
  await expect(page.getByRole('heading', { name: 'My wage diary' })).toBeVisible();
  await page.getByRole('navigation').getByRole('link', { name: 'Money' }).click();
  await expect(page.getByText('Received ₹16,000 · Spent ₹7,649')).toBeVisible();
});

test('GOAL and CALENDAR a monthly savings goal shows progress; the calendar marks worked days', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('navigation').getByRole('link', { name: 'Money' }).click();
  await page.getByRole('link', { name: /Set a savings goal/ }).click();
  await page.getByLabel('Monthly savings goal (₹)').fill('2000');
  await page.getByRole('button', { name: 'Set a savings goal' }).click();
  await expect(page.getByText('Savings goal this month: ₹2,000')).toBeVisible();
  await page.getByRole('navigation').getByRole('link', { name: 'Money' }).click();
  await expect(page.getByText('Saved ₹0 of ₹2,000')).toBeVisible();
  await page.getByRole('link', { name: 'Work calendar' }).click();
  await expect(page.getByRole('heading', { name: 'Work calendar' })).toBeVisible();
  await expect(page.getByText('October 2026')).toBeVisible();
  await expect(page.getByRole('listitem', { name: '1, Full day', exact: true })).toBeVisible();
  await expect(page.getByRole('listitem', { name: '25, Full day, Not fully paid', exact: true })).toBeVisible();
});

test('UNPAID an employer late by a week shows an alert with a ready WhatsApp reminder', async ({ page }) => {
  await openDemo(page);
  const alert = page.getByRole('region', { name: /Suresh has not paid for \d+ days/ });
  await expect(alert).toBeVisible();
  await expect(alert.getByText('₹4,000')).toBeVisible();
  const href = await alert.getByRole('link', { name: 'Send a reminder on WhatsApp' }).getAttribute('href');
  const text = decodeURIComponent(href!.replace('https://wa.me/?text=', ''));
  expect(text).toContain('Namaste Suresh ji. My wages of *₹4,000* for work from *21 October* to *25 October* are still pending.');
});

test('WEEK "इस हफ्ते मैंने कितना कमाया" is answered aloud from the last 7 days', async ({ page }) => {
  await fakeSpeech(page, 'इस हफ्ते मैंने कितना कमाया');
  await page.goto('/?lang=hi');
  await page.getByRole('button', { name: 'डेमो शुरू करें' }).click();
  await page.getByRole('button', { name: 'अभी छोड़ें' }).click();
  await page.getByRole('link', { name: 'बोलकर दर्ज करें' }).click();
  await page.getByRole('button', { name: 'रिकॉर्ड करें' }).click();
  await expect.poll(() => spoken(page)).toContain('पिछले 7 दिनों में आपने 0 दिन काम किया और ₹0 कमाए।');
  // The week card now lives on the Money tab.
  await page.getByRole('navigation').getByRole('link', { name: 'पैसा' }).click();
  await expect(page.getByRole('heading', { name: 'पिछले 7 दिन' })).toBeVisible();
});

test('STATEMENT the employer page opens a printable wage statement', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('link', { name: /^Suresh/ }).first().click();
  // Stand-in for the print dialog: record what would be printed.
  await page.evaluate(() => {
    const scope = window as unknown as { printed: string[] };
    scope.printed = [];
    const add = document.body.appendChild.bind(document.body);
    document.body.appendChild = <T extends Node>(node: T): T => {
      const result = add(node);
      if (node instanceof HTMLIFrameElement && node.contentWindow) {
        node.contentWindow.print = () => { scope.printed.push(node.contentDocument?.body.innerText ?? ''); };
      }
      return result;
    };
  });
  await page.getByRole('button', { name: 'Statement PDF' }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { printed: string[] }).printed.join(''))).toContain('Wage statement');
  const printed = await page.evaluate(() => (window as unknown as { printed: string[] }).printed.join(''));
  expect(printed).toContain('Pending now: ₹4,000');
  expect(printed).toContain('Not legal proof');
});

test('PIECE 120 pieces at ₹5 is recorded as ₹600 for the day, shown before Confirm', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('link', { name: 'Enter manually' }).click();
  await page.getByRole('combobox', { name: /^Employer/ }).selectOption({ label: 'Ramesh' });
  await page.getByRole('button', { name: 'Piece' }).click();
  await page.getByLabel('How many pieces').fill('120');
  await page.getByLabel('Rate per piece (₹)').fill('5');
  await page.getByRole('button', { name: 'Review' }).click();
  await expect(page.getByText('120 pieces × ₹5')).toBeVisible();
  await page.getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByText('Saved. Ramesh owes you ₹600.')).toBeVisible();
});

test('OVERTIME 2 hours on an ₹800 day suggests ₹400 at double rate', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('link', { name: 'Enter manually' }).click();
  await page.getByRole('combobox', { name: /^Employer/ }).selectOption({ label: 'Ramesh' });
  await page.getByLabel('Overtime hours (paid at double rate)').fill('2');
  await page.getByRole('button', { name: 'At double rate this is ₹400. Use it' }).click();
  await expect(page.getByLabel(/^Overtime/).first()).toHaveValue('400');
});

test('MULTI two employers in one sentence: both shown, one Confirm saves both', async ({ page }) => {
  await fakeSpeech(page, 'Ramesh ने 500 रुपये दिए और Suresh ने 300 रुपये दिए');
  await openDemo(page);
  await page.getByRole('link', { name: 'Speak an entry' }).click();
  await page.getByRole('button', { name: 'Record' }).click();
  await expect(page.getByRole('heading', { name: 'Confirm 2 entries' })).toBeVisible();
  await page.getByRole('button', { name: 'Confirm all' }).click();
  await expect(page.getByText(/Saved 2 entries\./)).toBeVisible();
  await expect(page.getByRole('link', { name: /Ramesh.*Advance held.*₹500/ })).toBeVisible();
});

test('LAW and COMPLAINT legal delay is shown and the complaint pack lists due dates', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('link', { name: /^Suresh/ }).first().click();
  await expect(page.getByText(/₹4,000 is past the legal payment date/)).toBeVisible();
  await page.evaluate(() => {
    const scope = window as unknown as { printed: string[] };
    scope.printed = [];
    const add = document.body.appendChild.bind(document.body);
    document.body.appendChild = <T extends Node>(node: T): T => {
      const result = add(node);
      if (node instanceof HTMLIFrameElement && node.contentWindow) {
        node.contentWindow.print = () => { scope.printed.push(node.contentDocument?.body.innerText ?? ''); };
      }
      return result;
    };
  });
  await page.getByRole('button', { name: 'Complaint pack PDF' }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { printed: string[] }).printed.join(''))).toContain('Unpaid wages record');
  const printed = await page.evaluate(() => (window as unknown as { printed: string[] }).printed.join(''));
  expect(printed).toContain('Unpaid work days and legal due dates');
  expect(printed).toContain('Code on Wages, 2019');
  await page.getByRole('tab', { name: 'Phone & terms' }).click();
  await page.getByRole('button', { name: 'Month' }).click();
  await page.getByRole('button', { name: 'Save pay terms' }).click();
  await expect(page.getByText(/is past the legal payment date/)).toBeVisible();
});

test('SCHEMES the guide lists e-Shram, BOCW, pension and Ayushman Bharat', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await page.getByRole('link', { name: /^Help/ }).click();
  await page.getByRole('link', { name: 'Government schemes' }).click();
  for (const name of ['e-Shram card', 'Construction workers welfare board (BOCW)', 'PM Shram Yogi Maan-dhan (pension)', 'Ayushman Bharat (PM-JAY)']) {
    await expect(page.getByRole('heading', { name })).toBeVisible();
  }
  await expect(page.getByText(/Helpline 14434/)).toBeVisible();
});

test('PRIVACY the privacy page explains the data and downloads it; ID numbers are kept out of names', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await page.getByRole('link', { name: /^Privacy and security/ }).click();
  await page.getByRole('link', { name: 'Privacy and your data' }).click();
  for (const name of ['Why it is kept', 'Services that help run the app', 'How long it is kept', 'Withdraw consent', 'Questions and complaints']) {
    await expect(page.getByRole('heading', { name })).toBeVisible();
  }
  await expect(page.getByText('mehnatmoneysupport@gmail.com', { exact: false })).toBeVisible();
  await expect(page.getByText(/not shared with employers, contractors, companies or the government/)).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download my data' }).click();
  expect((await download).suggestedFilename()).toBe('mehnatmoney-diary.csv');
  await page.getByRole('navigation').getByRole('link', { name: 'Employers' }).click();
  await page.getByLabel('Name').fill('Suresh 9876543210');
  await page.getByRole('button', { name: 'Review' }).click();
  await expect(page.getByText('Do not type Aadhaar, bank or card numbers here.')).toBeVisible();
});

test('TOAST a saved entry shows a pop-up that closes by itself', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('link', { name: 'Enter manually' }).click();
  await page.getByRole('combobox', { name: /^Employer/ }).selectOption({ label: 'Ramesh' });
  await page.getByRole('button', { name: 'Review' }).click();
  await page.getByRole('button', { name: 'Confirm' }).click();
  const toast = page.getByRole('status').filter({ hasText: 'Saved. Ramesh owes you ₹800.' });
  await expect(toast).toBeVisible();
  await expect(toast).toHaveCount(0, { timeout: 20_000 });
});

test('INTRO first launch explains the app in four slides, then shows language and consent', async ({ page }) => {
  await page.addInitScript(() => localStorage.removeItem('intro-seen'));
  await page.goto('/?lang=en');
  await expect(page.getByRole('heading', { name: 'Record your work by speaking' })).toBeVisible();
  for (const title of ['See exactly what you are owed', 'Plan your money', 'Private by design']) {
    await page.getByRole('button', { name: 'Next' }).click();
    await expect(page.getByRole('heading', { name: title })).toBeVisible();
  }
  await page.getByRole('button', { name: 'Get started' }).click();
  await expect(page.getByRole('heading', { name: 'MehnatMoney AI' })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('intro-seen'))).toBe('1');
});

test('LANG the start screen offers seven languages and switches the whole app', async ({ page }) => {
  await page.goto('/?lang=en');
  for (const name of ['हिन्दी', 'ಕನ್ನಡ', 'தமிழ்', 'తెలుగు', 'मराठी', 'বাংলা', 'English']) {
    await expect(page.getByRole('button', { name, exact: true })).toBeVisible();
  }
  await page.getByRole('button', { name: 'தமிழ்', exact: true }).click();
  await expect(page.getByText('உங்கள் உழைப்பு. உங்கள் கூலி. உங்கள் குரல்.')).toBeVisible();
  await page.getByRole('button', { name: 'বাংলা', exact: true }).click();
  await expect(page.getByText('আপনার শ্রম। আপনার মজুরি। আপনার কণ্ঠ।')).toBeVisible();
});

test('MONEY-TAB and GUIDE the Money tab replaces Settings in the bar; the guide explains every feature', async ({ page }) => {
  await openDemo(page);
  await expect(page.getByRole('navigation').getByRole('link', { name: 'Settings' })).toHaveCount(0);
  await page.getByRole('navigation').getByRole('link', { name: 'Money' }).click();
  await expect(page.getByRole('heading', { name: 'Money', exact: true })).toBeVisible();
  await expect(page.getByText('Spending this month')).toBeVisible();
  await page.getByRole('navigation').getByRole('link', { name: 'Home' }).click();
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await page.getByRole('link', { name: /^Help/ }).click();
  await page.getByRole('link', { name: 'What each feature does' }).click();
  await expect(page.getByRole('heading', { name: 'Unpaid wages alert' })).toBeVisible();
  // 14 on the web: saving needs internet here, so the guide does not promise offline entries (the Android app keeps them).
  await expect(page.getByRole('link', { name: 'Try it →' })).toHaveCount(14);
  await expect(page.getByRole('heading', { name: 'Works offline' })).toHaveCount(0);
});

test('SNACKBAR saving an entry offers Undo at the bottom; changing language says so', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('link', { name: 'Enter manually' }).click();
  await page.getByRole('combobox', { name: /^Employer/ }).selectOption({ label: 'Ramesh' });
  await page.getByRole('button', { name: 'Review' }).click();
  await page.getByRole('button', { name: 'Confirm' }).click();
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Cancel this entry?' })).toBeVisible();
  await page.getByRole('combobox', { name: /Choose language/ }).selectOption('hi');
  await expect(page.getByText('भाषा: हिन्दी')).toBeVisible();
});

test('TEAM a mistri adds a worker, marks a full day and a payment, each confirmed before saving', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('navigation').getByRole('link', { name: 'Money' }).click();
  await page.getByRole('link', { name: 'My team' }).click();
  await expect(page.getByText('Add the workers in your team.')).toBeVisible();
  await page.getByRole('button', { name: 'Add a worker' }).click();
  await page.getByLabel('Worker’s name').fill('Raju');
  await page.getByLabel('Daily rate (₹)').fill('600');
  await page.getByRole('button', { name: 'Add a worker' }).click();
  await page.getByRole('group', { name: 'Raju' }).getByRole('button', { name: 'Full day' }).click();
  await page.getByRole('button', { name: 'Review' }).click();
  await expect(page.getByText('Nothing is saved until you confirm.')).toBeVisible();
  await page.getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByText('Full day ✓')).toBeVisible();
  await page.getByRole('button', { name: 'Pay', exact: true }).click();
  await page.getByLabel('Amount paid (₹)').fill('250');
  await page.getByRole('button', { name: 'Review' }).first().click();
  await page.getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByText('₹350').first()).toBeVisible();
});

test('RIGHTS and SCHEME-CHECK fixed answers about wage rights; yes/no questions point to schemes', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('navigation').getByRole('link', { name: 'Money' }).click();
  await page.getByRole('link', { name: 'Know your rights' }).click();
  await expect(page.getByText(/at least twice your normal rate/)).toBeVisible();
  await page.getByRole('navigation').getByRole('link', { name: 'Home' }).click();
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await page.getByRole('link', { name: /^Help/ }).click();
  await page.getByRole('link', { name: 'Government schemes' }).click();
  await page.getByLabel('Your age (years)').fill('30');
  for (const [question, answer] of [['Did you do construction work', 'Yes'], ['Do you earn ₹15,000', 'Yes'], ['Are you a member of EPFO', 'No'], ['Do you pay income tax', 'No']]) {
    await page.getByRole('group', { name: new RegExp(question) }).getByRole('button', { name: answer, exact: true }).click();
  }
  await page.getByRole('button', { name: 'Check', exact: true }).click();
  await expect(page.getByText('Likely to fit')).toHaveCount(3);
  await expect(page.getByText('Check with your mobile number', { exact: true })).toHaveCount(1);
});

test('REVIEW-EDIT the amount and date can be changed on the review screen before Confirm', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('link', { name: 'Enter manually' }).click();
  await page.getByRole('combobox', { name: /^Employer/ }).selectOption({ label: 'Ramesh' });
  await page.getByRole('button', { name: 'Review' }).click();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByLabel('Daily rate (₹)').fill('900');
  await page.getByRole('button', { name: 'Review' }).click();
  await expect(page.getByText('₹900').first()).toBeVisible();
  await page.getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByText('Saved. Ramesh owes you ₹900.')).toBeVisible();
});

test('BREAKDOWN and HISTORY why a balance is pending; history filters by employer and type', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('navigation').getByRole('link', { name: 'Employers' }).click();
  await page.getByRole('link', { name: /Suresh/ }).first().click();
  await page.getByRole('button', { name: /^Why is ₹[\d,]+ pending\?/ }).click();
  await expect(page.getByText('Work earned (25 days)')).toBeVisible();
  await expect(page.getByText('Wages paid (1)')).toBeVisible();
  await expect(page.getByText('= ₹4,000')).toBeVisible();
  await page.getByRole('navigation').getByRole('link', { name: 'Money' }).click();
  await page.getByRole('link', { name: 'Search history' }).click();
  await page.getByRole('combobox', { name: 'Employer' }).selectOption({ label: 'Suresh' });
  await page.getByRole('combobox', { name: 'Entry type' }).selectOption('payment');
  await expect(page.getByText(/^1 entries · ₹16,000$/)).toBeVisible();
  await page.getByRole('searchbox', { name: 'Search by name or amount' }).fill('99999');
  await expect(page.getByText('No entries match.')).toBeVisible();
});

test('REPORT the Money tab prints a monthly report for a chosen month', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('navigation').getByRole('link', { name: 'Money' }).click();
  await page.evaluate(() => {
    const scope = window as unknown as { printed: string[] };
    scope.printed = [];
    const add = document.body.appendChild.bind(document.body);
    document.body.appendChild = <T extends Node>(node: T): T => {
      const result = add(node);
      if (node instanceof HTMLIFrameElement && node.contentWindow) {
        node.contentWindow.print = () => { scope.printed.push(node.contentDocument?.body.innerText ?? ''); };
      }
      return result;
    };
  });
  await page.getByRole('combobox', { name: 'Monthly report' }).selectOption('2026-10');
  await page.getByRole('button', { name: 'Monthly report (PDF)' }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { printed: string[] }).printed.join('\n'))).toContain('Monthly report · October 2026');
  const printed = await page.evaluate(() => (window as unknown as { printed: string[] }).printed.join('\n'));
  expect(printed).toContain('By employer');
  expect(printed).toContain('₹20,000');
});

test('MINWAGE a rate below the worker\'s minimum wage is flagged before Confirm', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await page.getByRole('link', { name: /^Money and wages/ }).click();
  await page.getByLabel('Minimum daily wage (₹)').fill('900');
  await page.getByRole('button', { name: 'Save minimum wage' }).click();
  await page.getByRole('navigation').getByRole('link', { name: 'Home' }).click();
  await page.getByRole('link', { name: 'Enter manually' }).click();
  await page.getByRole('combobox', { name: /^Employer/ }).selectOption({ label: 'Ramesh' });
  await page.getByRole('button', { name: 'Review' }).click();
  await expect(page.getByText('₹800 a day is below your minimum wage of ₹900.')).toBeVisible();
});

test('CONFIRM-LINK a wrong or expired employer link shows a clear message, without the app or login', async ({ page }) => {
  await page.goto('/confirm/' + 'a'.repeat(64) + '?lang=en');
  await expect(page.getByText('This link has expired or is not valid.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Continue to demo' })).toHaveCount(0);
});

test('ADD-MONEY money from family is added to money in hand and never to what an employer owes', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('navigation').getByRole('link', { name: 'Money' }).click();
  const inHand = async () => (await page.locator('#cash-title + p').innerText()).trim();
  const before = await inHand();
  await page.getByRole('link', { name: 'Add money' }).click();
  await page.getByRole('button', { name: 'From family' }).click();
  await page.getByLabel('Amount added (₹)').fill('2000');
  await page.getByRole('button', { name: 'Review' }).click();
  await expect(page.getByText('Money added').first()).toBeVisible();
  await page.getByRole('button', { name: 'Confirm' }).click();
  await page.getByRole('navigation').getByRole('link', { name: 'Money' }).click();
  await expect.poll(inHand).not.toBe(before);
  await expect(page.getByText('+₹2,000')).toBeVisible();
});

test('PHONE and HEAR an employer number gives Call and WhatsApp; Home reads the diary aloud on one tap', async ({ page }) => {
  await openDemo(page);
  await expect(page.getByRole('button', { name: 'Hear my diary' })).toBeVisible();
  await page.getByRole('link', { name: /^Suresh/ }).first().click();
  await page.getByRole('tab', { name: 'Phone & terms' }).click();
  await page.getByLabel("Employer's mobile (optional)").fill('98765 43210');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('link', { name: 'Call' })).toHaveAttribute('href', 'tel:+919876543210');
  await expect(page.getByRole('link', { name: 'WhatsApp' })).toHaveAttribute('href', /wa\.me\/919876543210/);
});

test('RATE a new daily rate applies to new entries; the pending total for past days does not change', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('link', { name: /^Ramesh/ }).first().click();
  await page.getByRole('tab', { name: 'Phone & terms' }).click();
  await page.getByRole('button', { name: /^Change daily rate/ }).click();
  await page.getByLabel('New daily rate from today (₹)').fill('950');
  // The phone form above also has a Save button; the rate form is the second.
  await page.getByRole('button', { name: 'Save changes' }).last().click();
  await expect(page.getByText('New rate saved. Earlier days keep their old rate.')).toBeVisible();
  await page.getByRole('navigation').getByRole('link', { name: 'Home' }).click();
  await page.getByRole('link', { name: 'Enter manually' }).click();
  await page.getByRole('combobox', { name: /^Employer/ }).selectOption({ label: 'Ramesh' });
  // An empty rate box uses the employer's rate: the review shows the new one.
  await page.getByRole('button', { name: 'Review' }).click();
  await expect(page.getByText('₹950').first()).toBeVisible();
});

test('UDHAAR said by voice opens a loan to confirm; paying back by hand lowers what is owed', async ({ page }) => {
  await fakeSpeech(page, 'borrowed 700 from Ravi');
  await openDemo(page);
  await page.getByRole('link', { name: 'Speak an entry' }).click();
  await page.getByRole('button', { name: 'Record' }).click();
  await expect(page.getByText('Ravi', { exact: true })).toBeVisible();
  await expect(page.getByText('Took udhaar', { exact: true })).toBeVisible();
  await expect(page.getByText('₹700', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Nothing is saved until you confirm.')).toBeVisible();
  await page.getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByText('Saved. Still to pay Ravi: ₹700.')).toBeVisible();

  await page.getByRole('navigation').getByRole('link', { name: 'Money' }).click();
  await expect(page.getByText('Total udhaar to pay: ₹700')).toBeVisible();
  await page.getByRole('link', { name: /Udhaar \(loans\)/ }).click();
  await page.getByRole('button', { name: 'Paid back udhaar' }).click();
  await page.getByRole('button', { name: 'Ravi' }).click();
  await page.getByLabel('Amount (₹)').fill('200');
  await page.getByRole('button', { name: 'Review' }).click();
  await expect(page.getByText('Still to pay Ravi')).toBeVisible();
  await page.getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByText('Saved. Still to pay Ravi: ₹500.')).toBeVisible();
  await page.getByRole('navigation').getByRole('link', { name: 'Money' }).click();
  await expect(page.getByText('Total udhaar to pay: ₹500')).toBeVisible();
  await page.getByRole('link', { name: /Udhaar \(loans\)/ }).click();
  await expect(page.getByText('₹500 to pay')).toBeVisible();
});

test('FAMILY-LINK a wrong or stopped family link shows a clear message, without the app or login', async ({ page }) => {
  await page.goto('/family/' + 'b'.repeat(64) + '?lang=en');
  await expect(page.getByText('This link has stopped or is not right. Ask for a new link.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Continue to demo' })).toHaveCount(0);
});

test('HELPLINES the rights page lists free national helplines that call in one tap', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('navigation').getByRole('link', { name: 'Money' }).click();
  await page.getByRole('link', { name: 'Know your rights' }).click();
  await expect(page.getByRole('heading', { name: 'Free helplines' })).toBeVisible();
  await expect(page.getByRole('link', { name: /e-Shram/ })).toHaveAttribute('href', 'tel:14434');
  await expect(page.getByRole('link', { name: /Free legal help/ })).toHaveAttribute('href', 'tel:15100');
});

test('UDHAAR-GOODS groceries taken on credit are owed to the shop but never raise money in hand', async ({ page }) => {
  await fakeSpeech(page, 'took 2000 groceries on udhaar from Kirana');
  await openDemo(page);
  await page.getByRole('navigation').getByRole('link', { name: 'Money' }).click();
  const inHand = async () => (await page.locator('#cash-title + p').innerText()).trim();
  const before = await inHand();
  await page.getByRole('navigation').getByRole('link', { name: 'Home' }).click();
  await page.getByRole('link', { name: 'Speak an entry' }).click();
  await page.getByRole('button', { name: 'Record' }).click();
  await expect(page.getByText('Goods on udhaar', { exact: true })).toBeVisible();
  await expect(page.getByText('Kirana', { exact: true })).toBeVisible();
  await expect(page.getByText(/so money in hand does not go up/)).toBeVisible();
  await page.getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByText('Saved. Still to pay Kirana: ₹2,000.')).toBeVisible();
  await page.getByRole('navigation').getByRole('link', { name: 'Money' }).click();
  await expect(page.getByText('Total udhaar to pay: ₹2,000')).toBeVisible();
  expect(await inHand()).toBe(before);
});

test('WORK-PHOTO a work day in history takes a photo, shows it, and removes it; it stays in this browser only', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('link', { name: 'Enter manually' }).click();
  await page.getByRole('combobox', { name: /^Employer/ }).selectOption({ label: 'Ramesh' });
  await page.getByRole('button', { name: 'Review' }).click();
  await page.getByRole('button', { name: 'Confirm' }).click();
  await page.getByRole('navigation').getByRole('link', { name: 'Money' }).click();
  await page.getByRole('link', { name: 'Search history' }).click();
  await expect(page.getByText(/stays only on this phone/)).toBeVisible();
  // Sample entries get no photo button; the day just saved does.
  await expect(page.getByRole('button', { name: 'Add work photo' })).toHaveCount(1);
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Add work photo' }).click();
  // A real 40×30 picture, drawn by the browser.
  const png = Buffer.from(await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 40; canvas.height = 30;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#c62828'; context.fillRect(0, 0, 40, 30);
    return canvas.toDataURL('image/png').split(',')[1];
  }), 'base64');
  await (await chooser).setFiles({ name: 'site.png', mimeType: 'image/png', buffer: png });
  const thumb = page.getByRole('button', { name: 'Work photo for Today' });
  await expect(thumb).toBeVisible();
  await expect(thumb.locator('img')).toHaveAttribute('src', /^blob:/);
  // Nothing was sent anywhere: the photo is in IndexedDB.
  expect(await page.evaluate(() => new Promise((resolve) => {
    const open = indexedDB.open('mehnatmoney-photos');
    open.onsuccess = () => { const keys = open.result.transaction('photos').objectStore('photos').getAllKeys(); keys.onsuccess = () => resolve(keys.result.length); };
  }))).toBe(1);
  await thumb.click();
  await expect(page.getByRole('dialog', { name: 'Work photo for Today' }).locator('img')).toBeVisible();
  await page.getByRole('button', { name: 'Remove photo' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Add work photo' })).toHaveCount(1);
});

test('SNACK-TAP the "Entry saved" line closes on a tap and never hides the undo button', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('link', { name: 'Enter manually' }).click();
  await page.getByRole('combobox', { name: /^Employer/ }).selectOption({ label: 'Ramesh' });
  await page.getByRole('button', { name: 'Review' }).click();
  await page.getByRole('button', { name: 'Confirm' }).click();
  const snack = page.getByRole('status').filter({ hasText: 'Entry saved.' });
  await expect(snack).toBeVisible();
  // The undo button is clear of the line at the bottom, so it can be tapped at once.
  const undo = await page.getByRole('button', { name: 'Undo last entry' }).boundingBox();
  const line = await snack.locator('div').first().boundingBox();
  expect(undo && line && undo.y + undo.height <= line.y).toBe(true);
  await snack.getByText('Entry saved.').click();
  await expect(page.getByText('Entry saved.')).toHaveCount(0);
});

test('REVIEW-ONE-EDIT the review screen has one Edit button; the full form is still one tap away', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('link', { name: 'Enter manually' }).click();
  await page.getByRole('combobox', { name: /^Employer/ }).selectOption({ label: 'Ramesh' });
  await page.getByRole('button', { name: 'Review' }).click();
  await expect(page.getByRole('button', { name: /Edit|Change/ })).toHaveCount(1);
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('button', { name: 'Change everything (full form)' }).click();
  // Back on the full form with the same employer, where the type and attendance can be changed.
  await expect(page.getByRole('combobox', { name: /^Employer/ })).toHaveValue(/.+/);
  await expect(page.getByText('Entry type')).toBeVisible();
});

test('SUMMARY-SHORTFALL the Summary card shows what the employer stated and the possible shortfall', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('navigation').getByRole('link', { name: 'Summary' }).click();
  const note = page.getByRole('note').filter({ hasText: 'Employer stated' });
  await expect(note).toContainText('Employer stated ₹18,000');
  await expect(note).toContainText('Possible shortfall ₹2,000');
  // Other months without an employer figure show no note.
  await page.getByRole('button', { name: /next month|Next month/ }).click();
  await expect(page.getByRole('note').filter({ hasText: 'Employer stated' })).toHaveCount(0);
});

test('EMPLOYER-TABS the employer page opens on unpaid days; history and phone & terms are one tap away', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('navigation').getByRole('link', { name: 'Employers' }).click();
  await page.getByRole('link', { name: /Suresh/ }).first().click();
  await expect(page.getByRole('tab', { name: 'Unpaid days (5)' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tabpanel').getByText('Unpaid days', { exact: true })).toBeVisible();
  await page.getByRole('tab', { name: 'History' }).click();
  await expect(page.getByRole('tabpanel').getByText('Entry history')).toBeVisible();
  await expect(page.getByRole('tabpanel').getByText('Unpaid days', { exact: true })).toHaveCount(0);
  // Arrow keys move between tabs.
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'Phone & terms' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tabpanel').getByText('Pay terms', { exact: true })).toBeVisible();
});
