# Atelier Fit

Virtual try-on studio. Two photos (person and garment) go through `POST /api/try-on` to an n8n webhook, and the composed image comes back.

## Run locally

```sh
npm install
cp .env.example .env   # first time only, then fill it in
npm run dev        # http://localhost:3000, uses the real webhook and its credits
```

To work without using n8n credits, run the mock in a second terminal. It returns the person photo as the result:

```sh
npm run mock
N8N_WEBHOOK_URL=http://localhost:4545 npm run dev
curl localhost:4545/mode/500      # or success, slow, json, empty
```

Checks: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`.

## First real generation

Activate the n8n workflow, start `npm run dev`, add two photos and generate. The webhook must answer with the image itself (Respond to Webhook set to binary file) and a `Content-Type` of `image/jpeg`, `image/png` or `image/webp`. Any other reply is shown as an error, with details in the server log.

## Deploy to Vercel

1. Import the project. No build settings are needed.
2. Add the four variables from `.env.example` under Settings > Environment Variables. Use a different `ACCESS_CODE` and `SESSION_SECRET` from your local ones. Without them the site stays locked.
3. Generate once, then cancel one run and check that the function stops in the Vercel logs.

Vercel accepts request bodies up to 4.5 MB. Pairs of photos above 4.2 MB are therefore resized in the browser before sending, and the result says "Optimised for upload".

## Security

- **Lock the webhook in n8n.** The passcode protects this app, not the webhook itself, which anyone who learns its URL can call. In the Webhook node set Authentication to Header Auth, with the name `X-Atelier-Secret` and the value of `N8N_WEBHOOK_SECRET`.
- **Passcode.** Visitors enter `ACCESS_CODE` once and stay signed in for 7 days. Changing `ACCESS_CODE` or `SESSION_SECRET` signs everyone out.
- **Guessing.** Failed attempts are not counted, because serverless functions share no memory. Use a long random passcode. You can also add a Vercel Firewall rate limit rule for `/api/session`.
- **Photos.** They go to n8n as they are, including any location data stored in the file, unless they were resized. Results stay in the visitor's browser until Clear History, even after signing out.
