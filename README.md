# MehnatMoney AI

**Your Hard Work. Your Money. Your Voice.**
A multilingual, voice-first wage diary for India's informal workers.

**Status:** P0 is built: consent, Hindi/English, employers, manual and voice entry with confirmation, undo,
balances and unpaid days, the discrepancy check, spoken replies, and Delete my data. It installs as a PWA.
Voice needs no API keys. Saved diaries need Supabase anonymous sign-ins (below).

## Run with one command (Docker)

```sh
docker compose up --build
```

Open http://localhost:8080 and choose **Continue to demo**. No secret keys are needed. Without Docker: `npm ci` then
`npm run dev`. The Android app is in `apps/mobile` (Expo); a ready APK is linked in the submission.

## Screens

| Screen | What the worker can do |
|---|---|
| Consent | Choose Hindi or English, read what is stored and where speech goes, agree, or try the demo |
| Home | Total pending, this month's earnings, a large microphone button, a first-run guide, "Same as yesterday", and per-employer shortcuts (Worked today, Got paid, Advance) with how long the oldest unpaid day has waited |
| Voice entry | Speak; see the transcript; get a draft to check |
| Record entry | Every record type by hand, large controls; confirm screen read aloud; answer "haan / nahin" by voice |
| Employers | Add employers; per employer: balance, unpaid days, overdue note, history, cancel an entry, compare wages |
| Summary | Month by month: days, earned, received, advances, deductions, pending; share on WhatsApp |
| Wage comparison | Days recorded, expected, stated and the difference, apart from pending |
| Settings | Language, show the guide again, sample data, delete my data |

## What it does

- Record work, payments, advances and deductions by voice or touch
- Ask for confirmation before saving
- Show pending wages for each employer
- Compare an employer's stated earnings with the worker's record

It does not move money, give loans, give legal advice or guarantee wage recovery.

## Stack

React 19, TypeScript (strict), Vite, Tailwind v4, shadcn/ui, React Router, TanStack Query, Zod, i18next,
vite-plugin-pwa, Supabase (Auth, Postgres, Edge Functions on Deno), Vitest, PGlite, Playwright, and Node.js 24.
The Android app uses Expo, React Native, Expo Router, and Metro. The web release targets Vercel and Android builds use Expo EAS.

See the [architecture diagrams and stack breakdown](docs/ARCHITECTURE.md).

## Files

| Path | Contents |
|---|---|
| `AGENTS.md` | Rules for Codex and other coding agents |
| `docs/PRD.md` | Scope, rules, AI design, plan (source of truth) |
| `docs/TEST_CASES.md` | Test plan |
| `src/app/` | Entry point, routes, layout, diary provider (TanStack Query), theme |
| `src/features/` | One folder per screen: consent, home, voice, entries, employers, compare, settings |
| `src/components/ui/` | shadcn/ui components |
| `src/lib/` | Money, replies, name matching, Supabase calls |
| `src/locales/` | Hindi and English strings |
| `supabase/migrations/` | Database schema, balances, discrepancy, `save_entry`, `void_command` |
| `supabase/functions/` | `transcribe`, `parse-command`, `delete-account`, shared code |
| `tests/` | Unit tests (Vitest), schema tests (PGlite), browser tests (`tests/e2e`, Playwright) |

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the app locally |
| `npm run build` | Production build with the service worker |
| `npm run lint` / `npm run typecheck` | ESLint; TypeScript and `deno check` of every Edge Function |
| `npm test` | Unit tests: money, replies, name matching, voice parsing, delete-account |
| `npm run test:db` | Runs the migration in in-memory Postgres and checks money and security rules |
| `npm run test:e2e` | Browser tests on an Android phone viewport. First run `npx playwright install chromium` |

## Try the demo frontend

With Node.js 24, run `npm ci` and `npm run dev`. Open the local URL from Vite and choose **Continue to demo**.
The demo keeps edits in the current tab. Wage comparison opens on the October sample for Suresh.

## Enable saved diaries

1. In the Supabase dashboard, open **Authentication → Sign In / Providers** and enable anonymous sign-ins. The same browser profile can reopen the anonymous diary. Clearing browser data loses access to that account.
2. In **Settings → API Keys**, copy the project's publishable key into `.env.local` as `VITE_SUPABASE_PUBLISHABLE_KEY`. Keep the existing `VITE_SUPABASE_URL`. Use only the publishable key in the frontend.
3. Apply the existing schema. Run these from this project directory, with Node.js 24 and the correct project reference.

   ```powershell
   npx.cmd supabase login
   npx.cmd supabase db push --remote=YOUR_PROJECT_REF --dry-run
   npx.cmd supabase db push --remote=YOUR_PROJECT_REF
   ```

