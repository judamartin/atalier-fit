# Atelier Fit

Virtual try-on studio. Add a photo of a person and a photo of clothing, and an n8n workflow returns one composed image. You can download the result, view it fullscreen, compare it with the originals, and reopen your last 24 looks, which are stored in your browser.

Built with Next.js, React and Tailwind CSS, for hosting on Vercel.

## Run locally

Needs Node.js 22 or later.

```sh
npm install
cp .env.example .env   # first time only, then fill it in (see Settings)
npm run dev            # http://localhost:3000
```

Open the page, create an account and pay with a Stripe test card. This needs the Supabase and Stripe setup below. Local development uses the same accounts as the live site, unless you set up a second Supabase project. **Each generation calls the real webhook and spends its credits.**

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
| `STRIPE_PAYMENT_LINK_URL` | Yes | The Stripe payment link that unlocks an account. Use a sandbox link (it contains `/test_`) only for testing. |
| `SUPABASE_SECRET_KEY` | No | Vercel only. Makes login limits count per visitor. See Security. |

`openssl rand -hex 32` makes a good webhook secret. If you choose your own, avoid `$` and `#`: in a `.env` file they can silently cut the value short.

## Ready-made clothing

Visitors without a clothing photo can pick one from the `Pics/` folder. To change the choice, add or remove JPEG, PNG or WebP files there and redeploy. The filename becomes the name on the page: `blue-jacket.jpg` shows as "Blue jacket". Use only photos you have the right to publish.

## Set up n8n

1. In the Webhook node, accept `POST` and set Authentication to **Header Auth**, with the name `X-Atelier-Secret` and the value of `N8N_WEBHOOK_SECRET`.
2. Read the two files from the fields `image1` (person) and `image2` (clothing). Nothing else is sent.
3. In the Respond to Webhook node, return the image as a binary file, with a `Content-Type` of `image/jpeg`, `image/png` or `image/webp`, within 120 seconds.
4. Activate the workflow.

## Set up Supabase

1. For a new project, run the SQL files in `supabase/migrations/` in the SQL Editor, oldest first. They create the `profiles` table, which is filled when someone signs up, and the `payments` and `stripe_refunds` tables. Run new files before deploying the function again.
2. Under Authentication > URL Configuration, set the Site URL to your live address, without a slash at the end, and add `http://localhost:3000` to the redirect URLs.
3. Under Authentication > Emails, change the link in two templates:

   | Template | Link |
   |---|---|
   | Confirm signup | `{{ .RedirectTo }}/auth/confirm?token_hash={{ .TokenHash }}&type=email` |
   | Reset password | `{{ .RedirectTo }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery` |

4. Set up custom SMTP with an email service such as Resend. Without it, Supabase sends only a few emails an hour, and only to members of your Supabase team, so nobody else can sign up.
5. Under Authentication > Sign In / Providers > Email, keep Confirm email on and set the minimum password length to 8.

## Set up Stripe

Access costs $0.99, paid once per account. The payment link carries the account's ID, Stripe reports the payment to the `stripe-webhook` function in Supabase, and the function records it in `payments`. An account is unlocked while it has a row there with status `paid`.

Do this in a sandbox first, then again in live mode. The two share nothing.

