# Local setup

## 1. Prerequisites

- **Node.js 20 or newer** (22 is what this was tested on). Check with `node -v`.
- **MongoDB.** Either install it locally, or create a free cluster on MongoDB Atlas (see [DEPLOYMENT.md](DEPLOYMENT.md), section "MongoDB Atlas") and use its connection string.
- Optional for payments: a free Stripe account and the [Stripe CLI](https://docs.stripe.com/stripe-cli) (see [STRIPE.md](STRIPE.md)).

## 2. Install

```bash
npm run setup
```

> Use `npm run setup` on your own computer, not a plain `npm install` at the top level. The top-level `install` is meant for hosting platforms and installs only the backend's *production* packages (no test tools).

## 3. Configure

```bash
cp backend/.env.example backend/.env
```

Open `backend/.env` and set at least:

| Variable | What to put |
|---|---|
| `MONGODB_URI` | Your MongoDB connection string |
| `JWT_SECRET` | A long random string. Create one: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | The owner's login (password at least 12 characters) |

The frontend needs no configuration locally: it talks to the API through a built-in proxy.

## 4. Create the owner account and starting data

```bash
cd backend
npm run seed
```

This is safe to run again. It creates: the owner login, the three plans ($39.99/month each), default settings,
and a **disabled** multiple-pet discount with no amount (nothing is invented). After it runs, delete
`ADMIN_PASSWORD` from your `.env`.

## 5. Run

```bash
npm run dev:api     # API         http://localhost:5000
npm run dev:web     # website     http://localhost:5173
```

Sign in at <http://localhost:5173/admin>. Registration is **closed** until you open Admin → Settings,
choose a billing model, and switch on "Registration is open".

## 6. Try the whole flow with Stripe test mode

1. Put your **test** keys in `.env`: `STRIPE_SECRET_KEY=sk_test_...`
2. In another terminal: `stripe listen --forward-to localhost:5000/api/webhooks/stripe`. It prints a `whsec_...`
   secret. Put it in `.env` as `STRIPE_WEBHOOK_SECRET`, then restart the API.
3. Register on the website with test card `4242 4242 4242 4242` (any future date, any CVC).
4. Watch the member counter go up and the Member ID appear. Full checklist in [STRIPE.md](STRIPE.md).

## 7. Emails while developing

With `EMAIL_PROVIDER` empty, nothing is sent: the server prints `[email disabled] to=... subject=...`.
To test real delivery, set `EMAIL_PROVIDER=smtp` and the `SMTP_*` values (a free tier of any email service is enough).

## 8. Tests

```bash
npm test                          # everything
npm --prefix backend test         # API and business logic (needs MongoDB; see below)
npm --prefix frontend test        # screens and 3D scene
```

The backend tests create and delete their own temporary databases. Point them at a MongoDB with
`TEST_MONGODB_URI=mongodb://127.0.0.1:27017`. If no database can be reached, those tests report **skipped**.

## 9. Your own logo and photos

- Logo: `frontend/public/brand/logo.png` (light background) and `logo-light.png` (dark footer).
- Photos: `frontend/public/photos/vet-visit.jpg`, `dog.jpg`, `cat.jpg` (see `frontend/public/photos/README.md`).

Until then, a wordmark and neutral placeholder tiles are shown.

## 10. Rehearse production mode on your own computer

```bash
npm run build
PRODUCTION_REHEARSAL=true NODE_ENV=production npm start
```

`PRODUCTION_REHEARSAL=true` turns the strict production checks into warnings so you can see exactly what the
live server will complain about. The site is then served from the API port (5000).

## Common problems

| Symptom | Fix |
|---|---|
| "JWT_SECRET must be set..." on start | Add a 32+ character `JWT_SECRET` to `backend/.env` |
| API can't connect to MongoDB | Check `MONGODB_URI`; on Atlas, add your IP in Network Access |
| "Registration isn't open yet" on the Join page | Admin → Settings → choose billing model → "Registration is open" |
| Payment succeeds but the membership never activates | The webhook isn't reaching the API: is `stripe listen` running, and is `STRIPE_WEBHOOK_SECRET` the one it printed? |
| Admin sign-in loops back to login | Use the same address for site and API (the dev proxy does this); cookies are per-address |
