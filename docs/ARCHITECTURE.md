# MehnatMoney AI architecture

MehnatMoney is a wage diary with two clients. The web PWA and Android app use the same TypeScript rules for voice commands, money, dates, and confirmations. Both use Supabase for signed-in diaries.

## System diagram

Solid arrows show the default paths. Dashed arrows show the optional web voice path through the server.

```mermaid
flowchart LR
    Worker["Worker"]
    Web["Web PWA<br/>React and Vite"]
    Android["Android app<br/>Expo and React Native"]
    BrowserSpeech["Browser speech recognition<br/>and speech synthesis"]
    PhoneSpeech["Phone speech recognition<br/>and text to speech"]
    Vault[("Android encrypted cache<br/>and offline outbox")]
    Core["Shared TypeScript core<br/>Parser, validation, money, dates, and diary API"]

    subgraph Backend["Supabase"]
        Auth["Auth<br/>Guest account and session"]
        DataApi["Data API<br/>Table reads and RPCs"]
        Postgres[("Postgres<br/>Diary, RLS, views, and RPCs")]
        Delete["Delete-account Edge Function"]
        Voice["Transcribe and parse-command Edge Functions"]
    end

    Provider["OpenAI or Microsoft Foundry"]

    Worker --> Web
    Worker --> Android
    Web <-->|Speech| BrowserSpeech
    Android <-->|Speech| PhoneSpeech
    Android <-->|Cache and confirmed offline changes| Vault
    Web --> Core
    Android --> Core
    Core <-->|Sign-in and session| Auth
    Core <-->|Session JWT, reads, and confirmed writes| DataApi
    DataApi <--> Postgres
    Core -->|Delete account request| Delete
    Delete -->|Verify and remove login| Auth
    Delete -->|Delete caller data| Postgres
    Web -.->|Optional server voice| Voice
    Voice -.->|Verify session| Auth
    Voice -.->|Check caller quota| Postgres
    Voice -.->|Transcription and parsing only| Provider
```

## Stack and responsibilities

| Layer | Technologies | Responsibility |
|---|---|---|
| Web client | React 19, TypeScript, React Router, Vite, Tailwind CSS 4, shadcn/ui, Radix UI, Lucide | Screens, forms, navigation, and accessible UI controls |
| Web PWA | vite-plugin-pwa and Workbox | Installable app manifest, icons, and service worker caching for the app shell |
| Android client | Expo SDK 58, React Native 0.88, Expo Router, Metro, Hind fonts, and Lucide | Native screens, navigation, and Android packaging |
| Shared logic and data fetching | TypeScript, Zod, i18next, TanStack Query, and Supabase JS | Rule-based parsing, draft validation, seven interface languages, integer-paise money rules, and signed-in data fetching |
| Voice | Web Speech API and browser speech synthesis on web. Expo Speech Recognition and Expo Speech on Android. | Platform speech recognition supplies a transcript. The local parser prepares a draft and speech synthesis reads out app-generated replies. |
| Android device features | Expo Network, AsyncStorage, Expo Crypto, SecureStore, Local Authentication, Notifications, Screen Capture, and a Kotlin Expo module with Google ML Kit | Offline diary cache and outbox, protected local storage, device lock, reminders, screenshot protection, and on-device photo text recognition |
| Backend | Supabase Auth, PostgreSQL, row-level security, and Deno Edge Functions | Anonymous accounts, ownership checks, financial saves, balances, undo, and account deletion |
| Optional cloud voice | OpenAI API or Microsoft Foundry behind Supabase Edge Functions | Audio transcription and structured intent extraction for the web server voice mode |
| Build, deploy, and test | Node.js 24, npm, Vercel config, Expo EAS config, ESLint, TypeScript, Deno check, Vitest, PGlite, and Playwright | Local development, web and Android release targets, and unit, schema, and browser checks |

## How a voice entry becomes a saved record

```mermaid
sequenceDiagram
    actor Worker
    participant App as Web or Android app
    participant Speech as Platform speech service
    participant Core as Shared TypeScript core
    participant DB as Supabase Data API and Postgres

    Worker->>App: Tap Record and speak
    App->>Speech: Listen in the chosen speech language
    Speech-->>App: Return a transcript
    App->>Core: Parse intent and validate draft
    alt Details are missing or unclear
        Core-->>App: Return clarification or missing fields
        App-->>Worker: Ask for details or offer manual entry
    else Draft is ready
        Core-->>App: Return employer, India date, and amounts
        App-->>Worker: Show the draft for review
        Worker->>App: Confirm the entry
        App->>DB: Call save_entry with a stable UUID
        DB-->>App: Return the saved command ID
        App->>DB: Reload entries and balance views
        DB-->>App: Return the updated diary
        App-->>Worker: Show or speak the result
    end
```

The parser extracts information. The app matches the employer, applies Asia/Kolkata dates, and builds the draft. A manual entry reaches the same review step. The worker can edit or cancel before saving.

For a saved diary, the client calls `save_entry` with the same UUID if a confirmation is retried. PostgreSQL applies the write in a transaction and computes the balance from stored amounts. The client reads balance and unpaid-day views. Undo calls `void_command` and keeps the cancelled record in history.

The web PWA caches its app shell. Android also keeps an encrypted copy of the last diary and queues supported confirmed changes while offline. When connectivity returns, Android uploads the queued changes using their original IDs. Demo entries stay in the current app session.

## Authentication and voice boundaries

- The clients use a Supabase publishable key and the worker's session. PostgreSQL row-level security scopes records to the account that owns them.
- Default voice uses the speech service provided by the browser or phone. That service may need a network connection. The app keeps the transcript only for the active voice flow and does not save or log audio or transcripts.
- The optional web server voice path is enabled by `VITE_VOICE_ENGINE=server`. `transcribe` and `parse-command` verify the caller, consume the caller's AI quota, and use provider credentials held in Supabase secrets. They return text and structured fields for review. The confirmation screen controls financial writes.
- `delete-account` verifies the caller, deletes the caller's diary data under their session, and removes their login with a server-side credential.

## Where the code lives

| Path | Contents |
|---|---|
| [src](../src/) | Web PWA screens, routes, and browser speech adapters |
| [apps/mobile](../apps/mobile/) | Android routes, native speech, local storage, and device features |
| [packages/core](../packages/core/) | Shared parsing, validation, money, dates, translations, and Supabase client calls |
| [Supabase migrations](../supabase/migrations/) | Schema, RLS, save and undo functions, balances, and discrepancy queries |
| [Supabase Edge Functions](../supabase/functions/) | Optional server voice and account deletion |
| [Test cases](TEST_CASES.md) | Automated and phone verification |
