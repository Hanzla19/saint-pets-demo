# Saint Pets

A pet-care membership platform for Saint Pets (San Diego, California): a premium public website with a live
"first 500 members" counter, online sign-up and payment through Stripe, a private owner dashboard, and a
secure way for members to send in vet bills.

**Slogan:** ALL ANIMALS WELCOME!

## What it does

| For visitors and members | For the owner (private dashboard) |
|---|---|
| Interactive 3D homepage, How It Works, plans, FAQ | Sign-in, dashboard with the member-goal progress |
| Pick a 3, 6 or 12-month plan, register one or many pets | Members, pets, memberships, payments (all searchable) |
| Automatic multiple-pet discount, price shown before paying | CSV export of members |
| Pay on Stripe's secure page (card details never touch us) | Vet-bill request queue with photos, notes, decisions |
| Member ID by email and on screen | Discounts, plan prices, billing model, contact details |
| Submit a vet bill with photos or PDFs | QR code (PNG / SVG) for the registration page |
| Renew from a secure link (emailed, or sent by you) | Shareable payment links, audit log, password change |

## How it is built

```
saint-pets/
├── backend/    Node.js + Express + MongoDB (Mongoose). REST API, Stripe webhooks, emails, file storage.
├── frontend/   React + Vite + Tailwind. Public website, 3D hero (three.js), admin dashboard at /admin.
├── docs/       Guides (below).
├── browser-checks/   Real-browser journey, accessibility audit and screenshot scripts.
└── package.json   Root scripts so any host can run: npm install, npm run build, npm start
```

In production **one Node server** does everything: it answers the API and also serves the built website,
so there is a single address, a single deployment, and no cross-domain cookie problems.

## Quick start (on your computer)

Prerequisites: Node.js 20 or newer, and MongoDB (local, or a free MongoDB Atlas cluster).

```bash
npm run setup                          # installs backend and frontend
cp backend/.env.example backend/.env   # then fill in MONGODB_URI and JWT_SECRET
cd backend && npm run seed && cd ..    # creates the owner account, the 3 plans, default settings
npm run dev:api                        # terminal 1: API on http://localhost:5000
npm run dev:web                        # terminal 2: website on http://localhost:5173  (admin: /admin)
```

Full details: **[docs/LOCAL_SETUP.md](docs/LOCAL_SETUP.md)**.

## Guides

| Guide | Read it when |
|---|---|
| [LOCAL_SETUP.md](docs/LOCAL_SETUP.md) | Running and testing on your computer |
| [FAST_PATH.md](docs/FAST_PATH.md) | **Start here to go online:** zip → GitHub → Atlas → Render → Stripe test, step by step |
| [STRIPE.md](docs/STRIPE.md) | Connecting payments: test mode first, then live |
| [DEPLOYMENT.md](docs/DEPLOYMENT.md) | Putting it online with your GoDaddy domain (hosting options, MongoDB Atlas, email, HTTPS) |
| [OPERATIONS.md](docs/OPERATIONS.md) | Running it day to day: backups, monitoring, security, updates |
| [BUSINESS_RULES.md](docs/BUSINESS_RULES.md) | Every rule the system enforces, every assumption I made, and the decisions still open |
| [ACCEPTANCE.md](docs/ACCEPTANCE.md) | Proof for each acceptance criterion, and what still needs real accounts or a browser |

## Tests

```bash
npm test          # backend + frontend
```

The backend suite needs a MongoDB to talk to (set `TEST_MONGODB_URI`, or run one on `localhost:27017`).
Without a database, the database tests are *skipped* (reported as skipped, never as passed).
`backend/tests/e2e.acceptance.test.js` walks the whole 18-step acceptance workflow from the brief.

## Status at a glance

Built and automatically tested: everything listed above.

Checked in a real browser (Chromium): the whole public site including the 3D scene, the join and vet-bill flows, and every
admin screen: zero accessibility violations, zero console errors, security policy enforced. Re-run them from `browser-checks/`.

**Not yet proven, because it needs things only you can supply** (details in [ACCEPTANCE.md](docs/ACCEPTANCE.md)):
a real Stripe test-mode payment, real email delivery, a real MongoDB Atlas run, and a look at the site in Safari and on
real phones. These are listed as checklists, not claimed as done.

**Waiting on you** (placeholders until supplied): support phone and text numbers, your logo and photography,
privacy / terms / membership-terms text, the multi-pet discount amount, the billing model (monthly or upfront),
and an email provider. See [BUSINESS_RULES.md](docs/BUSINESS_RULES.md).
