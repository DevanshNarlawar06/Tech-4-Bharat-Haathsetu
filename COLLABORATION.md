# Working together on Haath-Katha

Two people (Sarthak and Devansh) and their AI coding agents work in this repo at the same time. This file is how we avoid stepping on each other. **Read it before you start, and update it before you push.**

Haath-Katha is the new name for HaatSetu: a marketing engine for rural artisans. The plan for the backend is in [`docs/backend-strategy.md`](docs/backend-strategy.md). The design is at https://claude.ai/artifact/SUpUam5wvQvBuq6LTAc3Vn and the market research is in [`docs/market-research.html`](docs/market-research.html).

## Rules

1. **Claim before you build.** Add a row to the board below (who, what, branch) and push that change first, even before the code. If a row is already claimed by the other person, talk first.
2. **One branch per piece of work**, cut from `main` (or from `feat/haath-katha-backend` while that is still open, if you need its API). Name it `<area>/<short-name>`, e.g. `api/kits`, `web/maker-page`. Never push straight to `main`; open a PR and let the other person look.
3. **Stay in your lane of files.** The ownership table says who is driving each folder right now. Editing someone else's folder is fine for small fixes; say so in the PR.
4. **API contract changes are announced.** If you add, rename or change an endpoint or a response shape, add a line to the "API changes" log below in the same commit. The app (`mobile_app/`) and the web (`web/`) both read the API, so a silent change breaks the other person.
5. **Migrations are hand-written and never drop anything.** The Supabase database has tables the models don't know about. See `api/README.md` → Migrations. Before pushing, read the `upgrade()` of your new file: it must contain no `op.drop_*` call (only `downgrade()` may drop, and only what its own `upgrade()` created). Only one person creates migrations at a time: claim "migration" on the board.
6. **Leave a handoff note** at the bottom when you stop for the day: what is done, what is half-done, what is next.
7. **No secrets in git.** `.env` stays local. New settings go in `api/app/core/config.py` and `api/.env.example` with empty values.

For AI agents: follow the same rules. Read this file and `docs/backend-strategy.md` first, keep the board and logs current, and write your handoff note in plain language for a human to read.

## Who drives which folder (right now)

| Folder | Driver | Notes |
| --- | --- | --- |
| `api/` | Sarthak | Haath-Katha backend, Phase 0 and Phase 1 (`feat/haath-katha-backend`) |
| `web/` | Sarthak | Maker page, passport page, artisan web studio, console |
| `marketplace/` | Sarthak | HaatSetu Bazaar, the buyers' shop. Reads `GET /catalog/products`, can send orders to `POST /public/enquiries` (switched off until launch) |
| `mobile_app/` | Devansh | Android app; can't be built without the Android SDK on Sarthak's machine |
| `docs/`, design | Both | Small edits fine; mention them in the handoff |

Change this table when you take over a folder.

## Board

Status: `claimed` → `in progress` → `in review` (PR open) → `done`.

