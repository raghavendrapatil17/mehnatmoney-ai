# MehnatMoney AI

**Your Hard Work. Your Money. Your Voice.**
A multilingual, voice-first wage diary for India's informal workers.

**Status:** P0 is built: consent, Hindi/English, employers, manual and voice entry with confirmation, undo,
balances and unpaid days, the discrepancy check, spoken replies, and Delete my data. It installs as a PWA.
The hosted voice flow needs anonymous sign-ins and the Edge Function secrets below.

## What it does

- Record work, payments, advances and deductions by voice or touch
- Ask for confirmation before saving
- Show pending wages for each employer
- Compare an employer's stated earnings with the worker's record

It does not move money, give loans, give legal advice or guarantee wage recovery.

## Stack

React 19, TypeScript (strict), Vite, Tailwind v4, shadcn/ui, React Router, TanStack Query, Zod, i18next,
vite-plugin-pwa, Supabase (Auth, Postgres, Edge Functions on Deno), Vitest, Playwright, Node.js 24, Vercel.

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

## Record a Hindi voice entry

1. Configure **Edge Functions → Secrets** for your voice provider. Both functions validate the Supabase session and check its daily AI quota.

   For **Microsoft Foundry**, use `VOICE_AI_PROVIDER=azure` and set these secrets:

   - `AZURE_OPENAI_ENDPOINT` is the HTTPS resource endpoint from Foundry, such as `https://YOUR-RESOURCE.openai.azure.com` or `https://YOUR-RESOURCE.services.ai.azure.com`.
   - `AZURE_OPENAI_TRANSCRIBE_DEPLOYMENT` is the exact name of an Azure OpenAI audio transcription deployment.
   - `AZURE_OPENAI_INTENT_DEPLOYMENT` is the exact name of a text deployment that supports the Responses API and Structured Outputs.
   - `AZURE_OPENAI_API_KEY` is the resource key. If the resource key is already saved as `OPENAI_API_KEY`, Azure mode can use that value until you move it to `AZURE_OPENAI_API_KEY`.

   For **OpenAI directly**, use `VOICE_AI_PROVIDER=openai` or omit it. Set `OPENAI_API_KEY`, `OPENAI_TRANSCRIBE_MODEL` and `OPENAI_INTENT_MODEL`.

   Deploy the functions after applying the schema. `delete-account` uses the service key that Supabase
   injects into Edge Functions; never put that key in the frontend.

   ```powershell
   npx.cmd supabase functions deploy transcribe parse-command delete-account --remote=YOUR_PROJECT_REF --use-api
   ```

2. Open the saved diary, add an employer named रमेश, and select **Voice entry**. Record “आज मैंने रमेश के यहाँ काम किया। मेरी मज़दूरी आठ सौ रुपये थी और मुझे पाँच सौ रुपये मिले।” Choose **Prepare draft**, check the employer, date and amounts, select **Review**, and then **Confirm**. For a new employer, the balance should show ₹300 pending.
3. For an HTTPS phone test, link a Vercel preview with the Vite preset and Node.js 24. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in Preview environment variables, then run `npx.cmd vercel deploy`. Open the returned HTTPS URL in Android Chrome and start a saved diary in that browser. Repeat on iPhone Safari if available.
4. For the transcription smoke test, check five usable transcripts. Check that names, times, and amounts are preserved where present.

   - आज मैंने रमेश के यहाँ काम किया।
   - आज मेरी मज़दूरी आठ सौ रुपये थी।
   - रमेश ने मुझे पाँच सौ रुपये दिए।
   - कल मैंने आधा दिन काम किया।
   - इस महीने मुझे दो हज़ार रुपये एडवांस मिले।

The page and function do not save or log the audio or transcript. Audio stops at 30 seconds. A draft with an unmatched employer requires a manual selection. You can also enter the details manually from the voice screen.

## Demo script setup

In a saved diary, open **Settings → Add sample employer (Suresh)**. It saves last month's sample data
(25 days at ₹800, ₹16,000 paid, employer statement ₹18,000) through `save_entry`, labelled as sample in
the employer's name. Wage comparison then shows ₹4,000 pending and a ₹2,000 possible shortfall.

## Deploy to Vercel

`vercel.json` sends every app route to `index.html`. Set `VITE_SUPABASE_URL` and
`VITE_SUPABASE_PUBLISHABLE_KEY` in the Vercel project, with Node.js 24.
