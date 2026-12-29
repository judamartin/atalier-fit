# Atelier Fit

Virtual try-on studio. Add a photo of a person and a photo of a garment, and an n8n workflow returns one composed image. You can download the result, view it fullscreen, compare it with the originals, and reopen your last 24 looks, which are stored in your browser.

Built with Next.js, React and Tailwind CSS, for hosting on Vercel.

## Run locally

Needs Node.js 22 or later.

```sh
npm install
cp .env.example .env   # first time only, then fill it in (see Settings)
npm run dev            # http://localhost:3000
```

Open the page and create an account. This needs the Supabase setup below. Local development uses the same accounts as the live site, unless you set up a second Supabase project. **Each generation calls the real webhook and spends its credits.**

### Without spending credits

Stop any running dev server first, because Next.js allows only one per project. Then use two terminals:

```sh
npm run mock                                        # terminal 1: stand-in webhook
N8N_WEBHOOK_URL=http://localhost:4545 npm run dev   # terminal 2: overrides .env
```

The mock returns the person photo as the result. To see how the app handles problems, switch its behaviour while it runs:

```sh
curl localhost:4545/mode/500      # or success, slow, json, empty
```

### Checks

```sh
npm run lint
npm run typecheck
npm test
npm run build
```

## Settings

Set these in `.env` locally, or under Settings > Environment Variables on Vercel. Restart or redeploy after a change. `.env` is ignored by git; never commit it.

| Variable | Required | Purpose |
|---|---|---|
| `N8N_WEBHOOK_URL` | Yes | The n8n webhook. Must be `https`, except for localhost. |
| `N8N_WEBHOOK_SECRET` | Strongly recommended | Sent to n8n in the `X-Atelier-Secret` header. The app does not warn you if it is missing. |
| `SUPABASE_URL` | Yes | Address of the Supabase project that holds the accounts. |
| `SUPABASE_PUBLISHABLE_KEY` | Yes | Its publishable key (`sb_publishable_…`). |
| `SUPABASE_SECRET_KEY` | No | Vercel only. Makes login limits count per visitor. See Security. |

`openssl rand -hex 32` makes a good webhook secret. If you choose your own, avoid `$` and `#`: in a `.env` file they can silently cut the value short.

## Set up n8n

1. In the Webhook node, accept `POST` and set Authentication to **Header Auth**, with the name `X-Atelier-Secret` and the value of `N8N_WEBHOOK_SECRET`.
2. Read the two files from the fields `image1` (person) and `image2` (garment). Nothing else is sent.
3. In the Respond to Webhook node, return the image as a binary file, with a `Content-Type` of `image/jpeg`, `image/png` or `image/webp`, within 120 seconds.
4. Activate the workflow.

## Set up Supabase

1. For a new project, run the SQL file in `supabase/migrations/` in the SQL Editor. It creates the `profiles` table and fills it when someone signs up.
2. Under Authentication > URL Configuration, set the Site URL to your live address, without a slash at the end, and add `http://localhost:3000` to the redirect URLs.
3. Under Authentication > Emails, change the link in two templates:

   | Template | Link |
   |---|---|
   | Confirm signup | `{{ .RedirectTo }}/auth/confirm?token_hash={{ .TokenHash }}&type=email` |
   | Reset password | `{{ .RedirectTo }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery` |

4. Set up custom SMTP with an email service such as Resend. Without it, Supabase sends only a few emails an hour, and only to members of your Supabase team, so nobody else can sign up.
5. Under Authentication > Sign In / Providers > Email, keep Confirm email on and set the minimum password length to 8.

## Deploy to Vercel

1. Set up n8n and Supabase, as above.
2. Import the project. No build settings are needed.
3. Add the two `N8N_` variables, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`. Without the last two the site stays locked. Redeploy after any change.
4. Generate one look, then cancel another and check in the Vercel logs that the function stopped.

Vercel accepts request bodies up to 4.5 MB. Pairs of photos above 4.2 MB are therefore resized in the browser before sending, and the result says "Optimised for upload".

## Security

- **The webhook needs its own lock.** Accounts protect this app only. Without Header Auth, anyone who learns the webhook URL can call it directly.
- **Anyone can sign up and generate images on your credits**, with no limit per person in the app. Set a spending limit on the image service and a Vercel Firewall rate limit for `/api/try-on`. To stop new accounts, turn off sign-ups in Supabase under Authentication > Sign In / Providers.
- **Removing someone:** delete the user in Supabase. Their next generation is refused.
- **Login attempts** are limited by Supabase per IP address. All logins come from Vercel's servers, so visitors share one limit unless you add `SUPABASE_SECRET_KEY` and turn on IP address forwarding (Authentication > Rate Limits).
- **Photos** go to n8n as they are, including any location data in the file, unless they were resized.
- **Saved looks** are kept per account but stay in the browser after signing out. Use Clear History on a shared computer. Looks saved before accounts existed are no longer shown; clearing the site's data in the browser removes them.

## Troubleshooting

| What you see | Likely cause |
|---|---|
| "The studio is not set up yet" on the first page | `SUPABASE_URL` or `SUPABASE_PUBLISHABLE_KEY` is missing or wrong, or the site was not redeployed after adding them. |
| "The try-on service is not set up yet" | `N8N_WEBHOOK_URL` is missing, malformed or not `https`. |
| "…reported an error (status 401)" or "(status 403)" | The Header Auth name or value in n8n does not match `N8N_WEBHOOK_SECRET`. |
| "…reported an error (status 404)" | The workflow is not active, or the webhook URL is wrong. |
| "…did not return an image" | n8n answered with JSON or text. Check the Respond to Webhook node. |
| "…took longer than two minutes" | The workflow exceeded the 120-second limit. |
| "The studio cannot send email to this address yet", or no email arrives | Custom SMTP is not set up in Supabase. The server log names the reason. |
| "This link is incomplete", or the emailed link opens the wrong page | The email templates or the redirect URLs in Supabase do not match the setup above. |
| "Something went wrong with your account request" when signing up | Often a wrong Supabase key. The server log has the code. |

The server log has more detail for webhook errors.