| Work | Who | Branch | Status |
| --- | --- | --- | --- |
| Phase 0: jobs, events + tracked links, audit log, helper role | Sarthak (with Claude) | `feat/haath-katha-backend` | done, needs review |
| Phase 1: voice profile, marketing kits (photo-first), posts + approval | Sarthak (with Claude) | `feat/haath-katha-backend` | done, needs review |
| Reel engine (separate, optional): guided clips, render, passport QR end card | Sarthak (with Claude) | `feat/haath-katha-backend` | done, needs review |
| Public API: maker page, passport scan, enquiries, follows | Sarthak (with Claude) | `feat/haath-katha-backend` | done, needs review |
| Web: public maker page `/m/[slug]`, passport page `/p/[id]` | Sarthak (with Claude) | `feat/haath-katha-backend` | done, needs review |
| Web: artisan studio `/studio` (sign in, home, speak, photos, review, price, approve, share, reel, enquiries, profile) | Sarthak (with Claude) | `feat/haath-katha-backend` | done, needs review |
| Rename HaatSetu → Haath-Katha in the web (landing, console, `brand.ts`) | Sarthak (with Claude) | `feat/haath-katha-backend` | done, needs review |
| Web rebrand back to **HaatSetu**: new logo, Mitti design system, minimal studio, passport-first landing (see `BRAND.md`) | Sarthak (with Claude) | `web/haatsetu-rebrand` | pushed, needs review |
| Web deploy on Vercel (`haathsetu.vercel.app`): app at `/`, landing at `/landing`, hidden `/status` page | Sarthak (with Claude) | `web/haatsetu-rebrand` | live, needs review |
| Web restyle after the launch film: Geist + Instrument Serif type, film wordmark, new landing with the demo film | Sarthak (with Claude) | `web/haatsetu-rebrand` | live, needs review |
| One-click local backend (`Start-Backend.cmd`) | Sarthak (with Claude) | `web/haatsetu-rebrand` | done |
| Database moved to Supabase (`haatsetu`, Mumbai); local backend uses it via `api/.env` | Sarthak (with Claude) | `feat/languages-onboarding-supabase` | done, needs review |
| 22 languages: language switch, Bhashini/Gemini translation API, landing in all 22 | Sarthak (with Claude) | `feat/languages-onboarding-supabase` | done, needs review |
| Onboarding: language → story → sign-in → about you → wage | Sarthak (with Claude) | `feat/languages-onboarding-supabase` | done, needs review |
| Pricing without training: craft margins + comparables, floor first | Sarthak (with Claude) | `feat/languages-onboarding-supabase` | done, needs review |
| API on Render: https://haatsetu-api-oop4.onrender.com (deploys `main` since 2026-12-15) | Sarthak (with Claude) | `main` | live |
| End-to-end fixes: speech language, studio photo, lasting media, retry | Sarthak (with Claude) | `feat/languages-onboarding-supabase` | done, needs review |
| Marketplace web app (`marketplace/`, https://haatsetu-bazaar.vercel.app): shop, makers, bag, checkout, orders, swipe Explore | Sarthak (with Claude) | `feat/languages-onboarding-supabase` | live, needs review |
| Studio photo: second look for hard backgrounds, retry button with a reason | Sarthak (with Claude) | `fix/studio-retry` | in review |
| Android app: kits/posts endpoints + Mitti tokens, new logo, landing-film animations | Devansh | `app/kits-flow` | done, merged (PR #1) |
| Voice: answers in her own script (Marathi name shows as मराठी, stored in English too), Whisper language prompt for Telugu and others; **migration** `c4d0_name_local` | Devansh | `fix/voice-native-script` | done, merged (PR #11) |
| Android app 3.0: opens the live web app (same screens as `haathsetu.vercel.app`), offline page, phone read-aloud for Listen | Devansh | `fix/voice-native-script` | done, merged (PR #11) |
| Android app 3.1: reel videos and voice files from the phone, downloads to Downloads, Share button; greeting and profile in her own script | Devansh | `app/apk-3.0-check` | done, merged |
| English mode shows English only (studio, maker page, passport, errors); reel captions stay in frame | Sarthak (with Claude) | `fix/english-mode` | done |
| Onboarding: optional photo painted into a profile avatar | Sarthak (with Claude) | `feat/profile-avatar` | done, merged |
| Listen works in every language (server speech when the phone has no voice), Render keep-awake, Android 3.2 | Devansh | `fix/listen-all-languages` | done, merged |
| Sarvam hears every voice note (22 languages) and reads 11 aloud; Groq and Gemini back it up | Devansh | `fix/listen-all-languages` | done, merged |
| Questions read themselves and the mic opens on its own (onboarding, new piece) | Devansh | `feat/auto-listen` | in review |
| AI price suggestion: Lyzr agents research the market, our code sets the price; **migration** `d5e0_market_research` | Devansh | `feat/pricing-agents` | done, merged (PR #21) |
| Second Sarvam key that takes over when the first runs out | Sarthak (with Claude) | `api/sarvam-fallback-key` | done, merged |
| "Decoding failed" after a spoken answer: record in one piece, plain message | Sarthak (with Claude) | `web/recording-decode` | done, merged |
| `/` is the landing page, `/onboarding` signs up, `/studio` is the app; buyers no longer see a price breakdown | Sarthak (with Claude) | `web/landing-front-door` | done, merged |
| "Set your price" step when adding a piece, with the AI suggestion in it | Devansh | `feat/price-step` | done, merged |
| Sign-up: phone step no longer skipped by an expired or someone else's unfinished sign-up | Devansh | `fix/signup-phone` | done, merged |
| Reel filming: guided camera inside the app, spoken in every language, clips shrunk while filming | Sarthak (with Claude) | `feat/guided-reel` | in review |
| Setu, the weaver-bird mascot: 3D model, 14 faces, 11 motions, React component (`mascot/`) | Sarthak (with Claude) | `design/setu-mascot` | in review |
| Setu in the web app, stage 1 (Guide): tap Setu on any studio screen, say the problem, get an answer or be taken to the right button | Devansh | `feat/setu-guide` | in review |
| Supervisor agent (plan-to-win item 1) | _open_ | | |
| Field pilot (plan-to-win item 4) | _open_ | | |

## API changes

Newest first. One line each: date, who, what changed, and whether old clients break.

- 2026-12-24 · Devansh · New: `POST /assist` (form: `audio`, `screen`, `language`, `before`, `artisan_id` for helpers) returns `{transcript, topic, kit_id, follow_up}`: which help topic her spoken problem fits, and which of her pieces she means. Changes and stores nothing. 15 calls a minute. Additive, no migration.
- 2026-12-23 · Sarthak · `POST /reels` with a story that already has an unfilmed draft (`planned`) for that kit returns that same draft, planned again, instead of a new row. Old clients keep working.
- 2026-12-20 · Sarthak · Reels: new `POST /reels/{id}/retry` (remake a failed reel from stored clips, lighter) and `POST /reels/{id}/originals` (signed upload URLs for the clips as filmed); `ReelOut` gains `can_retry`.
- 2026-12-19 · Sarthak · **Removed from buyer-facing responses:** `/catalog/products` items lose `price_floor`, `price_p10`, `price_p50`, `price_p90`, `material_cost` and `wage_share`; public maker products lose `wage_share`; the public passport loses `money`. The studio's own `/kits` responses are unchanged. A client that read those fields must stop.
- 2026-12-19 · Sarthak · No shape change. New optional setting `SARVAM_API_KEY_FALLBACK`: used when Sarvam refuses the first key (401, 402, 403 or 429). `GET /health` `voice` now says how many Sarvam keys are set.
- 2026-12-19 · Devansh · New: `GET /kits/{id}/price-advice` returns `{available, job, advice, findings, compared_with, checked_at, fresh}`; `POST` to the same path starts a market check (job kind `price_research`, steps `scouts`, `links`, `weigh`) or returns the one from this week, and gives 503 when Lyzr is not set up or the daily limit is reached. Neither changes her price. The same check starts by itself when a new kit is ready, or when `PATCH /kits/{id}` changes hours or material cost. Changed (additive): `PATCH /kits/{id}` takes an optional `price_reason` (`ai`, `better_work`, `sell_fast`, `usual`, `buyer_asked`), kept in the audit log with the AI's price. New settings `LYZR_API_KEY` and `LYZR_DAILY_RUNS`. Migration `d5e0_market_research` adds one table. Old clients are unaffected.
- 2026-12-19 · Sarthak · No API change. The Render keep-awake now runs only from 7 am to midnight IST, and a scheduled GitHub job (`wake-api.yml`) wakes the API in the morning.
- 2026-12-19 · Sarthak · New: `POST /profile/photo` (form: `photo`), artisan only, saves the photo and returns `ProfileOut` with a generated avatar; needs `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` (free Workers AI). Changed (additive): `ProfileOut`, `HomeOut` and `PublicMaker` gain `avatar_url`. No migration (uses the existing `artisan_profiles.profile_image_path`). Old clients are unaffected.
- 2026-12-19 · Devansh · No request or response shape changed. With `SARVAM_API_KEY` set, Sarvam hears every voice note first, then Groq, then Gemini, and `POST /i18n/speak` uses Sarvam for en, hi, mr, te, ta, bn, gu, kn, ml, pa and or. `GET /health` `voice` now lists who hears, in order.
- 2026-12-19 · Devansh · New, signed in only: `POST /i18n/speak` `{language, text}` (text up to 1,000 characters, 20 calls a minute) returns a WAV, or 503 when no speech model answers. Clips are kept in `media_files` under `tts/`. New optional settings `GEMINI_TTS_MODELS` and `KEEP_AWAKE` (on by default; only acts on Render). Additive.
- 2026-12-16 · Devansh · Changed (additive): `GET /home` gains `name_local` (her name in her own script). `PATCH /profile`: a `name` in a non-Latin script now always becomes `name_local` (an old `name_local` sent alongside is ignored), and a new English `name` with no `name_local` clears the old one. Old clients are unaffected.
- 2026-12-16 · Sarthak · No shape changes. A buyer message's `lang` is now the language it was written in (it was the language of their page), and reply drafts use it. `reel_lines` and the reel title follow the language she spoke, so an English kit gets English captions.
- 2026-12-16 · Devansh · Changed: `POST /voice/answer` gains `value_en` and `language`. For `name`, `village`, `district` and `craft`, when `language` has its own script (hi, mr, te, ta, bn, gu, kn, ml, pa, ...), `value` is now in that script (देवांश) and `value_en` is the English form (Devansh); before, `value` was in Latin letters. For every other field and for English, `value_en` equals `value`. Transcripts in Latin letters for such a language are rewritten into its script. `PATCH /profile` takes optional `name_local` and `spoken_language`; a `name` sent in a non-Latin script is kept as `name_local` and `name` becomes its English form. `ProfileOut` gains `name_local` and `spoken_language`. Migration `c4d0_name_local` adds two nullable columns to `users`. Old clients that save `value` as the name still end up with an English `name`.
- 2026-12-15 · Sarthak · New: `POST /kits/{id}/studio` (form, all optional: `photo`, `keep_background`, `artisan_id`) redoes only the studio photo of a ready kit, live or not, and returns `{kit, job, reused}`; poll the job (kind `kit_studio`, one step `studio`), then read the kit again. Changed (additive): `KitOut` gains `studio: {method, clean, reason} | null`, where `reason` is `unsure`, `unsure_again`, `flat`, `kept` or `unknown`; the `studio` job step may carry the same `reason`. Old clients ignore them.
- 2026-12-15 · Sarthak · Changed (additive): the public passport response gains `district`, and its `state_code` is null instead of the placeholder `XX`.
- 2026-12-15 · Sarthak · Changed (additive): `GET /catalog/products` and `/catalog/products/{id}` items gain `hours_of_work`, `material_cost`, `wage_share`, `has_passport`, and `artisan` gains `slug`, `village`, `district`, `state_code`, `craft`, `years_experience`, `story_en`, `is_verified`. Never a phone number. Old clients ignore them.
- 2026-12-15 · Sarthak · New: `POST /voice/answer` (form: `audio`, `field`, optional `language`, `follow_up_asked`) returns `{field, transcript, value, follow_up}`: one spoken answer to one question, with one follow-up question when the answer was vague. Changed (additive): `POST /kits` takes `answers` (JSON of what/how/how_long/special) and `audio` is now optional when `answers` is sent. Old clients that send `audio` keep working.
- 2026-12-15 · Sarthak · Changed (additive): `GET /health` gains `voice` (who hears voice notes). New optional settings `GROQ_API_KEY` and `GROQ_API_KEY_FALLBACK`: when set, Groq Whisper transcribes every voice note (profile, kit, change requests, old listing call) and Gemini gets text instead of audio. No key, a Groq failure, or a language Whisper doesn't know (or, mai, sat, ks, kok, doi, mni, brx) falls back to Gemini audio as before. No request or response shape changed.
- 2026-12-14 · Sarthak · New, public: `GET /i18n/languages` (23 languages and the active provider) and `POST /i18n/translate` `{target, source="en", texts[]}` → `{target, texts[]}` (at most 80 lines and 12,000 characters, 30 calls a minute per address). Uses Bhashini when `BHASHINI_*` keys are set, then Gemini, else it returns the text unchanged. Additive.
- 2026-12-14 · Sarthak · Onboarding: `Token` (from `/auth/otp/verify` and `/auth/firebase`), `GET /auth/me` and `ProfileOut` gain `onboarded: bool`. New `POST /onboarding/done` marks it. Users who already set their name count as onboarded. Migration `b2d0_onboarding` adds one nullable column, `users.onboarded_at`. Additive; old clients ignore the field.
- 2026-12-14 · Sarthak · Pricing: with no trained model, the band now comes from `services/pricing/rules.py` (craft margin table plus comparables when there are 3 or more) instead of a flat 1.25/1.55/2.0 markup. `PriceResponse.method` is now `rules`, `trained`, `market` or `reasoned`; it used to be `cost`. `/health` `price_model` reads `rules (no training needed)`. Same shapes otherwise.

- 2026-12-14 · Sarthak · Fix: `POST /posts/{id}/approve` no longer returns 500 for share channels (`whatsapp_status`, `whatsapp_chat`, `instagram`, `facebook`). No shape change; clients that got a 500 now get the post with its `share_payload`.
- 2026-12-14 · Sarthak · `GET /health` gains two optional fields, `ai_mode` (`live`, `demo (...)` or `no key`) and `ffmpeg` (`found` or `missing`). Additive; old clients are unaffected. Only `dev_local.py` (not production) now answers Chrome's private-network preflight, so the deployed site can reach a backend on `localhost`.
- 2026-12-12 · Sarthak · **Breaking for anything calling `/ministry/*` without a token:** every `/ministry` route now needs an officer's bearer token (401 without one, 403 for other roles). The web console sends it. The Android app does not call these routes.
- 2026-12-12 · Sarthak · `POST /auth/firebase` now refuses `role: "officer"` or `"helper"` (422): self sign-up is artisan or buyer only. `POST /auth/otp/verify` takes an optional `require_role`; when set, the sign-in is refused with 403 and no account is created unless the number already has that role. Old clients are unaffected.
- 2026-12-12 · Sarthak · Passport QR colours (PNG and SVG) changed to ink `#2A1611` on white to match the new brand. Only the colours changed; the URL, size and response format are the same. Nothing breaks.

- 2026-12-09 · Sarthak · New setting `DEMO_AI` (only honoured when `ENVIRONMENT=local`): AI steps return content labelled "[Sample]" so the web can be tried without a Gemini key. New `api/scripts/dev_local.py` runs the API on SQLite with generated passport keys. No API shape changes.

- 2026-12-09 · Sarthak · New: `/jobs`, `/r/{code}`, `/profile`, `/profile/voice`, `/home`, `/kits`, `/reels`, `/posts`, `/enquiries`, `/orders`, `/helpers`, `/public/*`, `/passports/{id}/qr.svg`. New role `helper`. Nothing removed; the old app keeps working.
- 2026-12-09 · Sarthak · Changed (additive): `POST /passports/{id}/issue` response gains `url` (the link the QR should encode). New passports are payload v2 with `title`, `mat`, `maker`, `vill`, `dist`, `gi`; verification is unchanged for v1 and v2.
- 2026-12-09 · Sarthak · Migration `a1c0_haath_katha` (adds tables and nullable profile columns only). Not yet run against Supabase.

## Handoff notes

Newest first.

### 2026-12-24 · Devansh · Setu helps on every studio screen, on `feat/setu-guide`

- **Done (stage 1, the Guide):** tap Setu, say the problem in any language or pick a likely one. Setu answers aloud, then takes her to the screen, opens the right sheet or makes the button pulse, and asks "Did this help?". Setu never changes anything itself.
- **Where things are:** the words and places are in `web/src/lib/katha/help-topics.ts`; the ids must match `TOPICS` in `api/app/services/ai/assist.py` (a test checks). The model only picks a topic and a piece, it never writes the help.
- **For other screens:** `data-help="name"` marks something Setu can point at. `/studio/kit/[id]?open=price|share|words` opens that sheet. A screen that records or reads by itself must stop when Setu opens: `useAsk` does it already, otherwise use `onHold` (`page-voice.ts`).
- **Languages:** Setu's lines ship in all 21 other languages. After changing one, run `python scripts/reel_translations.py` from `api/`. Native speakers have not read them.
- **To set:** `NEXT_PUBLIC_SUPPORT_WHATSAPP` on Vercel (digits with country code). Until then Setu does not offer "Talk to a person".
- **Deploy the API first:** without `/assist` on Render, speaking to Setu fails and only the picture choices work.
- **Not tested:** a real phone, the Android app and an iPhone. Check that the transparent videos do not show a black box.
- **Next:** stage 2, Setu does things after her yes (redo a photo, set a price, draft a reply).

### 2026-12-24 · Sarthak (Claude) · Setu mascot kit, on `design/setu-mascot`
- **Done:** Setu, an orange weaver bird, is in `mascot/setu-mascot-kit/`: 11 motion loops, 14 still faces, avatars, a rigged 3D file and `code/Setu.tsx`. Open `preview.html` in Chrome to see everything move.
- **Not done:** nothing in `web/` or `mobile_app/` uses Setu yet. The README lists the folders to copy and which motion fits which moment.
- **Check first:** the transparent WebM loops were tested in desktop Chrome only. Try them on a real Android phone and inside the Android app. If Setu shows on a black box there, use the WebP loops.
- To change a face or motion, edit `mascot/source/src/poses.js` and run the commands in the README. Blender is not needed.

### 2026-12-22 · Sarthak (Claude) · Guided reel camera, on `feat/guided-reel`
- **Start filming** opens the guided camera (`components/katha/film-guide.tsx`): it reads the shot aloud, shows a line to match, counts 3-2-1, stops by itself, then keep or film again. `lib/katha/camera.ts` records at 720p.
- No camera, or she said no: the same steps go on with the phone's own camera. A microphone that gives nothing: it films without sound.
- Clips stay on the phone (`lib/katha/clip-store.ts`, IndexedDB, 7 days) until the reel is sent, so a call or a reload does not lose them.
- Devansh: the Android app should already allow this camera (`onPermissionRequest` grants it), but it has only been tested with a fake camera in Chrome. Please try it on a phone.
- Every line on the reel screen is in all 23 languages, shipped in `web/src/i18n/shipped/`, so it does not depend on the translation allowance. After changing a line there, in `film-guide.tsx`, `reel-guide.ts` or in `templates.py`, run `python scripts/reel_translations.py` from `api/`.
- Each shot has a small picture, how to hold the phone, and a Listen button.
- A clip is shrunk as soon as it is added, only the seconds the reel uses, with a percentage. A clip that is still over 40 MB is named before anything is sent.
- `gemini_call.generate`: when a model refuses `thinking_budget=0`, it is asked again without it. The fallback model answered every translation with a 400 before this.
- `i18n/client.ts`: a line that could not be translated waits 5 minutes before the phone asks again. It used to ask on every redraw.
- No migration. Not tested on a phone yet. The translations have not been read by native speakers.

### 2026-12-20 · Sarthak (Claude) · Render ran out of memory, on `api/render-memory`
- Cause: the free studio cutout model stayed loaded after the first photo (about 210 to 360 MB), so the next render crossed 512 MB. It now runs in its own process, clips wait on disk, and one heavy job runs at a time (`app/core/heavy.py`).
- The web shrinks videos to 720p/30 on the phone before upload; originals go straight to Supabase (50 MB per file limit). The clips the server receives are stored again (this reverses the 2026-12-16 "raw clips are no longer stored").
- A failed render is retried once at 540x960 by itself, and a failed reel has a "Try again" button.

### 2026-12-19 (night) · Devansh · Price step, on `feat/price-step`

- **Done:** adding a piece now ends with "Set your price": the slider, the AI's market check and its suggestion. She can take the AI's price, set her own, or keep the price from her costs, without waiting for the AI. Pieces added without hours or costs skip the step.
- **Faster:** the market check starts once we know what the piece is, in its own thread beside the studio photo, instead of after the whole kit.
- **Moved:** the price editor is now `web/src/components/katha/price.tsx`, shared by the new step and the piece's page. No API change.
- **Checked:** the whole flow at phone size in English, with a fake slow Lyzr. The thread has not been tried with real Lyzr.
### 2026-12-20 · Sarthak (Claude) · Reel card moved up, on `web/reel-near-share`
- Web only: on the piece page the reel is now its own card right under Share, not a row at the bottom. No API change.

### 2026-12-20 · Sarthak (Claude) · Merged `fix/signup-phone` and `feat/price-step`
- On the price step, saving new hours or cost now stays on the step and shows the new price (it used to leave). The material cost box there takes Indian-language digits.
- Not clicked through in a browser after the merge.

### 2026-12-20 · Devansh · Phone step at sign-up, on `fix/signup-phone`

- **Cause:** a phone with an unfinished sign-up opens on "What is your name?", past the phone step. If that sign-in had expired, the session was cleared but the screen stayed, so no answer could be saved. Both were so before the `/onboarding` move.
- **Done (web only):** `useStage` now also listens for signing in and out (`subscribeSession` in `api.ts`), so an expired sign-in goes to the phone step. The first question shows her number and "Use a different number".
- **Also:** number boxes take digits typed on an Indian-language keyboard (`web/src/lib/katha/digits.ts`). Still to do: the material cost box on the piece page, which `feat/price-step` moves.

### 2026-12-19 (late) · Devansh · AI price suggestion, on `feat/pricing-agents`

- **Done:** the AI checks the market by itself when she adds a piece (or gives its hours and costs later); her listing never waits for it, and the product page shows the result. A Lyzr manager agent asks three scouts (retail, bulk, demand) and a sceptic. The API then opens every link, drops dead pages and odd prices, and works out one price with plain arithmetic (`api/app/services/market_agents/advice.py`). She sees the price, the reasons, the listings used and the ones left out, and taps Use or sets her own.
- **Rules:** agents never set a price, the wage floor still wins, and nothing changes until she taps. Agents are told the type, technique, material and category of the piece, never who made it.
- **Credits:** one check serves every piece of the same kind for 7 days; 25 checks a day for everyone and 6 per person.
- **To do by hand:** add `LYZR_API_KEY` and `LYZR_DAILY_RUNS` (5 suits the free plan's 20 credits) to Render. Until then the live app hides the card. The agents live in Devansh's Lyzr account; after editing `definitions.py`, run `python scripts/lyzr_setup.py` with that key.
- **Checked:** tests, and the web at phone size with sample data in English and Hindi. Real Lyzr agents, twice, for a cotton Madhubani dupatta: the second run found 12 pieces from 5 shops in under two minutes. Then once through the web: a new cotton handloom stole got its suggestion about 90 seconds after it was ready. **Not tried:** other crafts.
- **Estimate, not fact:** the chance of selling is read off the spread of listed prices, because we have no sales data yet. Do not call the result "maximum profit".

### 2026-12-19 (night) · Devansh · Questions ask themselves, on `feat/auto-listen`

- **Done (web only, no API change):** on every voice question (onboarding, new piece, the follow-up, the one long note) the question is read aloud on arrival, then the mic opens. The logic is in `web/src/lib/katha/use-ask.ts`; use that hook for any new voice question.
- **By hand:** Listen reads it again, tapping the mic during the reading skips to answering, tapping it again sends the answer, "Not now" closes it and sends nothing. Typing also closes it.
- **Limits:** the mic closes after 15 s with nobody speaking, and an answer ends at 2 minutes. An answered question is only read, so her answer is not recorded over. Nothing starts on a fresh page load before the first tap, where the browser blocks sound.
- **Not changed:** "Fill by voice" on the profile page asks no question, so it still waits for a tap.
- **Checked:** in a browser with a pretend microphone playing Telugu speech. Not tried yet on a real phone or in a noisy place.

### 2026-12-19 (later) · Devansh · Sarvam, on `fix/listen-all-languages`

- **Done:** `api/app/services/ai/ears.py` is the one place that decides who hears a voice note. `sarvam.py` uses Saaras v4 (all 22 languages and English) and Bulbul v4 Flash (10 languages and English; Gemini reads the other 12). Sarvam takes 30 s a call, so longer WAVs are cut at a pause and joined.
- **To do by hand:** add `SARVAM_API_KEY` to Render. Without it the live API keeps using Groq and Gemini.
- **Cost:** ₹0.49 a minute heard, ₹2 per 1,000 characters read, before GST. The free ₹100 is roughly 110 listings. When credits run out the log says `sarvam_out_of_credits` and Groq and Gemini take over.
- **Checked live:** speech made by Sarvam in all 11 languages and heard back. Not tried yet: real makers' recordings, or the 12 other languages.

### 2026-12-19 · Devansh · `fix/listen-all-languages`

- **Problem:** Listen used only the device's voices. With no voice for the language (Marathi and Telugu on most laptops, and sometimes Hindi) it stayed silent and said nothing.
- **Done:** `web/src/lib/katha/speech.ts` uses the device's voice when it has one, else `POST /i18n/speak` (Gemini speech, each clip made once and kept), else shows a message. The header speaker button now reads the reader's own language instead of English.
- **Render:** the API visits its own `/health` every 10 minutes (`api/app/core/keep_awake.py`), and the web knocks on it when the app opens. Running all month uses about 744 of Render's 750 free hours, which are shared by every free service in the workspace.
- **Android 3.2:** tells the page which voices the phone has, so it uses those and saves the Gemini allowance. Includes the 3.1 work from `app/apk-3.0-check`.
- **Watch out:** Gemini's free speech allowance is small (one model ran out after about ten clips in testing). Billing on the key, or Bhashini's speech once approved, removes that limit. Santali failed in the one test made. Not tried on a real phone.

### 2026-12-16 (night) · Devansh · `app/apk-3.0-check`

- **Android 3.1** (`mobile_app/src/.../MainActivity.java`): the web app's file inputs now work in the APK. `accept="video/*"` (reel shots) opens the video camera or gallery, `audio/*` opens a sound recorder or files, photos as before; `capture` opens the camera straight away. Download links (`?download=1`, `.mp4`, `/qr.svg`, photos under `/media/`) save to Downloads/HaatSetu. `navigator.share` opens Android's share sheet. versionCode 9.
- **Walked the whole app at phone size** against `dev_local.py`: onboarding in Hindi, home, new piece (typed answers, a photo, 40 h, ₹2,500), kit page, share (page live, WhatsApp step), passport, reel page, questions, profile, public maker page. All worked; no console errors besides a 401 on `/auth/me` before sign-in.
- **Small web fixes (Sarthak's folder):** the studio greeting and the profile name box show `name_local` when the screen is not English; the WhatsApp "Photo" button uses `downloadUrl()` so it saves instead of opening.
- **Not tested:** on a real phone (no emulator here), and a rendered reel (reels are off on `dev_local.py`).

### 2026-12-16 · Sarthak (Claude) · Reel upload no longer restarts the server
- Saving raw 4K clips to the database inside the async upload route froze the server; Render's health check restarted it mid-upload.
- Raw clips are no longer stored (`reels.clip_urls` stays empty; nothing read it), and the route runs on a worker thread. Old stored clips (~145 MB) are still in `media_files`.

### 2026-12-16 · Sarthak (Claude) · Reels: music, badge, title text, readable fonts
- Every reel gets one of three CC0 tracks (`api/app/services/reels/music/`), 0 dB alone and -20 dB under a voice note; a "Made with HaatSetu" badge; a title on the first shot; captions only when there is a voice note.
- API behaviour change (no shape change): `audio_mode` "voice" now means "drop the video's own sound"; "mix"/"ambient" keep it. Android: same values work.
- Captions pick a Noto font by script (the Devanagari font drew English as boxes). Web reel screen simplified; finished reels show; Hindi story shows `story_hi`.

### 2026-12-16 · Sarthak (Claude) · Reel render no longer joins shots in memory
- The last fix was still OOM-killed on Render (app 120 MB + ffmpeg join over the 512 MB limit).
- Now each shot and the end card are encoded alone and copied end to end; only the sound is mixed. Peak per ffmpeg run is about 170 MB on Windows.
- Cross-fades became a short dip between shots. Not yet proven on Render.

### 2026-12-16 · Sarthak (Claude) · Reel rendering fits the 512 MB server
- ffmpeg opened every full-size clip at once and peaked at 615-775 MB; Render's free instance has 512 MB. Each shot is now shrunk on its own and then joined (peak about 225 MB, 4K input included), with few threads and one render at a time.
- A reel left "rendering" by a restart now turns "failed" after 10 minutes, so she can try again.
- No API shape changes. Measured on Windows; not yet rendered on Render itself.

### 2026-12-16 (later) · Sarthak (Claude) · English mode
- **For new screens:** write one-string labels as `<T k="हिंदी · English" />`, one-line labels as `<One hi= en= />`, two-line labels as `<Bi hi= en= />`. `Shell` now takes `listen={{ hi, en }}`. Never put bare Hindi in the JSX: English readers would see it.
- Reel captions wrap to two lines and shrink to fit (`_fit` in `services/reels/render.py`).
- Checked on a local copy in English (every studio screen, maker page, passport, 404), Hindi and Tamil; a reel with long captions was rendered. Not checked: a new kit recorded in English from start to finish.

### 2026-12-16 · Devansh · `fix/voice-native-script`

- **Problem:** a Marathi speaker saying her name saw it in English letters, and Telugu was often misheard. Sarvam is paid and Bhashini is not approved yet, so this stays on Groq Whisper (then Gemini).
- **Done:** Whisper now gets the language plus a short prompt in that script (`api/app/services/ai/script.py`), which keeps Telugu and Marathi in their own script. A Latin-letter transcript is rewritten into the script. Name, village, district and craft come back twice: her script for the screen, English for the record. The web onboarding shows her script and saves both; `users.name_local` and `users.spoken_language` are new.
- **Android app 3.0:** the APK no longer carries its own HTML screens. It opens `https://haathsetu.vercel.app` in the WebView, so it always matches the web app and each web deploy reaches phones with no new APK. Mic, camera and photo picking are allowed for that address only; Listen buttons use the phone's text-to-speech (WebView has no `speechSynthesis`, so the shell provides one); Android back goes back a page; no network shows `assets/offline.html`. Build: `python mobile_app/build_apk.py --sdk <sdk>` (`--web` to open another deploy). The old screens stay in `mobile_app/assets/` but are not shipped.
- **Not done:** not tried with real Telugu or Marathi recordings yet (no Groq key in my local `.env`; the text steps were checked live against Gemini). Migration `c4d0_name_local` must be run on Supabase before this deploys. The Android app does not use `/voice/answer` yet.

### 2026-12-15 (night) · Sarthak (Claude) · studio photo retry

- A steel watch on newspaper and dark glass kept its background. Two causes: the Gemini image model has no free quota (429), and our own cutout was unsure of the strap, so it played safe.
- `cutout.py` now takes a second look when the first is unsure: the same photo upside down, mirrored and turned. It cuts only when the fullest look holds everything the others were certain of. The watch now comes out whole. A photo that was already sure costs nothing extra; an unsure one takes about 2 seconds more on a laptop.
- The piece screen says why a background stayed and offers "Try again" and "New photo"; a clean one offers "New photo" and "Keep my background". This works after the listing is live, and the Bazaar shows the new picture.
- Pieces made before this have no stored reason, so they show a general line.
- Not done: the Android app does not have the button yet.

### 2026-12-15 (evening) · Sarthak (Claude) · end-to-end run
- Ran the whole path (sign-in, voice onboarding, voice listing, photo, share) with recorded Hindi and fixed what broke. The only response change is in the API log.
- **Speech:** an English screen no longer forces Whisper to hear English; it detects the language. `whisper-large-v3` is now first.
- **Media:** with no Supabase Storage key, files live in the new `media_files` table (migration `c3d0_media_files`) and `/media/...` serves them. Render's disk loses them on every restart.
- **Studio photo:** Gemini image models have no free quota, so `services/images/cutout.py` runs a bundled 4.5 MB model. Objects are cut out; cloth and unsure masks keep the whole frame with better light. Job steps now run story, then studio; the studio note is `cutout`, `tidied`, `generative` or `original`.
- `compose_on_canvas` cropped every tall or wide piece. Fixed; the Android app's `/images` routes get this too.
- `POST /kits` with the `client_id` of a **failed** kit now starts a new one. `GET /jobs/{id}` fails a job that has been silent for 5 minutes. `/revise` works for kits made from typed or spoken answers.
- `SUPABASE_URL` must be the `https://...supabase.co` address. Anything else is ignored.

### 2026-12-15 (evening) · Sarthak (Claude) · studio photos

- **Why a wool cap came back uncut:** Gemini's image models have no free quota, so the app uses its own cutout, and the prompt called anything held in a hand "flat". Caps, bags and shoes now count as objects, held or not. Worn pieces and cloth still keep their whole frame.
- **Studio ground is now a warm gradient** (pale yellow to soft orange) with brown shadows, not white. Colours live in `GROUND_LIGHT`, `GROUND_DEEP` and `SHADOWS` in `api/app/services/images/enhance.py`; `compose_on_canvas` no longer takes `background`. The Gemini prompt asks for the same ground. Photos made earlier keep their old background.
- **Groq backup** tries again when the model writes broken JSON, instead of failing the listing.

### 2026-12-15 (evening) · Sarthak (Claude) · marketplace checkout
- Checkout is now address, delivery, payment, with prices, a date for each parcel and cash-on-delivery rules. No API changes.
- **Pay ends at a "launching very soon" screen.** Nothing is charged, and **orders no longer reach the maker's inbox**. `marketplace/src/app/api/order` is kept for launch, but nothing calls it.
- Demo labels are gone from the shop, as Sarthak asked. The launch screen is the only place that says it is a demo.
- Delivery rates, the free-delivery limit and the 7-day return in `marketplace/src/lib/delivery.ts` are placeholders. Confirm them before a real launch.

### 2026-12-15 (later) · Sarthak (Claude) · marketplace

- **New app in `marketplace/`**: HaatSetu Bazaar, its own Vercel project (`haatsetu-bazaar`), deployed with `npx vercel deploy --prod` from that folder. See `marketplace/README.md`.
- **How a piece gets there**: the maker approves "My page and the Bazaar shop" in the studio, the product becomes `published`, and the shop reads it from `GET /catalog/products`. Nothing else to do.
- **How an order gets back**: it is an enquiry, so it shows in the studio's questions inbox. No payment is taken.
- **58 demo pieces from 15 made-up makers** live in `marketplace/src/content/catalogue.ts`, marked Demo everywhere. They are not in the database.
- **Next**: the studio never asks how many of a piece there are (`stock_quantity` stays 0), so the shop says "The maker confirms".

### 2026-12-15 · Sarthak (Claude) · `feat/languages-onboarding-supabase`

- **Voice was slow, not broken.** `/profile/voice` took 85 s on Render because it used the default thinking model. It now uses the lite models with no thinking and answers in about 11 s live (6 s locally).
- **Groq hears voice now** (`api/app/services/ai/groq.py`). Two keys: the second takes over on 429/401/403/5xx. Then Gemini. Tests: `api/tests/test_groq.py`.
- **One question at a time.** New piece and onboarding now ask one question per screen (`web/src/components/katha/voice-question.tsx`), show what was heard, and ask one follow-up when an answer was vague. The listing is then written by one Gemini call from the answers as text. "Rather say it all in one voice note?" keeps the old screen.
- **To switch it on:** put `GROQ_API_KEY` and `GROQ_API_KEY_FALLBACK` on Render (and in `api/.env` for local). `/status` shows a "Voice" row that says which provider is hearing.

### 2026-12-14 (later) · Sarthak (Claude) · `feat/languages-onboarding-supabase`
**API is hosted now:** https://haatsetu-api-oop4.onrender.com (Render, free plan, so the first call after 15 idle minutes takes about 50 s). The live site https://haathsetu.vercel.app uses it (`NEXT_PUBLIC_API_URL`), so nobody's laptop needs to be on. `/status?api=http://localhost:8000/api/v1` points one browser back at a local backend. The Android app can point at it under Settings → HaatSetu API address. It uses the same Supabase database as the local backend.

**Database: Supabase now.** The new project `haatsetu` (Mumbai) has every table, and Sarthak's local backend uses it, so what you make in the studio is stored there, not in `dev.db`. To use it, ask Sarthak for the `DATABASE_URL` line for `api/.env`; without it `dev_local.py` still falls back to SQLite. Setup details and the Render steps are in `docs/deploy.md` §1 and §3. One thing is left to do by hand: put the Supabase secret key in `SUPABASE_SERVICE_KEY`, so photos go to Storage.

**Languages.** All 22 scheduled languages plus English.
- **Landing page:** `/landing?lang=ta` and so on. A language menu replaces the EN/HI pills. Copy lives in `web/src/content/home/*.json`. `en.json` and `hi.json` are hand-written; the other 21 come from `api/scripts/translate_content.py --force` and are committed. Urdu, Kashmiri and Sindhi render right to left. A native speaker should read them before a real launch: they are machine translations.
- **App:** the first screen asks for the language. `Bi`, `Empty`, the tab bar, sign-in and home follow it. For anything other than Hindi or English, the English line is translated live by `POST /i18n/translate` and cached on the phone. Screens that still have inline `हिंदी · English` text stay as they are for now. Switching to `<Bi>` translates them.
- **Bhashini:** the adapter now batch-translates (`BhashiniProvider.translate_many`). It's off until someone registers at bhashini.gov.in/ulca and sets `BHASHINI_USER_ID` and `BHASHINI_ULCA_API_KEY`. Until then Gemini translates, using the lite models with a 30-second timeout. The docs mark Bhashini as free for proof-of-concept use only; production needs their paid plan.

**Onboarding.** For a new person: language → four story screens (speak, the fair price, the Craft Passport, your yes) → phone sign-in → about you (by voice or typing) → hourly wage. Language and story are remembered on the phone; the rest on the account (`onboarded`). See `web/src/components/katha/onboarding.tsx`.

**Pricing.** No training needed. The rule band uses a margin table for each kind of craft (`rules.py`, one readable row each, so argue with the numbers there), pulled towards real listings once a craft has three or more. The floor still wins. LightGBM is used automatically if a trained model ever appears.

**Auth.** Phone OTP is unchanged (code 123456 until there's an SMS gateway). Profiles live in the Supabase database. We decided not to switch to Supabase Auth yet.

Checked: 114 API tests pass. Web typecheck, lint and build are clean. In the browser on the Supabase database, a new number went through language (Tamil) → story → sign-in → about you → wage → studio in Tamil. The landing page works in Urdu (RTL) and the other languages.

### 2026-12-14 · Sarthak (Claude) · `web/haatsetu-rebrand`
Everything on this branch is now committed and pushed. It includes the 2026-12-12 rebrand work below, which was uncommitted until today.

**The web app is live at https://haathsetu.vercel.app**
- `/` is the artisan app: sign-in, then the studio. It's a rewrite in `web/next.config.ts`, so `/studio/...` links still work.
- `/landing` is the marketing page. Home links on the maker page, the passport page and the console go there, so buyers never land on the artisan sign-in.
- `/console` is the programme console, `/m/[slug]` the maker page and `/p/[id]` the passport page, all as before.
- It's deployed from `web/` with the Vercel CLI (`npx vercel deploy --prod --yes`). It isn't connected to git yet, so a push does not redeploy. `web/vercel.json` pins the Next.js framework.

**The backend runs on Sarthak's PC, not a server**
- Double-click `Start-Backend.cmd` in the repo root. It sets up the Python venv on first run, starts `api/scripts/dev_local.py` on `localhost:8000` and opens the status page.
- The deployed site calls `http://localhost:8000/api/v1` from the browser, so testing only works on the PC that runs the backend. Chrome may ask once to allow local network access.
- To point a browser at another backend (Render, a tunnel), open `/status?api=<url>`; `/status?api=reset` goes back. The address is read in `web/src/lib/api-base.ts` and kept in localStorage.
- Phones can't reach it until there's a tunnel or the API is on Render.

**Status check**
- `/status` is hidden: nothing links to it and it's marked noindex. It checks the frontend, backend, database, AI mode, price model, ffmpeg, catalogue, reel templates, the auth guard and the API docs, and refreshes every 15 s.
- `/api/status` is the frontend's own JSON check.

**New look, matched to the launch film and pixel8paper.vercel.app**
- **Fonts:** Geist for all Latin text (large, light, tight tracking on headings), Instrument Serif italic for accent words, Mukta for Devanagari (Geist has none) and Geist Mono for code.
  - These are set in `web/src/app/layout.tsx`. `globals.css` and `katha.css` only read the variables, so the console and studio changed too.
- **Logo:** the film's "haatsetu" wordmark, stored as SVG outlines (`web/src/components/brand-wordmark*.ts(x)`, `public/wordmark.svg`) and used in both wordmark components.
  - The source font is Samarkan, usually free for personal use only. Check its license before any commercial use.
- **Landing** (`web/src/app/(katha)/landing/`), top to bottom:
  - floating pill nav and a big headline with floating craft cards
  - the demo film (`public/media/haatsetu-film.mp4`, 4.3 MB, with a "Watch with sound" button)
  - three steps
  - an orange "reel" section with a phone mock
  - an indigo Craft Passport section
  - the promises, and a closing section with the wordmark
- English and Hindi copy for it are in `web/src/content/home.ts`.
- Craft photos are Wikimedia Commons images from the film's assets. Credits are in `web/src/content/crafts.ts` and listed in the landing footer; keep them if you reuse the photos.

**Checked**
- `npm run build` passes.
- In the browser, at desktop and phone widths: the landing in English, `/` (studio sign-in), the console sign-in and `/status` against a running backend.
- Every live route returns 200, and the film plays on the live site.

**Not checked**
- The live site reaching `localhost` from a real Chrome. The in-app browser blocks it, so it was checked from a local copy of the frontend instead.

**Devansh**
- Your `app/kits-flow` notes are read. **Fixed:** the `POST /posts/{id}/approve` 500 for share channels. `publisher_for()` now turns the stored channel string into a `Channel`, so WhatsApp Status, WhatsApp chat, Instagram and Facebook approve with a `share_payload`. `test_share_posts_approved_later_return_a_share_payload` covers it. You can retest the app's approve step against `dev_local.py`.
- To try the app against the web flow: run `Start-Backend.cmd` (or `dev_local.py`) and open https://haathsetu.vercel.app on the same PC. Sign in with any number and code 123456.

Earlier the same day:
- `api/scripts/dev_local.py` now finds the Gemini key in `api/.env` too, not just the environment. Before, a key in `.env` still left `DEMO_AI` on. No API changes.
- A Gemini 504 (deadline) now moves on to the next fallback model, like a 503 does.

### 2026-12-12 · Sarthak (Claude)
- Branch `web/haatsetu-rebrand` (cut from `feat/haath-katha-backend`). Nothing is committed yet.
- The name is **HaatSetu** again, with a new arch-and-dot mark and the "Mitti" palette (clay, kattha, haldi).
  - Brand rules: `BRAND.md`. Design system: `DESIGN.md`. Name and colours live in `web/src/lib/brand.ts`.
- Studio cut down to three tabs (Home, Questions, Me) with one main action per screen.
  - The new-piece flow is: speak, photos, hours and material, then making.
  - The piece screen has one "Share it" button. The passport card sits there too.
- New landing page at `/` built around the Craft Passport; the old one is removed. Branded 404 and error pages, and a PWA manifest.
- Removed `public/img/bag-*.webp`, because they show a commercial brand's logo, and the deck illustration.
- Checked in the browser on phone and desktop sizes:
  - Sign-in, new-piece flow, piece screen, sharing (create, then "I sent it"), question reply, and profile save.
  - Maker page, passport page, landing page in English and Hindi, 404, reel, and the console.
  - `npm run lint` and `npm run build` pass.
- The Android app still uses the old theme (see the board).
- The console (`/console`) now needs an officer sign-in (phone + OTP). Officers are never created by signing up; make one with `api/scripts/create_officer.py --phone +91XXXXXXXXXX --name "..."`. Locally, `dev_local.py` seeds `+919999900000` (code 123456).
- Brought the Android app's features into the web studio, using the kit API, with no API changes:
  - "Listen" read-aloud on every studio screen (sign-in, home, each new-piece step, piece, questions, profile).
  - On the piece screen:
    - a before/after slider comparing her photo with the studio photo
    - a "What we heard" sheet with her transcript and recording, where she can edit the name (Hindi and English) and the story
    - the fair-price working (materials + hours × wage + 12%), with −/+ hours
    - a Share button for the passport
    - a "ready" banner after a new piece is made
  - Not ported: the Android app's offline demo mode, its server-address setting, and its ONDC/B2B switches. The kit API has no ONDC or B2B channel yet.


### 2026-12-14 · Devansh · `app/kits-flow`
- Merged `main` (HaatSetu rebrand) into `app/kits-flow`. The Android app is back to **HaatSetu** (label, wordmark, `logo.svg`, launcher icon), version 2.1.
- New `mobile_app/assets/mitti.css`, loaded after `app.css`: Mitti tokens from `katha.css`, pill buttons, white cards, sunrise glow, and the kattha + gold passport. Old token names map onto Mitti, so the screens didn't need rewriting.
- New `mobile_app/assets/motion.js`, based on the launch film and using its craft tiles (`assets/crafts/`): tiles gather round the piece on the welcome screen, a ring of tiles turns while the kit is made, tiles burst out when it goes live, the passport seal stamps in, and the wordmark writes on. `prefers-reduced-motion` turns all of it off.
- Repo renamed on GitHub to `Tech-4-Bharat-Haathsetu`. Old URLs redirect. Update your remote with `git remote set-url origin https://github.com/DevanshNarlawar06/Tech-4-Bharat-Haathsetu.git`.

### 2026-12-13 · Devansh · `app/kits-flow`
- Merged `feat/haath-katha-backend` into `app/kits-flow` and matched the app to the real shapes: `POST /kits` → `{kit, job, reused}`, step `upload`, listing and price band from `kit.product`, channel `whatsapp_chat` (was `whatsapp_catalog`), price set with `PATCH /kits/{id}`, then `POST /posts {kit_id, channels, approve:false}`, and sharing uses the post's `share_payload`.
- Tested against `dev_local.py`: kit, job polling, posts, approve, confirm-shared and `/home` all work.
- **Bug for Sarthak:** `POST /posts/{id}/approve` returns 500 for every share channel (WhatsApp, Instagram, Facebook). `publisher_for()` hands `ShareIntentPublisher` a plain string, so `self.channel.value` fails at `posts.py:187`. Fix: `ShareIntentPublisher(Channel(channel))` at line 206. Not changed here, since it's your file.
- Not checked: the server refusing a below-floor approve (the test kit had no floor because the demo AI skipped pricing). The `/kits` endpoints are still not deployed on Render, so the APK uses the stand-in until they are.

### 2026-12-09 · Devansh · `app/kits-flow`
- **Done:** the Android app now runs the Haath-Katha flow: Speak → Photos (up to 3) → Making (job steps) → Kit (reel preview, story EN/HI, captions per channel, editable listing) → Price → Post. Posting asks "Post this to N places at ₹X?" and nothing goes out until she taps Yes. The maker page goes live on approval; WhatsApp Status, WhatsApp catalogue, Instagram and Facebook open that app's share sheet (new `shareTo` bridge), then the app calls `confirm-shared`. App renamed to Haath-Katha 2.0 (package name unchanged).
- **How it talks to the API** (`mobile_app/assets/kits.js`): live mode calls `POST /kits` (multipart: `audio`, repeated `photos`, `client_id`, `language`) → polls `GET /jobs/{id}` every 2 s → `GET /kits/{id}`; then `POST /posts {kit_id, channels[], scheduled_for, price}` → `POST /posts/{id}/approve` per post → `POST /posts/{id}/confirm-shared`. If an endpoint answers 404/405 (today, on Render), the app builds the same kit from `/listings/generate`, `/images/enhance` and local templates, and signs the passport through the old `/passports/{id}/issue`. Demo mode always uses that stand-in.
- **Shapes the app expects (Sarthak, please check):** kit `id`, `product_id`, `listing`, `story_en/hi/local`, `captions` (object keyed by channel or a list of `{channel, text, hashtags}`), `reel_url`, `reel_spec {shots, voice_over, end_card}`, `studio_images` (or `post_image_url`), `price {floor, p10, p50, p90, breakdown}`, `passport {qr_content, id}`. Job `status` done/succeeded/failed with `steps [{key, state}]`, keys `listen, studio, story, price, reel, passport`. Post `{id, channel, state, short_url}`. Channel keys: `page, whatsapp_status, whatsapp_catalog, instagram, facebook`. Anything different is a one-line change in `normalize()`.
- **Half-done:** `GET /home` is wired in `api.js` but Home still uses local data; the floor is checked on the phone before approve, and the server must re-check it.
- **Next:** test against the real endpoints once they're deployed, switch Home to `/home`, share the reel MP4 file itself (needs a FileProvider), then the supervisor agent.
### 2026-12-09 (later) · Sarthak (Claude)
- Web for Haath-Katha is in `web/src/app/(katha)/` with its own Chhaap styles (`katha.css`, Baloo 2 + Hind). The console and landing page are untouched.
  - `/studio`: artisan web app. `/m/[slug]`: public maker page. `/p/[id]`: passport page that checks the Ed25519 signature in the browser from the QR link's `#fragment`.
  - API client: `web/src/lib/katha/api.ts`. Types mirror `api/app/schemas/marketing.py`; change both together.
- Run it locally: `api/.venv/Scripts/python api/scripts/dev_local.py` and `npm --prefix web run dev`, with `web/.env.local` = `NEXT_PUBLIC_API_URL=http://localhost:8000/api/v1`. Sign in with any number and code 123456.
- Set `NEXT_PUBLIC_PASSPORT_PUBLIC_KEY` on the web deploy to pin the passport key; without it the page falls back to the key the API serves and says so.
- Checked in a browser: sign in, home counts, kit review, price, share and confirm, reel render and playback, enquiry reply draft, maker page, passport page (valid and tampered). Not checked: real Gemini output, mic recording on a phone, Supabase storage.
- Devansh: the Android app can move to the same endpoints (`/kits`, `/posts`, `/home`). The web studio shows the flow to copy.
### 2026-12-09 · Sarthak (Claude)
- Started `feat/haath-katha-backend` from `redesign/deck-theme` (which contains all of `main`).
- Added this file, the backend strategy, the market research and the kickoff prompt.
- Backend and web work in progress on that branch; see the board.
