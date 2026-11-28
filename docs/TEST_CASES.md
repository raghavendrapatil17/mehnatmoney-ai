# Test cases

## Automated: money, saving and security

`tests/schema.test.mjs` runs the migration in an in-memory Postgres. It uses a small stand-in for Supabase sign-in, so repeat SEC tests on the real project.

| ID | Checks |
|---|---|
| CALC-01 | ₹800 earned, ₹500 received, ₹300 pending |
| CALC-02 | ₹4,000 pending and ₹2,000 shortfall stay separate |
| CALC-03 | Half day, overtime, absent |
| CALC-04 | Advance above earnings shows as advance held |
| CALC-05 | Payments clear old balance, then oldest days |
| CALC-06 | Deductions affect pending and expected |
| SAVE-01 | Retrying with the same key saves once |
| SAVE-02 | A failed combined entry saves nothing |
| SAVE-03 | Duplicate day, future date, wrong intent rejected |
| SAVE-04 | Undo, re-entry and audit history |
| SEC-01 | One worker cannot reach another's records |
| SEC-02 | No deletes, amount edits, audit changes or anonymous access |
| SEC-03 | Daily AI limit |
| PRIV-01 | Delete my data removes only own records |

## Automated: app logic (`npm test`, Vitest)

| ID | Checks |
|---|---|
| PRIV-02 | `delete-account` deletes data as the user, then the login; refuses unsigned callers; safe to retry |
| REPLY-01..04 | Spoken replies use fixed templates and stored amounts, in Hindi and English |
| NAME-01, NAME-02 | Hindi and English spellings of a name match; sample labels are ignored |
| UI-04 | Two matching employers: the app offers both and never guesses |
| CALC-05, CALC-07 (demo) | Demo unpaid days follow the same oldest-dues-first rule as `work_log_dues` |
| R9 | Undo offers only the latest confirmed command |
| SUM-01 | Month summary per employer and in total, in exact paise |
| OVERDUE-01 | Oldest unpaid day and days waited |
| DATE-01 | Friendly dates: आज / कल / 5 नवंबर, year only when different |
| REPEAT-01 | "Same as yesterday" offers only yesterday's work not yet recorded today |
| VOICE-YES | Spoken haan / nahin / badlo; mixed or unrelated speech is never "yes" |
| SHARE-01 | WhatsApp text uses stored amounts and says it is self-recorded |
| FORMAT-01 | Stored rates go back into inputs exactly; months shift across years |
| DRAFT-01 | Balance after a draft, for the confirm sheet: work and payment, payment into advance, statement unchanged |
| DATE-02 | A typed day/month (5/11) becomes a past India date; impossible dates refused |
| I18N-01 | Every key exists in Hindi, Kannada and English with the same placeholders |
| KN set | 25 Kannada phrases (`tests/utterances.kn.json`): 25/25 intents, 15/15 amounts |
| KN-NAME | ರಮೇಶ್ matches रमेश and Ramesh; Kannada subject-first sentences find the employer |
| VOICE-YES-KN, DATE-KN | ಹೌದು / ಇಲ್ಲ / ಬದಲಿಸಿ on the confirm screen; Kannada money, months and replies |
| LANG-01 (db) | A profile can be Kannada; an unknown language is refused |

## Automated: browser (`npm run test:e2e`, Playwright, Pixel 7 viewport)

R1 consent gate and language, R4-R6 the Hindi demo sentence by voice in one tap, straight to the read-aloud confirm screen
(speech services faked, everything in between real), R11 unclear speech and an unknown employer answered out loud,
an English voice payment, a browser without speech recognition, R6 confirm-then-save with the ₹300 reply, R9 undo, R10 ₹2,000 shortfall,
R3 add employer and unpaid days, UI-08 duplicate day, R12 demo deletion, PWA icons; P1: first-run guide (and that a
language chosen by link survives a reload), employer quick actions, "Same as yesterday", monthly summary and WhatsApp
text, overdue note, spoken "हाँ" saves and "नहीं" saves nothing.

## Parser

The default parser is rule-based (`src/lib/ruleParser.ts`). `npm test` runs it on every phrase in
`tests/utterances.json`, prints intent and amount accuracy, and fails below the PRD targets. Today: 100/100 intents,
59/59 amounts, every field correct. AI-25 onward are written phrases; replace them with real recordings when available. PARSE-01..06 add browser-style transcripts (digits, ₹, commas), romanized Hindi, English, hedged
amounts, dates and prompt-injection text.

`tests/utterances.json` holds 100 phrases. Report intent accuracy and amount accuracy separately. On a set this small, 98% amount accuracy means no amount errors. Test typed text first, then real recordings with background noise.

## Manual checks on a phone

| ID | Step | Expected |
|---|---|---|
| UI-01 | Deny microphone permission | Clear message and manual entry |
| UI-02 | Speak with no internet | Clear error; nothing shown as saved |
| UI-03 | Tap Confirm twice quickly | One record |
| UI-04 | Two employers named Ramesh | App asks which one |
| UI-05 | Unknown employer name | App asks before adding |
| UI-06 | Cancel on confirmation | Nothing saved |
| UI-07 | Phone has no Hindi voice | Reply shown as text |
| UI-08 | Record the same day twice | Friendly message with option to correct |
| UI-09 | Enter an entry just after midnight | India date is correct |
| UI-10 | Delete my data | Records and login removed |
