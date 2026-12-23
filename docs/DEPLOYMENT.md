# Deploying Saint Pets with your GoDaddy domain

> **What I could and couldn't check.** You asked me to inspect your GoDaddy hosting plan before choosing an
> approach. I can't log in to your account, so I checked GoDaddy's current public pages instead (December 2026).
> They say Node.js apps (including Express servers) run on **some** GoDaddy Web Hosting plans, and that GoDaddy also
> sells a separate **Node.js Hosting** product, with apps running on **Node.js 22**. The plan listing for the cheapest
> "Starter" tier showed cPanel but did **not** list Node.js. So: *whether your plan can run this is something you check
> in your account*, in Step 0 below. Plans and prices change, so treat my notes as a guide and confirm in your account.

## The shape of the deployment

```
Visitors ──https──►  your domain (GoDaddy)  ──►  ONE Node server (this app)  ──►  MongoDB Atlas (database)
                                                      │   serves the website + API
                                                      ├──►  Stripe (payments, webhooks come back to the server)
                                                      └──►  Email service (SMTP)
```

Three things must exist for the app to run, and none of them can be a plain "web page" host:

1. **A place that runs Node.js 20+** (the app server).
2. **MongoDB**: use MongoDB Atlas (hosted for you). GoDaddy hosting does not provide MongoDB.
3. **HTTPS** on your domain (required for payments and secure sign-in).

---

## Step 0: Find out what your GoDaddy plan supports

1. Sign in to GoDaddy → **My Products** → **Web Hosting** → **Manage**. Note the plan's name
   (Starter, Economy, Deluxe, Ultimate, Web Hosting Plus, VPS…).
2. Inside the plan's dashboard / cPanel, look for a **Node.js** option (an "Node.js app" tool or a Node.js section).
   Also look at GoDaddy's **Node.js Hosting** product page: it lets you upload a zip or connect GitHub.
3. If you're unsure, ask GoDaddy support (24/7) these exact questions and write down the answers:

   - "Can my plan run a long-running **Node.js 20 or 22** Express server (not just static files)?"
   - "Can I set **environment variables** (secrets) for it?"
   - "Does the app have a **persistent disk**, or is it wiped on redeploy?" *(Matters for uploaded bills; see storage below.)*
   - "Can the app make **outbound connections** to MongoDB Atlas, Stripe and an SMTP email service?"
   - "Does the app have a **fixed outbound IP address**?" *(Atlas can restrict connections to known IPs.)*
   - "Can I use my **own domain** with free **HTTPS**, and are there memory/CPU limits I should know about?"

### Choose your path

| If the answers are… | Use |
|---|---|
| Yes to Node.js 20+/22, env vars, outbound connections | **Path A:** run it on GoDaddy |
| No, or support isn't sure | **Path B:** run it on another Node host, keep GoDaddy for the **domain** (recommended fallback) |
| You (or a developer) are comfortable managing a server | **Path C:** a GoDaddy VPS |

Not recommended: putting only the website files on GoDaddy cPanel and the API somewhere else. It works, but it
splits cookies across two domains, needs extra settings (`COOKIE_SAMESITE=none`, CORS) and doubles the places
things can break. One server is simpler and safer.

---

## Step 1: Accounts to create

### 1a. MongoDB Atlas (database)

1. Create an account at mongodb.com/atlas and a cluster. Pick a region close to your app server (US).
2. **Database Access** → add a database user with a strong password. Give it read/write on the `saint-pets` database.
3. **Network Access** (the *IP access list*): Atlas only accepts connections from addresses on this list.
   - Best: add your host's **fixed outbound IP** (ask the host).
   - If your host has no fixed IP, you may have to allow `0.0.0.0/0` (everyone). That is acceptable *only* with a
     long random database password, and it's a real downgrade, so prefer a host with a fixed IP.
4. **Connect** → *Drivers* → copy the connection string:
   `mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/saint-pets?retryWrites=true&w=majority`
   If the password contains special characters (`@ : / ? # %`), URL-encode them.
