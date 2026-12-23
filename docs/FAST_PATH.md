# Fast path: from zip to a live test site

The quickest route that I recommend: **one Node service on Render** (it serves both the website and the API), **MongoDB Atlas**
for the database, **Stripe in test mode**. No Vercel needed. Do the steps in order; each ends with a check so you know it worked.

> Render's details below come from Render's current documentation. Screens and plan names change: if a label differs, trust
> Render's screen. **Free plan:** Render says free web services spin down after 15 minutes without traffic, and its
> tutorials say free instances don't get custom domains. That is fine for *testing*. For a real launch you need a paid plan
> (a sleeping server would delay Stripe's payment confirmations and skip the hourly expiry/reminder job).

## 1. Put the code on GitHub (5 minutes)

1. Unzip `saint-pets.zip`. Create an empty **private** repository on github.com.
2. In the unzipped folder:
   ```bash
   git init && git add . && git commit -m "Saint Pets"
   git branch -M main
   git remote add origin https://github.com/YOUR-NAME/saint-pets.git
   git push -u origin main
   ```
3. **Check:** the repo shows `backend`, `frontend`, `docs`. It must **not** contain a `.env` file (the included `.gitignore` prevents it).

## 2. Database: MongoDB Atlas (10 minutes)

Follow "1a. MongoDB Atlas" in [DEPLOYMENT.md](DEPLOYMENT.md). Keep the connection string handy.
For this first *test* deployment, in **Network Access** you may add `0.0.0.0/0` (anywhere) **temporarily**, with a long random
database password. Tighten it before real customers (use your host's fixed outbound IPs: look them up in Render's docs).

## 3. Create the owner account (once, from your own computer)

```bash
cd backend && npm install
# macOS / Linux
MONGODB_URI="mongodb+srv://…" ADMIN_EMAIL="you@your-domain.com" ADMIN_PASSWORD="a long unique password" npm run seed
# Windows PowerShell
$env:MONGODB_URI="mongodb+srv://…"; $env:ADMIN_EMAIL="you@your-domain.com"; $env:ADMIN_PASSWORD="a long unique password"; npm run seed
```
**Check:** it prints `Admin created` and `Seed complete`.

## 4. Deploy on Render (10 minutes)

1. Render dashboard → **New → Web Service** → connect the GitHub repo.
2. Fill in:

   | Field | Value |
   |---|---|
   | Language / runtime | Node |
   | Root Directory | *(leave empty: the project root)* |
   | Build Command | `npm install && npm run build` |
   | Start Command | `npm start` |
   | Health Check Path (Advanced) | `/api/health` |
   | Instance type | Free for a first test; a paid plan for launch |

3. **Environment variables** (Advanced section). Render makes them available at build and run time.

   | Name | Value |
   |---|---|
   | `NODE_ENV` | `production` |
   | `NODE_VERSION` | `22` *(only if Render's build log complains about the Node version)* |
   | `MONGODB_URI` | your Atlas connection string |
   | `JWT_SECRET` | a new random value: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
   | `STORAGE_DRIVER` | `database` |
   | `PUBLIC_SITE_URL` | your Render address, e.g. `https://saint-pets.onrender.com` (set it after you see the address; then redeploy) |
   | `CLIENT_URL` | the same address |
   | `STRIPE_SECRET_KEY` | `sk_test_…` *(step 6)* |
   | `STRIPE_WEBHOOK_SECRET` | `whsec_…` *(step 6)* |

   Render sets `PORT` itself (its default is 10000). Don't set it.
   **The server refuses to start in production** if something is unsafe (for example, a Stripe key without its webhook secret).
   If the first deploy fails, open the **Logs**: they list every problem in plain words.
4. Click **Deploy web service**. Wait for the build to finish.

**Checks** (replace the address with yours):
- `https://YOUR-ADDRESS/api/health/ready` → `{"ok":true,"database":"up"}` (if it says `database: down`, the Atlas string or Network Access is wrong)
- `https://YOUR-ADDRESS/` → the Saint Pets homepage with the 3D pets
- `https://YOUR-ADDRESS/admin` → sign in with the account from step 3

*Free plan note:* the first visit after a sleep takes a while (Render describes it as a cold start of a few seconds or more).

## 5. Configure the business (in the admin, 10 minutes)

Admin → **Settings**: support phone/text, your **website address** (the Render address for now), billing model.
Admin → **Discounts**: the multi-pet discount. Leave "Registration is open" **off** until Stripe is connected.

## 6. Connect Stripe in test mode (15 minutes)

1. Stripe dashboard (Test mode) → Developers → API keys → copy the `sk_test_…` key into Render's `STRIPE_SECRET_KEY`.
2. Developers → **Webhooks → Add endpoint**: URL `https://YOUR-ADDRESS/api/webhooks/stripe`, with the nine events listed in
   [STRIPE.md](STRIPE.md). Copy its **signing secret** (`whsec_…`) into Render's `STRIPE_WEBHOOK_SECRET`. Render redeploys.
3. Admin → Settings → turn **Registration is open** on.
4. Register on your site with card `4242 4242 4242 4242`.

**Check:** the success page shows a Member ID; Admin shows the member as active and the counter goes up; the Stripe webhook
log shows `200` responses. Then work through the checklist in [STRIPE.md](STRIPE.md).

## 7. Email (when you're ready)

Set `EMAIL_PROVIDER=smtp`, `EMAIL_FROM`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` (see [DEPLOYMENT.md](DEPLOYMENT.md), 1c).
Until then nothing is emailed: the server only logs what it would have sent.

## 8. Going live later

1. Move Render to a paid plan and add your **custom domain** (Render shows the DNS records; add them in GoDaddy → DNS).
2. Set `PUBLIC_SITE_URL` and `CLIENT_URL` to the real `https://` domain and the **website address** in Admin → Settings.
3. Stripe: activate the account, create a **live** webhook for the real domain, swap in the live keys ([STRIPE.md](STRIPE.md), Part 2).
4. Tighten Atlas Network Access, make sure backups are on ([OPERATIONS.md](OPERATIONS.md)), and finish the pre-launch checklist in [DEPLOYMENT.md](DEPLOYMENT.md).

## If you want to keep the website on Vercel

See "Alternative (advanced)" in [DEPLOYMENT.md](DEPLOYMENT.md). The API still goes on Render as above, but set
`SERVE_FRONTEND=false` there, and give Vercel `VITE_API_URL`. Use one domain for both or the owner's sign-in will fail in Safari.

## Troubleshooting

| Symptom | Cause |
|---|---|
| Render build fails at `npm install` or the build step | Read the log; make sure Root Directory is empty and Node is 20+ (set `NODE_VERSION=22`) |
| Deploy fails with "Configuration problems" | Exactly what it says: fix the listed variable(s) |
| `/api/health/ready` shows `database: down` | `MONGODB_URI` typo, special characters in the password not URL-encoded, or Atlas Network Access blocks Render |
| Site loads, plans say "unavailable" | The API isn't reachable (or, on Vercel, `VITE_API_URL` wasn't set before the build) |
| Payment succeeds but nothing activates | Stripe webhook URL or `STRIPE_WEBHOOK_SECRET` is wrong; check Stripe → Webhooks → recent deliveries |
