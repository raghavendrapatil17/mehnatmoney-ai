# MehnatMoney AI: Product Requirements (MVP)

*Your Hard Work. Your Money. Your Voice.*

Version 1.0, 26 November 2026. Assumes a solo developer, a 24-hour build and no existing code. Competition rules are not yet confirmed.

## 1. Problem and users

Daily-wage workers often rely on memory, notebooks or the employer's accounts. Part payments and advances make it hard to know what is still owed.

**Primary user for the MVP:** a construction daily-wage worker who speaks Hindi, uses an Android phone and prefers not to type.

**Pitch:** the worker owns the record, needs no employer to sign up, and can just speak.

These are assumptions. Interview 3 to 5 workers to check them.

## 2. Goals and non-goals

**Goals:** record work and money by voice; show correct pending amounts per employer; show when an employer's stated earnings differ from the worker's record.

**Non-goals:** money transfers, loans, bank access, employer verification, wage recovery, legal advice. Records are self-reported and are not legal proof.

## 3. Scope

| P0: must ship | P1: only if P0 is done and tested | Later |
|---|---|---|
| Demo sign-in, consent, Hindi and English (Kannada added 28 November 2026) | "Same as yesterday" button | Telugu, Tamil |
| Add employers | WhatsApp text summary | Phone OTP and app PIN |
| Record work, payment, advance, deduction | Spoken "haan / nahin" confirmation | PDF reports, reminders |
| Voice entry and manual entry | Monthly summary screen | Offline entry and sync |
| Confirm before saving, undo | Overdue wage information | Profile editing, data export |
| Pending amount per employer | | Welfare schemes, NGO tools |
| Discrepancy check, spoken reply | | |
| Delete my data | | |

Data export is deferred only for the demo. Add it before any real pilot.

Status (28 November 2026): an Android app (Expo, React Native) was approved and built on the shared core with the "Khata Green" design; the web PWA remains as the browser version and demo. Status (27 November 2026): P0 is built. All P1 items were approved and built: "Same as yesterday", a WhatsApp text summary (share sheet, no WhatsApp API), spoken "haan / nahin" confirmation, the monthly summary screen and overdue wage information (information only). UX additions: a skippable first-run guide, per-employer quick actions and friendly dates (आज, कल, 5 नवंबर).

## 4. Requirements and acceptance criteria

| ID | Requirement | Done when |
|---|---|---|
| R1 | Sign in and consent | A new user sees a consent screen in their language before any data is saved |
| R2 | Language | Hindi/English choice changes all screen text and replies |
| R3 | Employers | Worker adds a name and optional daily rate and old balance |
| R4 | Voice input | Tap, speak (up to 30 seconds), see the transcript |
| R5 | Understanding | Speech becomes one allowed intent, or a clarifying question |
| R6 | Confirmation | Employer, date and amounts are shown and read aloud; nothing saves without a Confirm tap |
| R7 | Manual entry | Every record type can be entered with large controls |
| R8 | Balance | Dashboard shows pending and advance held, matching the money rules |
| R9 | Undo | The last confirmed command can be cancelled; history is kept |
| R10 | Discrepancy | Shows days recorded, expected, stated and difference, apart from pending |
| R11 | Spoken reply | Reply is read aloud; if no suitable voice exists, text is shown |
| R12 | Privacy | Delete my data removes all app records and the login |

## 5. Money rules

All amounts are integer paise. Code calculates; the AI never does.

- **Earned for a day** = full rate, half rate or 0, plus overtime. The rate is saved with the entry.
- **Balance per employer** = old balance + earned - agreed deductions - wage payments - advances.
- **Pending** = balance if above 0. **Advance held** = the amount below 0.
- **Total pending** adds pending across employers. One employer's advance never reduces another's dues.
- Payments and deductions clear the **oldest dues first**.
- **Expected for a period** = earned in the period - deductions in the period.
- **Possible shortfall** = expected - employer's stated amount, if above 0. Show a higher stated amount as a difference too.
- One active work entry per employer per day. To correct it, undo or cancel it and enter it again.

**Demo check:** 25 days x ₹800 = ₹20,000 expected. Paid ₹16,000, so ₹4,000 is pending. Stated ₹18,000, so the possible shortfall is ₹2,000.

## 6. Voice and AI design

Decision (27 November 2026): no API keys. Voice uses the browser's speech recognition and a rule-based parser.

1. The browser's speech recognition (Web Speech API, `hi-IN` or `en-IN`) turns speech into text. Chrome uses Google's speech service and Safari uses Apple's. The app does not receive, store or log audio.
2. A rule-based parser in the app (`src/lib/ruleParser.ts`) returns the JSON below. It runs on the phone and needs no network.
3. The app validates it with Zod, finds the employer and date, and shows a confirmation.
4. On Confirm, the app calls `save_entry` with one new UUID, reused on retries.
5. The reply is built from a fixed Hindi/English template using stored values.