5. **Backups: read this.** Per MongoDB's documentation, Atlas Cloud Backup is **not available on the Free tier**
   (a paid backup add-on for Free clusters exists only as a private preview). It is the default on **M10 and larger** clusters.
   Customer, payment and membership records are your business. Either:
   - use a paid cluster (M10+) and confirm Cloud Backup is on, **or**
   - stay on Free and run the scheduled `mongodump` backup in [OPERATIONS.md](OPERATIONS.md).

   Do not go live on a Free cluster with no backup plan at all.
6. Storage note: the Free tier is small (hundreds of MB). If you keep bill photos in the database
   (`STORAGE_DRIVER=database`) a Free cluster will fill up; plan for a paid tier.

### 1b. Stripe

Follow [STRIPE.md](STRIPE.md). You need the **secret key** and the **webhook signing secret**.

### 1c. Email (so customers actually get their emails)

Any SMTP provider works: SendGrid, Mailgun, Postmark, Amazon SES, or Google Workspace. Create an account, then:

1. Add and **verify your domain** with the provider. They give you DNS records to add (SPF, DKIM, sometimes DMARC).
2. In GoDaddy: **My Products → your domain → DNS → Manage** → add those records exactly as given.
   Without them, emails from your domain are likely to land in spam.
3. Note the provider's **SMTP host, port, username, password**.
4. Choose a sender such as `Saint Pets <hello@your-domain.com>`.

---

## Step 2: Environment variables (secrets)

Set these in your host's dashboard ("Environment variables" / "Config"). **Never put them in the zip or in Git.**
Full descriptions are in `backend/.env.example`.

| Variable | Live value |
|---|---|
| `NODE_ENV` | `production` |
| `PUBLIC_SITE_URL` | `https://your-domain.com` (no trailing slash) |
| `CLIENT_URL` | the same `https://your-domain.com` |
| `MONGODB_URI` | the Atlas string from 1a |
| `JWT_SECRET` | a new random 48-byte secret (`node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`) |
| `STRIPE_SECRET_KEY` | `sk_test_…` first, `sk_live_…` at launch |
| `STRIPE_WEBHOOK_SECRET` | `whsec_…` from the webhook endpoint |
| `EMAIL_PROVIDER` | `smtp` |
| `EMAIL_FROM`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | from 1c |
| `STORAGE_DRIVER` | `database` unless you have a persistent disk (see below) |
| `PORT` | usually set by the host; leave it alone |

**The server checks these at start-up.** In production it refuses to start (and prints why) if the secret is weak or a
placeholder, the site address isn't `https://`, the database is `localhost`, or Stripe is set without its webhook secret.
Softer problems are printed as warnings.

### Where bill photos go (`STORAGE_DRIVER`)

- `database`: stored inside MongoDB. Survives redeploys on any host and is covered by your database backups.
  **Recommended unless you've confirmed a persistent disk.** Costs database storage.
- `disk`: stored on the app server's disk at `UPLOAD_DIR`. Only safe on a host with a **persistent disk**; many hosts
  wipe the disk on every deploy, which would silently lose customers' bills.

---

## Step 3: Put the app online

The project root has the standard three commands every Node host understands:

| Stage | Command |
|---|---|
| Install | `npm install` (also installs the backend's production dependencies) |
| Build | `npm run build` (builds the website) |
| Start | `npm start` |

I rehearsed exactly this on a clean copy with no leftover files: install → build → start → website, API, admin
sign-in and QR all worked.

### Path A: GoDaddy Node.js hosting

GoDaddy's documentation describes uploading a zip (or connecting GitHub), after which it detects the framework,
installs dependencies and builds. Their guidance is to **exclude `node_modules`** from what you upload.

1. Upload `saint-pets.zip` (it already excludes `node_modules`, `dist` and any `.env`), or connect the Git repo.
2. If asked for commands, use the table above. If it asks for the "start file", it is `backend/server.js`
   (or `npm start`). The server listens on the `PORT` the host provides.
3. Set the environment variables from Step 2.
4. Attach your domain and confirm HTTPS is on (GoDaddy's Node.js hosting describes automatic HTTPS).
5. Continue at Step 4.

If any step doesn't match what GoDaddy's screens say, trust their screens and support over this paragraph: I'm
describing their public documentation, not your account.

### Path B: another Node host, with GoDaddy as your domain

Any host that runs a Node.js web service from a Git repo or zip will do. Examples (verify current pricing and features
yourself): Render, Railway, Fly.io, DigitalOcean App Platform. What to look for: Node 20+, environment variables,
automatic HTTPS, custom domains, and (ideally) a fixed outbound IP for Atlas.

1. Create a **Web Service** from the repo/zip with the Install/Build/Start commands above.
2. Set the environment variables (Step 2).
3. Add your domain in the host's dashboard. It tells you which DNS records to create.
4. In GoDaddy: **My Products → your domain → DNS → Manage**. Add the records the host gave you.
   Typically a `CNAME` for `www`, and for the bare domain either the host's recommended `A`/`ALIAS` record or
   GoDaddy's domain forwarding to `www`. Remove conflicting old `A`/`CNAME` records for the same name.
5. Wait for DNS to update (minutes to a few hours). The host then issues the HTTPS certificate automatically.
6. Continue at Step 4.

### Path C: a GoDaddy VPS (you manage the server)

Outline only, *not tested here* because it needs a real server. Use a Linux VPS with Node 22, then:
install dependencies and build as above; run the app under a process manager (for example `pm2 start backend/server.js --name saint-pets`)
with the environment variables set; put **nginx** (or Caddy) in front as a reverse proxy to `localhost:PORT`; get free
HTTPS with Let's Encrypt (`certbot`); point your domain's `A` record at the server's IP; keep the OS updated and allow
only ports 80/443/22 through the firewall. The app trusts one proxy hop (`trust proxy`), which matches this layout.

---

## Alternative (advanced): website on Vercel, API on a Node host

The recommended setup above is **one server for everything**. If you still want the website on Vercel, it works, but it is
two deployments and needs extra care. Vercel can only host the **website**: the API needs a real Node server (it keeps a
database connection, runs an hourly job, receives Stripe webhooks and stores uploads), so it must live on another host
(Path A/B/C above) in addition to Vercel.

**Vercel project settings** (the project is the `frontend` folder):

| Setting | Value |
|---|---|
| Root Directory | `frontend` |
| Framework Preset | **Vite** |
| Build Command | `npm run build` |
| Output Directory | **`dist`** (not `public`) |
| Environment variable | `VITE_API_URL` = `https://api.your-domain.com/api` (set **before** building; it is baked into the build) |

`frontend/vercel.json` already sets the framework, the output directory and the page-route rewrite, so refreshing
`/join` or `/admin` doesn't give a 404.

*The error "No Output Directory named public found" means Vercel was using the "Other" preset, which looks for `public`.
Setting the preset to Vite, or the Output Directory to `dist`, fixes it.*

**API host settings for this split setup:**

| Variable | Value |
|---|---|
| `SERVE_FRONTEND` | `false` |
| `CLIENT_URL` and `PUBLIC_SITE_URL` | your website address, e.g. `https://www.your-domain.com` |
| `COOKIE_SAMESITE` | `lax` (only if both addresses share the same main domain, see below) |
| Stripe webhook URL | `https://api.your-domain.com/api/webhooks/stripe` (on the **API** host) |

**Use one custom domain for both, such as `www.your-domain.com` (Vercel) and `api.your-domain.com` (API host).**
If the website is on `something.vercel.app` and the API on a different domain, the owner's sign-in cookie becomes a
"third-party cookie", which Safari and a growing number of browsers block, so admin sign-in would silently fail.
The public site would still work; only the owner dashboard breaks.

Without a reachable API, the Vercel site loads but shows "plans unavailable" and "member count unavailable". This is
deliberate: the site never invents prices or numbers.

## Step 4: First-time setup on the live server

1. **Create the owner account and plans** (once). Easiest is from your own computer, pointed at Atlas:
   ```bash
   cd backend
   # macOS / Linux
   MONGODB_URI="mongodb+srv://…" ADMIN_EMAIL="you@your-domain.com" ADMIN_PASSWORD="a long unique password" npm run seed
   # Windows PowerShell
   $env:MONGODB_URI="mongodb+srv://…"; $env:ADMIN_EMAIL="you@your-domain.com"; $env:ADMIN_PASSWORD="a long unique password"; npm run seed
   ```
   Don't save that password in a file. Change it after first sign-in (Admin → Settings → Change your password).
2. Open `https://your-domain.com/admin` and sign in.
3. **Settings:** support phone and text numbers, support email, alert email, your website address, announcement (optional).
4. **Billing model:** choose monthly or upfront. Keep **registration closed** for now.
5. **Discounts:** create the multiple-pet discount (or leave it off).
6. Add your **logo** and **photos** (`frontend/public/brand`, `frontend/public/photos`), rebuild and redeploy.
7. Replace the placeholder **legal pages** (`frontend/src/pages/Legal.jsx`) with your real Privacy Policy, Terms and Membership Terms.

## Step 5: Connect Stripe (test first)

Follow [STRIPE.md](STRIPE.md). Use `https://your-domain.com/api/webhooks/stripe` as the webhook URL.
Run the whole test-mode checklist on the **live domain** with test keys before switching to live keys.

## Step 6: Pre-launch checklist

Tick every line before you tell the public.

**Security**
- [ ] The site loads on `https://` with a valid certificate, and `http://` redirects to it.
- [ ] `JWT_SECRET` is a fresh random value; the seed password is not stored anywhere.
- [ ] Admin sign-in works; a wrong password is refused; `/api/admin/stats` without signing in returns 401.
- [ ] The server started with **no red errors** and you've read every `[config] warning` in the log.
- [ ] You opened the site and `/admin` in Chrome with DevTools → Console open and saw no "Content Security Policy" messages (see below).

**Money**
- [ ] STRIPE.md test checklist fully ticked, on the live domain.
- [ ] Live keys and **live** webhook secret set; one real purchase made and refunded.

**Email**
- [ ] A real welcome email arrived, wasn't in spam, and showed the right Member ID.
- [ ] A vet-bill test request produced both the member confirmation and your alert email.

**Data**
- [ ] A backup exists *and you restored it once into a scratch database* (OPERATIONS.md).
- [ ] A vet-bill photo uploaded on the live site can be opened in the admin.
- [ ] `STORAGE_DRIVER` matches your hosting (persistent disk, or `database`).

**Content**
- [ ] Real phone/text numbers, real legal pages, logo and photos in place.
- [ ] The QR code (Admin → QR code) shows no warning and, when scanned with a phone, opens the Join page.

**Launch**
- [ ] Admin → Settings → "Registration is open" is on.

### About the Content-Security-Policy (CSP)

The server sends a strict CSP header that only allows the site's own scripts, styles, fonts and API calls. It is
**enforced by default**: I drove the whole site in a real Chromium browser with it enforced (homepage and 3D scene,
join and renewal flows, bill upload, every admin screen, QR and photo previews) and the browser reported **zero violations**.

Things I could not test: Safari and Firefox, and opening a **PDF** from Admin → Requests in a new tab (headless browsers
can't display PDFs). If your PDF viewer is ever blocked, use the **Save** button next to the file, and tell me. If you
add a new third-party script or embed later, it will be blocked until the policy is updated. For a quick diagnosis set
`CSP_MODE=report-only` (the browser then only logs problems in DevTools → Console); `CSP_MODE=off` disables it.

## Updating the live site later

Push the new code (or upload a new zip) and let the host rebuild. The server shuts down cleanly on each deploy
(it finishes in-flight requests and closes the database connection). Stripe retries any webhook that arrived
during the swap, so no payment is lost.

## Troubleshooting

| Symptom | Likely cause |
|---|---|
| Server won't start; log says "Configuration problems" | Read the listed lines; each one names the variable to fix |
| Site loads but every API call fails | `MONGODB_URI` wrong, or Atlas Network Access doesn't include the host's IP |
| Payment succeeds, nothing activates | Webhook URL wrong, wrong `STRIPE_WEBHOOK_SECRET` (live and test endpoints have different ones), or Stripe's "Webhooks → Recent deliveries" shows failures: it tells you why |
| No emails | `EMAIL_PROVIDER` isn't `smtp`, wrong SMTP details, or the domain's SPF/DKIM records are missing (lands in spam) |
| Bill photos vanished after a deploy | You used `STORAGE_DRIVER=disk` on a host that wipes its disk: switch to `database` |
| Can't sign in to admin on the live site | Site must be on `https://` (secure cookies); clear cookies and retry |
| Health check | `GET /api/health` (is it running) and `GET /api/health/ready` (can it reach the database): point an uptime monitor at `/ready` |