4. Restart Vite after editing `.env.local`. Click **Start saved diary**, add an employer, then review and confirm an entry. Refresh and verify that it reappears in the same browser. The **Continue to demo** option uses tab-only sample data.

## Languages

Hindi, Kannada and English, for every screen, spoken reply and voice entry. Voice listens in `hi-IN`, `kn-IN` or `en-IN`.
The rule parser understands Kannada sentences such as “ಇಂದು ರಮೇಶ್ ಅವರ ಬಳಿ ಕೆಲಸ ಮಾಡಿದೆ, ಕೂಲಿ 800, 500 ಸಿಕ್ಕಿತು”,
Kannada number words (ಐನೂರು, ಒಂದೂವರೆ ಸಾವಿರ) and digits (೫೦೦), and matches ರಮೇಶ್ to an employer saved as रमेश or Ramesh.
Saved diaries need migration `0002_kannada.sql` applied before Kannada is chosen:

```powershell
npx.cmd supabase db push --remote=YOUR_PROJECT_REF
```

The Kannada text was written for this project; have a native speaker review it before a pilot.

## Android app (Expo)

`apps/mobile` is the Android app, built with Expo on the same shared core (`packages/core`) and Supabase backend as the web.
It follows the approved "Khata Green" design: big amounts first, one main action per screen, and a raised microphone
in the middle of the tab bar. Voice uses the phone's own speech recognition (`expo-speech-recognition`) and voice
(`expo-speech`). No API keys.

1. `cd apps/mobile`, `npm install`, then copy `.env.example` to `.env.local` with the Supabase URL and publishable key.
2. `npx expo start` and open it in a development build on an Android phone. Speech recognition is a native module,
   so it does not run in Expo Go. `npm run web` shows the screens in a browser.
3. Android build: `npx eas build --platform android --profile preview` gives an installable APK (needs an Expo account).

From the repo root: `npm run mobile:typecheck` and `npm run mobile:bundle` (bundles the app for Android with Metro).

## Voice entry (no API keys)

Voice uses the browser's own speech recognition and a rule-based parser, so it needs no keys and works
in the demo too. Use Chrome on Android or Safari on iPhone; on a computer, Chrome or Edge. The page must be
`localhost` or HTTPS for the microphone.

1. Run `npm run dev`, open the app, choose Hindi, and tap the large microphone button (or **Voice entry**).
2. Tap **Record** once and say “आज मैंने रमेश के यहाँ काम किया। मेरी मज़दूरी आठ सौ रुपये थी और मुझे पाँच सौ रुपये मिले।”
   Recording stops by itself when you pause (or tap **Stop**).
3. A complete entry opens straight on the confirm screen and is read aloud. Tap **Confirm** or answer “हाँ”.
   The reply, spoken and shown, says ₹300 is pending for Ramesh. If something is missing or unclear, the app
   says what to do, out loud as well as on screen.

The parser is in `src/lib/ruleParser.ts`. `npm test` runs it on every phrase in `tests/utterances.json` and prints
intent and amount accuracy. Firefox has no speech recognition, so it shows manual entry.

The speech service belongs to the browser: Chrome sends audio to Google, Safari to Apple. The app itself never
receives, stores or logs audio or transcripts. The consent screen says this.

### Optional: OpenAI voice path

The Edge Functions `transcribe` and `parse-command` remain for anyone who wants OpenAI instead. Set
`VITE_VOICE_ENGINE=server` in `.env.local`, then set `VOICE_AI_PROVIDER=openai`, `OPENAI_API_KEY`,
`OPENAI_TRANSCRIBE_MODEL` and `OPENAI_INTENT_MODEL` in Edge Function secrets (or the `AZURE_OPENAI_*` settings
with `VOICE_AI_PROVIDER=azure`) and deploy:

```powershell
npx.cmd supabase functions deploy transcribe parse-command delete-account --remote=YOUR_PROJECT_REF --use-api
```

## Demo script setup

In a saved diary, open **Settings → Add sample employer (Suresh)**. It saves last month's sample data
(25 days at ₹800, ₹16,000 paid, employer statement ₹18,000) through `save_entry`, labelled as sample in
the employer's name. Wage comparison then shows ₹4,000 pending and a ₹2,000 possible shortfall.

## Deploy to Vercel

`vercel.json` sends every app route to `index.html`. Set `VITE_SUPABASE_URL` and
`VITE_SUPABASE_PUBLISHABLE_KEY` in the Vercel project, with Node.js 24.