Browsers without speech recognition (for example Firefox) show manual entry. The optional OpenAI path
(Edge Functions `transcribe` and `parse-command`) stays in the code, switched off; set `VITE_VOICE_ENGINE=server` and its secrets to use it.

**Intents:** `ADD_EMPLOYER`, `RECORD_WORK`, `RECORD_PAYMENT`, `RECORD_ADVANCE`, `RECORD_WORK_AND_PAYMENT`, `RECORD_DEDUCTION`, `RECORD_STATEMENT`, `GET_PENDING`, `GET_EARNINGS`, `CHECK_DISCREPANCY`, `UNDO_LAST`, `CANCEL`, `CLARIFY`, `UNKNOWN`.

**Parser output.** All keys are present; unknown values are `null`.

```json
{
  "intent": "RECORD_WORK_AND_PAYMENT",
  "employer_name": "रमेश",
  "attendance": "full",
  "wage_rupees": 800,
  "overtime_rupees": null,
  "paid_rupees": 500,
  "deduction_rupees": null,
  "stated_rupees": null,
  "date_ref": "today",
  "period_ref": null
}
```

- `attendance`: `full`, `half`, `absent` or `null`.
- `date_ref`: `today`, `yesterday`, `YYYY-MM-DD` or `null`. The server turns it into a date in Asia/Kolkata. A missing date means today and is shown for confirmation.
- `period_ref`: `this_month`, `last_month` or `null`.
- `wage_rupees` is the amount stated for that day. For a half day with a stated amount, save twice that amount as the daily rate. With no amount, use the employer's default rate, or ask.
- For `CHECK_DISCREPANCY`, use the latest statement for that employer and period, or ask for the stated amount.
- `UNDO_LAST` also needs confirmation.
- The app, not the parser, matches names to employers (including Hindi/English spellings) and asks if unsure. It never creates an employer silently.
- In past-tense speech "कल" means yesterday. If unclear, ask.

## 7. Screens

1. Language and consent
2. Home: total pending, this month's earnings, large microphone button
3. Listening and transcript
4. Confirm: amounts, Confirm, Edit, Cancel
5. Employers and employer detail with unpaid days and undo
6. Discrepancy check
7. Settings: language, delete my data
8. Monthly summary (P1): per month and employer, with a WhatsApp share

## 8. Security and privacy

- Row-level security on all tables; no direct deletes of financial records.
- No API keys in the default voice path. Edge Functions require a signed-in user.
- Optional OpenAI path only: key in server secrets, 100 AI requests per user per day (one voice command uses 2), and a spending limit on the OpenAI account.
- Recording stops at 30 seconds. Do not store or log audio or transcripts.
- Consent text says that the browser's speech service (Google in Chrome, Apple in Safari) turns speech into text.
- Anonymous sign-in is for the demo only: signing out or clearing the browser loses access to the data.
- Review duties under the DPDP Act and Rules before a real pilot.

## 9. Targets (to be measured)

| Measure | Target |
|---|---|
| Money calculation tests | 100% pass |
| Intent accuracy on the test set | at least 90% |
| Amount accuracy on the test set | at least 98% |
| Reply after speaking ends | under 5 seconds |
| Dashboard load, normal network | under 3 seconds |
| One wage entry, tap to saved | under 20 seconds |

## 10. 24-hour plan

| Hours | Work | Exit check |
|---|---|---|
| 0-2 | Voice test: record on a real phone, transcribe Hindi | 5 phrases transcribe usably |
| 2-4 | React, TypeScript, Vite, Tailwind, layout, repo | App opens on phone |
| 4-7 | Supabase, migration, sign-in | Schema tests pass |
| 7-10 | Employers, manual entry, dashboard, undo | Money flow works without AI |
| 10-14 | Voice, parser, confirmation | Demo sentence saves correctly |
| 14-16 | Discrepancy, Hindi text, spoken reply | Demo check matches |
| 16-19 | Tests and phone testing | P0 criteria pass |
| 19-20 | Deploy | Public URL works |
| 20-24 | Buffer, then P1 and demo practice | Two clean demo runs |

If voice fails at hour 2, try another phone, audio format or transcription service before building further.

## 11. Demo script (about 2 minutes)

Before the demo, add sample employer Suresh with 25 work days in October at ₹800, ₹16,000 paid and a stated amount of ₹18,000. Label it as sample data.

1. State the problem in one sentence.
2. Choose Hindi and add Ramesh.
3. Speak the ₹800 earned, ₹500 received sentence.
4. Confirm and show ₹300 pending for Ramesh.
5. Open Suresh and run the discrepancy check: ₹4,000 pending, ₹2,000 possible shortfall.
6. Show undo and delete my data.

## 12. Open questions

- Deadline, eligibility and cross-submission rules?
- Is the product name available?
- Which phones will be used for testing and judging?
