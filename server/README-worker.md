# Cloudflare Worker

`index.ts` is a Cloudflare Worker version of the app's small server API. It uses KV for the live snapshot, push subscriptions, and official-news cache. `wrangler.jsonc` targets the existing Worker name `tiny-hall-6a5a` and keeps the user-reported one-minute cron (`* * * * *`).

## First deploy

From this directory:

```sh
npx wrangler kv namespace create SRBIJAVOZ_KV
```

Copy the production namespace ID from Wrangler into `wrangler.jsonc`, replacing `REPLACE_WITH_KV_NAMESPACE_ID`, then deploy:

```sh
npx wrangler deploy
```

A KV namespace ID is account-specific, so it is intentionally not fabricated in this repository. The Worker URL already configured in the app is `https://tiny-hall-6a5a.nik666gt.workers.dev`.

`API_KEY` is optional. If configured with `npx wrangler secret put API_KEY`, the same value must be supplied to the Expo build as `EXPO_PUBLIC_SERVER_API_KEY` for push-subscription registration. An app-embedded key is public and is not a substitute for a private authentication service.

## Data and limitations

- No verified live feed is configured for this Worker. `GET /live` returns `{ updates: [], feedConfigured: false, available: false, source: "unavailable" }`; old cached status rows are ignored. The app therefore shows the published timetable only and never labels demo data as live.
- Status-change pushes and live reliability observations are unavailable until a real feed is configured. Official-news polling and critical-news alerts continue independently.
- This workspace change does not deploy the Worker. If an older deployed Worker is still running, redeploy this source from the owner's authorized environment to stop its legacy scheduled status pushes; the app client now rejects unconfigured/legacy sample responses regardless.
- `/news` reads the official Srbija Voz WordPress API first, sending `Cookie: rstr_script=lat` and the `rstr_script=lat` query parameter. If the REST response is blocked, malformed, or empty, the Worker falls back to the official RSS feed at `https://srbijavoz.rs/feed/`, with the same Latin-script preference. The parser tolerates Serbian-Cyrillic transliterations of JSON keys and dates. If KV has no successful fetch yet, the first `GET /news` attempts a fetch immediately; subsequent attempts are rate-limited to 15 minutes. If both sources fail with HTTP 401/403/406/429, the response returns `failureCode: "source-blocked"`; the app explains that hosting/datacenter IP restrictions may be involved and links directly to the official news page. Push alerts are restricted to new, critical passenger-service changes; the first successful news poll is a baseline and does not generate alerts.
- `/timetable` and `/timetable-version` serve the current bundled timetable only. There is no automatic timetable scraping or KV override.
- Push delivery uses Expo Push Service and Cloudflare KV and is best-effort; it has not been deployed or end-to-end tested from this workspace.

## API routes

`GET /health`, `GET /live`, `GET /news`, `GET /reliability?train=...&hour=...`, `GET /timetable-version`, `GET /timetable`, and `POST /push-subscriptions` are compatible with the current Expo client. The optional `API_KEY` gate applies to `POST /push-subscriptions`.