1. Deploy the function in `supabase/functions/stripe-webhook/` with JWT verification **off**. It checks Stripe's signature instead.
2. In Stripe, create a one-time price of $0.99 and a payment link for it, with a fixed quantity and no promotion codes. After payment, redirect to `https://your-address/?payment=done`.
3. Add a webhook endpoint for `https://<project-ref>.supabase.co/functions/v1/stripe-webhook` with the events `checkout.session.completed`, `checkout.session.async_payment_succeeded` and `charge.refunded`.
4. In Supabase, under Edge Functions > Secrets, set `STRIPE_WEBHOOK_SECRET` (the endpoint's signing secret, `whsec_…`) and `STRIPE_PAYMENT_LINK_ID` (`plink_…`; separate several with commas). A payment through any other link unlocks nothing and is only noted in the function log.
5. Set `STRIPE_PAYMENT_LINK_URL` for the app.

Stripe may show visitors the price in their own currency (Adaptive Pricing). You can turn that off in Stripe's settings.

To change the price, change it in Stripe and in `PRICE` in `lib/constants.ts`. For a new payment link:

1. Add its ID to `STRIPE_PAYMENT_LINK_ID`, after a comma. Keep the old one: someone may still have its page open.
2. Change `STRIPE_PAYMENT_LINK_URL` and redeploy.
3. Deactivate the old link in Stripe.

**Refunds:** refund the full amount in Stripe and the account is locked again. A partial refund changes nothing. A dispute does not lock the account.

**Paid twice:** the function log says "this account paid more than once" with the checkout IDs. Refund one of them; the other keeps the account unlocked.

**Sandbox payments** count only while `STRIPE_PAYMENT_LINK_URL` is a sandbox link, and never on Vercel's production site.

**Payments without an account:** if someone opens the payment link directly, the payment is saved with an empty `user_id`. Fill in the ID of their account in the `payments` table to unlock it.

## Deploy to Vercel

1. Set up n8n, Supabase and Stripe (live mode), as above.
2. Import the project. No build settings are needed.
3. Add the two `N8N_` variables, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` and `STRIPE_PAYMENT_LINK_URL`. Without the last three nobody can get in. A sandbox link is refused in production, and nobody could pay. Redeploy after any change.
4. Generate one look, then cancel another and check in the Vercel logs that the function stopped.

Vercel accepts request bodies up to 4.5 MB. Pairs of photos above 4.2 MB are therefore resized in the browser before sending, and the result says "Optimised for upload".

## Security

- **The webhook needs its own lock.** Accounts protect this app only. Without Header Auth, anyone who learns the webhook URL can call it directly.
- **One payment allows unlimited images on your credits.** The app has no limit per person. Set a spending limit on the image service and a Vercel Firewall rate limit for `/api/try-on`. To stop new accounts, turn off sign-ups in Supabase under Authentication > Sign In / Providers.
- **Removing someone:** delete the user in Supabase. Their next generation is refused.
- **Login attempts** are limited by Supabase per IP address. All logins come from Vercel's servers, so visitors share one limit unless you add `SUPABASE_SECRET_KEY` and turn on IP address forwarding (Authentication > Rate Limits).
- **Photos** go to n8n as they are, including any location data in the file, unless they were resized.
- **Saved looks** are kept per account but stay in the browser after signing out. Use Clear History on a shared computer. Looks saved before accounts existed are deleted when the studio opens.

## Troubleshooting

| What you see | Likely cause |
|---|---|
| "The studio is not set up yet" on the first page | `SUPABASE_URL` or `SUPABASE_PUBLISHABLE_KEY` is missing or wrong, or the site was not redeployed after adding them. |
| "Payments are not available at the moment" | `STRIPE_PAYMENT_LINK_URL` is missing, not `https`, or a sandbox link on the live site. |
| Paid, but still "Not confirmed yet" | Look at the event deliveries of the webhook in Stripe. 400: wrong `STRIPE_WEBHOOK_SECRET`. 401: JWT verification is on. 500: a secret is missing or the database failed. 200 but no row: `STRIPE_PAYMENT_LINK_ID` does not include this link. Then send the event again from there. |
| "The try-on service is not set up yet" | `N8N_WEBHOOK_URL` is missing, malformed or not `https`. |
| "…reported an error (status 401)" or "(status 403)" | The Header Auth name or value in n8n does not match `N8N_WEBHOOK_SECRET`. |
| "…reported an error (status 404)" | The workflow is not active, or the webhook URL is wrong. |
| "…did not return an image" | n8n answered with JSON or text. Check the Respond to Webhook node. |
| "…took longer than two minutes" | The workflow exceeded the 120-second limit. |
| "The studio cannot send email to this address yet", or no email arrives | Custom SMTP is not set up in Supabase. The server log names the reason. |
| "This link is incomplete", or the emailed link opens the wrong page | The email templates or the redirect URLs in Supabase do not match the setup above. |
| "Something went wrong with your account request" when signing up | Often a wrong Supabase key. The server log has the code. |

The server log has more detail for webhook errors.
