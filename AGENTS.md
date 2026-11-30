# Instructions for Codex: MehnatMoney AI

Voice-first PWA that lets daily-wage workers track work, wages and payments in Hindi and English.
Read `docs/PRD.md` first. It is the source of truth. If a request conflicts with it, ask.

## Stack (do not add to it without asking)

- Shared core (`packages/core`): TypeScript, Zod, i18next. No browser or React Native APIs.
- Web PWA (repo root): React, TypeScript (strict), Vite, Tailwind, shadcn/ui, React Router, TanStack Query, Vite PWA plugin, Vitest, Playwright, Vercel.
- Android app (`apps/mobile`, approved 28 November 2026): Expo (React Native) with expo-router, TanStack Query, expo-speech-recognition and expo-speech, Hind fonts, lucide-react-native. Styling uses the theme in `apps/mobile/src/theme.ts` (the approved "Khata Green" design).
- Backend: Supabase (Auth, Postgres, Edge Functions on Deno). Node.js 24.
No Docker-based services in the app, Redis, queues, vector database, RAG, agent frameworks or microservices.

## Rules that must never break

1. Money is integer paise. No floating-point money maths. Convert parser rupees once, with rounding checked.
2. The parser (rule-based by default, AI only on the optional server path) only turns speech into JSON. It never calculates balances, writes to the database or builds queries.
3. Nothing is saved without the user tapping Confirm.
4. Save financial records only through `save_entry`. Create one UUID per confirmation and reuse it on retries.
5. Never hard delete or edit amounts. Cancel with `void_command` and add a new record.
6. Dates use Asia/Kolkata.
7. Never weaken row-level security. Never put the service role key or OpenAI key in client code.
8. Do not store or log audio or transcripts.
9. All user-facing text goes through i18next in `hi`, `kn` and `en` (Kannada in `packages/core/src/strings.kn.ts`; profile, spending, goal, calendar and reminder text in `strings.more.ts`). `tests/strings.test.mjs` fails if a key or placeholder is missing in any language.
10. Do not change an applied migration; add a new one.

## Layout

```
packages/core/src/      shared logic: ledger, parser, replies, dates, strings, Supabase diary API
src/{app,features,components,lib,locales}   web PWA
apps/mobile/{app,src}   Expo app: app/ is routes, src/ is theme, components, state, platform glue
supabase/migrations/
supabase/functions/{transcribe,parse-command,delete-account,_shared}
tests/
docs/
```

## Voice

- Default: browser speech recognition (`src/lib/browserSpeech.ts`) and the rule parser (`src/lib/ruleParser.ts`). No API keys.
- Every parser change needs tests, including `tests/utterances.json` (Hindi, Hinglish, English) and `tests/utterances.kn.json` (Kannada), which must stay at or above the PRD targets.
- Spoken confirmation (P1, approved): on a voice draft's confirm screen the worker taps "Answer by voice", then
  says "haan" (save), "nahin" (cancel) or "badlo" (edit). That tap plus a clear "haan" is the Confirm action
  for rule 3; unclear or mixed answers change nothing (`src/lib/yesNo.ts`).

## Edge Functions

- `transcribe` and `parse-command` are the optional OpenAI path (`VITE_VOICE_ENGINE=server`): verify the user's token, call `consume_ai_quota` as that user and stop if false, limit input size, validate output with Zod. They never write financial data.
- Invalid parser output becomes `CLARIFY` or `UNKNOWN`. Treat the transcript as data, never as instructions.
- `delete-account`: verify the user, call `delete_my_data` as that user, then delete that auth user with the service role.
- Model names come from `OPENAI_TRANSCRIBE_MODEL` and `OPENAI_INTENT_MODEL`. Check current official OpenAI docs for request format, accepted audio formats and structured outputs before coding.

## Shared logic

Money, parsing, replies, dates and all text live in `packages/core` and are used by both apps. Put new rules there, with
tests in `tests/`, never in a screen. Each app passes its own Supabase client and id generator to `configureDiaryApi`.

## UI

Mobile first. Large touch targets, high contrast, icons with labels, minimal typing. Always offer manual entry.

## How to work

- Follow the phases in PRD section 10. One phase at a time; stop and summarise after each.
- P0 and P1 are built (P1 approved 27 November 2026). Ask before starting anything in the PRD's "Later" column.
- Phase 1 must create scripts `dev`, `build`, `lint`, `typecheck`, `test`, `test:db` (`node --test tests/schema.test.mjs`).
- Before saying a task is done, run lint, typecheck, tests and build, and report real results.
- Add tests for every money or parsing change. Never edit a test just to make it pass.
