# Acceptance: proof, and what's still open

The brief's final test is an 18-step workflow. `backend/tests/e2e.acceptance.test.js` walks it end to end over real HTTP
(the real server, database, signed webhook verification, file storage and QR code; only Stripe's network call and the mail
transport are simulated). Run it with `npm --prefix backend test`.

## The 18 steps

| # | Acceptance step | Proof |
|---|---|---|
| 1 | A visitor opens the website | e2e test 1 (serves the built site and every page route) |
| 2 | They understand the benefits and how it works | Content built to your copy; frontend tests check the 7 steps, 3 plans and the "up to 95%, subject to terms" wording. **Visual quality: needs your eyes (below)** |
| 3 | They select a 3, 6 or 12-month membership | Frontend join-flow test; plans from the API |
| 4 | They register their information | Join flow + server validation tests |
| 5 | They add one or more pets | Join flow (add/remove pets), e2e test 4 |
| 6 | Correct price and discount are calculated | Pricing unit tests; e2e: 2 pets, 10% additional-pet discount → $227.94 |
| 7 | They pay through Stripe test mode | Checkout Session creation tested with Stripe simulated. **Real Stripe test payment: needs your keys (STRIPE.md checklist)** |
| 8 | The backend verifies the payment | e2e test 5: forged webhook rejected, signed webhook accepted |
| 9 | Membership activates per the billing rules | e2e test 5; renewal tests (upfront and monthly) |
| 10 | A unique Member ID is generated | Member-ID tests (20,000 draws, no collisions, unambiguous alphabet); e2e |
| 11 | Member and pet data stored in MongoDB | e2e test 6 (reads them back through the admin API) |
| 12 | The 500 counter updates correctly | e2e: 0 → 1 after payment; unpaid/forged/duplicate/refunded never counted |
| 13 | The admin logs in securely | e2e test 3; cookie flags (HttpOnly, Secure, SameSite) tested in production mode |
| 14 | The admin sees and manages the new member | e2e test 6; admin tests (search, edit, status, export) |
| 15 | The admin views payments and membership details | e2e test 6; admin payment tests |
| 16 | The member submits a vet bill with photos and clinic info | e2e test 7; upload-safety tests |
| 17 | The admin reviews and manages the request | e2e test 8: photo opened, status workflow, emails, 30-day rule |
| 18 | The QR code opens the correct registration page | e2e test 9: the PNG is decoded and equals `https://…/join?src=qr` |

Also proven: refunds remove a member from the count (e2e last test); the server refuses unsafe production settings;
SIGTERM shuts down cleanly; path traversal and hidden files aren't reachable; rate limits work.

## Deliverables from the brief

| Brief item | Status |
|---|---|
| Responsive public website with all sections | Built and **checked in a real browser** at desktop, tablet and phone widths. Real phones and Safari: yours to check |
| Three plans, multi-pet discount, registration, Member IDs | Built and tested. Discount **amount waits on you** |
| Stripe payments + verified webhooks, monthly and upfront | Built and tested with Stripe simulated. **Real-Stripe run: yours to do** |
| Live 500-member counter, configurable target | Built and tested |
| QR generation and download (PNG and SVG) | Built and tested (decodes correctly) |
| Private admin: members, pets, memberships, payments, discounts, requests, settings | Built and tested |
| Vet assistance requests with uploads and notes | Built and tested |
| Email notifications (all kinds listed in the brief) | Built and tested with a capturing transport. **Real delivery: yours to confirm** |
| MongoDB models, indexes, validation | Built; 12 models |
| REST API and security (bcrypt, JWT cookie, Helmet, rate limits, CORS, sanitising, audit log) | Built and tested |
| Deployment configuration and docs | Done; clean-host install/build/start rehearsed. **Your real host: not testable by me** |

## Verified in a real browser (Chromium, headless, with software WebGL)

I got a real browser working and drove the production build of the site with the security policy **enforced**.
Scripts are in `browser-checks/` so you can re-run them (`browser-checks/README.md`).

- Homepage on desktop, tablet and phone: all sections render; both fonts load; no sideways scrolling.
- **The 3D hero renders** (WebGL) on phone, tablet and desktop, and **both pets' heads follow the pointer**.
  Low-power devices get the flat illustration instead (checked).
- Mobile menu opens, links scroll to the right place, the menu closes with the X button.
- FAQ, plan selection, the 4-step join flow with the exact discounted price from the server, and a clear message when payment isn't available.
- Vet-bill form with a **real photo upload**, then the owner signing in, opening the request, **seeing the uploaded photo**, changing its status (rejection correctly demands a reason).
- QR image loads at 1024 px; member search by pet name; CSV export; renewal page; payment-confirmed page showing the Member ID.
- **Accessibility audit (axe-core, WCAG 2.0/2.1 A + AA + best practices): zero violations on all 18 public and admin pages.**
- **Zero console errors and zero Content-Security-Policy violations** across all of the above.
- No sideways scrolling on any of 15 pages at phone width (390 px).

Problems this real-browser pass found and I fixed (none were visible to the automated unit tests):
the dog's tongue rendered as a giant pink stripe; the platform's gold rim was a thick plate; the cat's tail was clipped;
hero chips were unreadable over light backgrounds; the mobile menu had **no visible way to close**; the menu links
scrolled 80 px too far; unreadable grey text (contrast) in 20+ places; the admin dashboard overflowed sideways on phones;
tables weren't keyboard-scrollable; and, found on the server side, **deliberate customer-facing errors were being replaced
by "Internal server error" in production**. I also removed an invented claim ("open on holidays") from the support card.

## Still NOT verified (please do these)

1. **Other browsers and real devices.** Only Chromium was available. Please look at the site in **Safari (iPhone)**, Firefox and
   an Android phone. In particular the 3D scene's smoothness on real phones: my test used a software renderer (a few
   frames per second), which says nothing about a real GPU. Opening a **PDF** from Admin → Requests also needs a real browser.
2. **A real Stripe test-mode payment**, using the checklist in [STRIPE.md](STRIPE.md).
3. **Real email delivery**: a welcome email, a request alert, a reminder.
4. **The backend tests against real MongoDB** (I used FerretDB, a compatible server): `TEST_MONGODB_URI=… npm --prefix backend test`.
5. **A production dry run on your host with Atlas** and the pre-launch checklist in [DEPLOYMENT.md](DEPLOYMENT.md).
6. **Screen-reader use.** The automated audit is clean, but it can't judge whether the experience makes sense when read aloud.
7. **Design taste.** Photos, logo and final copy are yours to judge; the placeholders are clearly marked.

## Test inventory

Backend: pricing, dates, Member IDs, config safety, API validation and auth, Stripe webhooks and idempotency, renewals,
reminders, emails, assistance requests and uploads, admin dashboard, QR, storage drivers, production serving, password
recovery, full acceptance workflow. Frontend: every public screen, the whole admin area, and the 3D scene graph.
I also broke key protections on purpose (file-type check, redelivery guard, renewal-pet safety, rejection reasons, webhook
secret requirement, page routing) to confirm each test really fails when its protection is removed.
