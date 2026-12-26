# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Atelier Fit is a virtual try-on studio: a person photo and a garment photo go through a same-origin proxy to an n8n webhook, which returns one composed image. Next.js App Router, Tailwind 4, deployed on Vercel.

## Commands

```sh
npm run dev          # uses the REAL n8n webhook and spends its credits
npm run lint
npm run typecheck    # runs `next typegen` first
npm test
npx vitest run tests/route.test.ts            # one file
npx vitest run -t "times out"                 # one test by name
npm run build
```

Develop and test against the mock, not the live webhook:

```sh
npm run mock                                              # port 4545, override with MOCK_PORT
N8N_WEBHOOK_URL=http://localhost:4545 npm run dev
curl localhost:4545/mode/slow                             # success | slow | json | 500 | empty
```

The mock returns `image1` as the result and logs the fields it received and any client disconnect.

## Architecture

**Request path:** `Studio.generate()` → `fitPair` (`lib/fit-upload.ts`) → `requestTryOn` (`lib/try-on-client.ts`) → `app/api/try-on/route.ts` → webhook.

- **The webhook contract is strict:** exactly two binary fields, `image1` (person) and `image2` (garment). The route builds a new `FormData` so extra client fields are never forwarded, and accepts only a JPEG, PNG or WebP reply.
- **Secrets come only from the environment** (`.env`, see `.env.example`). `lib/webhook.ts` and `lib/auth.ts` are `server-only` and fail closed: a missing or weak value means 503 or a locked page, never a default.
- **Order in the route matters:** cross-site check, session, configuration, then the size-limited body. Nothing is parsed for a visitor who is not signed in.
- **Redirects from the webhook are not followed**, so the photos and the `X-Atelier-Secret` header cannot go elsewhere.
- **Errors** from the route are `{ error: { code, message } }`. `message` is shown to the user as is, so upstream details go to the server log only. The client also handles non-JSON errors, because Vercel can answer before the route does.

**Vercel limits shape the design:**

- Request bodies are capped at 4.5 MB, although the UI accepts 15 MB per file. `fitPair` re-encodes in the browser when a pair exceeds `MAX_UPLOAD_BYTES`, and otherwise sends the originals untouched.
- Responses have the same cap unless streamed, so the route must pipe `upstream.body` through and not buffer it.
- `maxDuration` (150 s) must stay above `UPSTREAM_TIMEOUT_MS` (120 s).
- Cancelling relies on `request.signal`, which Vercel only fires because of `supportsCancellation` in `vercel.json`. That key is tied to the route's file path.

**Access:** `ACCESS_CODE` is exchanged at `/api/session` for a stateless signed cookie (`lib/auth.ts`). `app/page.tsx` only picks which screen to show; every API route must call `hasSession` and `isCrossSite` itself. The cookie name differs between development and production (`__Host-` prefix).

**CSP:** `proxy.ts` sets a per-request nonce, so all pages render dynamically and inline `style` attributes, inline scripts and third-party origins are blocked in production. Development is looser, so check visual changes with `npm run build && npm start`. Other security headers are in `next.config.ts`.

**Client state** lives in `components/Studio.tsx`; the other components are mostly presentational.

- The `run` ref holds the current request's `AbortController`. Results from any other controller are stale and ignored. The `attempts` ref does the same for slow image decodes, per slot.
- Cancel returns to the previous result, not to an error.
- A `Look` holds the original inputs when fresh, but 640 px thumbnails once saved to IndexedDB (`lib/history-db.ts`, capped at 24 in the same transaction as the save).
- Show blobs with `BlobImage`, which creates and revokes the object URL.

Tests run in Node without a DOM. `fitPair` takes its image encoder as an argument so it can be tested there; canvas and IndexedDB code has no automated tests and needs checking in a browser.

## Visual design

The look follows a Rinascente product page: white, 1px black frames, `#F5F5F5` image backdrops, Jost, spaced uppercase labels (`caps`), square corners. This deliberately replaced the original spec's warm palette and serif type. Outlined pills (`pill`) are for small actions only, and red (`danger`) is for errors and destructive actions only. Tokens and utilities are in `app/globals.css`.

## Deployment

Passcode attempts are not rate limited in code, because serverless instances share no state. See the Security section of the README for this and for locking the webhook in n8n.
