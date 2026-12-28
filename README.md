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

Open the page and enter your `ACCESS_CODE`. To skip the passcode while developing, leave `ACCESS_CODE` empty: `npm run dev` then opens directly, and only on your own computer. Builds and deployments stay locked without one. **Each generation calls the real webhook and spends its credits.**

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
| `ACCESS_CODE` | Yes, except with `npm run dev` or `PUBLIC_ACCESS` | Passcode for visitors. At least 12 characters. |
| `SESSION_SECRET` | Yes, except with `npm run dev` or `PUBLIC_ACCESS` | Signs the session cookie. At least 32 characters. |
| `PUBLIC_ACCESS` | No | `true` removes the passcode. See Security before using it. |

`openssl rand -hex 32` makes a good value for either secret, and `openssl rand -hex 10` for the passcode. If you choose your own, avoid `$` and `#`: in a `.env` file they can silently cut the value short.

## Set up n8n

1. In the Webhook node, accept `POST` and set Authentication to **Header Auth**, with the name `X-Atelier-Secret` and the value of `N8N_WEBHOOK_SECRET`.
2. Read the two files from the fields `image1` (person) and `image2` (garment). Nothing else is sent.
3. In the Respond to Webhook node, return the image as a binary file, with a `Content-Type` of `image/jpeg`, `image/png` or `image/webp`, within 120 seconds.
4. Activate the workflow.

## Deploy to Vercel

1. Set up Header Auth in n8n, as above.
2. Import the project. No build settings are needed.
3. Add the two `N8N_` variables. Then add either `ACCESS_CODE` and `SESSION_SECRET`, with different values from your local ones, or `PUBLIC_ACCESS=true` to run without a passcode. Redeploy after any change.
4. Generate one look, then cancel another and check in the Vercel logs that the function stopped.

Vercel accepts request bodies up to 4.5 MB. Pairs of photos above 4.2 MB are therefore resized in the browser before sending, and the result says "Optimised for upload".

## Security

- **The webhook needs its own lock.** The passcode protects this app only. Without Header Auth, anyone who learns the webhook URL can call it directly.
- **`PUBLIC_ACCESS=true` lets anyone with the address generate images on your credits**, with no limit in the app. Set a spending limit on the image service and a Vercel Firewall rate limit for `/api/try-on`. To lock the site again, remove the variable, set the passcode variables and redeploy.
- **Sessions** last 7 days. Changing `ACCESS_CODE` or `SESSION_SECRET` signs everyone out.
- **Passcode guesses are not limited**, because serverless functions share no memory. Use a long random passcode, and consider a Vercel Firewall rate limit rule for `/api/session`.
- **Photos** go to n8n as they are, including any location data in the file, unless they were resized.
- **Saved looks** stay in the browser after signing out. Use Clear History on a shared computer.

## Troubleshooting

| What you see | Likely cause |
|---|---|
| "The studio is not set up yet" on the first page | `ACCESS_CODE` or `SESSION_SECRET` is missing or too short, or the site was not redeployed after adding them. For a site without a passcode, `PUBLIC_ACCESS` must be exactly `true`. |
| "The try-on service is not set up yet" | `N8N_WEBHOOK_URL` is missing, malformed or not `https`. |
| "…reported an error (status 401)" or "(status 403)" | The Header Auth name or value in n8n does not match `N8N_WEBHOOK_SECRET`. |
| "…reported an error (status 404)" | The workflow is not active, or the webhook URL is wrong. |
| "…did not return an image" | n8n answered with JSON or text. Check the Respond to Webhook node. |
| "…took longer than two minutes" | The workflow exceeded the 120-second limit. |
| The correct passcode is refused | It contains `$` or `#`, or the server was not restarted after a change. |

The server log has more detail for webhook errors.
