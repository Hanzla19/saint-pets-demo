# Stripe: payments

Saint Pets uses **Stripe Checkout**. Customers pay on Stripe's own page. Card numbers never reach your server,
your database or your logs. Money is paid out to the **US bank account you connect inside Stripe's dashboard**.
Never send bank details to anyone, including to this app: Stripe asks for them directly, during its own
account activation.

## How a payment flows

1. Customer registers → the server works out the price itself (the browser cannot change it) and creates a Stripe Checkout Session.
2. Customer pays on Stripe.
3. **Stripe tells the server by webhook.** The server checks Stripe's cryptographic signature. Only then is the
   membership activated, the Member ID issued, the counter updated and the welcome email sent.
4. The success page shows the Member ID only after the server has confirmed the payment. It never trusts what the browser says.

If a webhook is delayed, the success page asks Stripe directly (server to server) before giving up.

## Part 1: Test mode (do this first, risk-free)

1. Create a Stripe account at stripe.com. Stay in **Test mode** (toggle in the dashboard).
2. Dashboard → Developers → API keys → copy the **Secret key** (`sk_test_...`) into `STRIPE_SECRET_KEY`.
3. Install the [Stripe CLI](https://docs.stripe.com/stripe-cli), run `stripe login`, then:
   ```bash
   stripe listen --forward-to localhost:5000/api/webhooks/stripe
   ```
   Copy the `whsec_...` it prints into `STRIPE_WEBHOOK_SECRET`. Restart the API.
4. In Admin → Settings choose the **billing model** and switch registration on.

### Test cards

| Card number | Result |
|---|---|
| `4242 4242 4242 4242` | Payment succeeds |
| `4000 0000 0000 9995` | Declined (insufficient funds) |
| `4000 0025 0000 3155` | Asks for extra authentication (3-D Secure) |

Use any future expiry, any 3-digit CVC, any ZIP.

### Verification checklist (please tick every line)

Automated tests already prove the server logic with Stripe simulated. This list is the part only a real Stripe account can prove.

- [ ] Pay with `4242…` → the success page shows a Member ID; the Admin dashboard shows the member, an active membership and a succeeded payment; the member counter goes up by one.
- [ ] The welcome email arrives (needs email configured) and shows the same Member ID.
- [ ] Pay with the declined card → no membership, counter unchanged, the customer stays on Stripe's page.
- [ ] Close the Checkout tab without paying → the member appears as **pending**, is **not** counted.
- [ ] Pay with a 2-pet registration → the amount on Stripe equals the amount shown before checkout, discount included.
- [ ] **Upfront model:** one payment for the whole term. **Monthly model:** one payment now; in the Stripe dashboard the subscription has a scheduled cancellation date about N months after the first payment (N = plan length).
- [ ] Monthly model: Stripe dashboard → advance the test clock or trigger a renewal → a "recurring" payment appears in Admin → Payments, and a receipt email is sent.
- [ ] Refund the payment from the Stripe dashboard → Admin shows it as refunded, the membership becomes "refunded", the counter drops. For a monthly subscription also confirm the subscription is cancelled.
- [ ] `stripe events resend` (or the dashboard's "resend") of a completed payment → nothing is counted twice.

## Part 2: Going live

Do not start until Part 1 is fully ticked and the site is deployed on its real https address ([DEPLOYMENT.md](DEPLOYMENT.md)).

1. **Activate your Stripe account.** Dashboard → "Activate payments". Stripe asks for your business details and the
   **US bank account for payouts**. Enter these only on Stripe's own pages.
2. Switch the dashboard to **Live mode**. Developers → API keys → copy the live secret key (`sk_live_...`).
3. Developers → **Webhooks → Add endpoint**:
   - **Endpoint URL:** `https://YOUR-DOMAIN/api/webhooks/stripe`
   - **Events to send** (exactly these nine):
     `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`,
     `checkout.session.expired`, `payment_intent.payment_failed`, `invoice.paid`, `invoice.payment_failed`,
     `charge.refunded`, `customer.subscription.deleted`
   - Copy the endpoint's **Signing secret** (`whsec_...`).
4. On your host set `STRIPE_SECRET_KEY` (live) and `STRIPE_WEBHOOK_SECRET` (the live endpoint's secret; it is *different* from the test/CLI one). Redeploy.
5. Make one real purchase with your own card on the cheapest plan, confirm it end to end, then **refund yourself** from the Stripe dashboard and confirm the system reacts.
6. Open registration to the public in Admin → Settings.

The server refuses to start in production if `STRIPE_SECRET_KEY` is set without `STRIPE_WEBHOOK_SECRET`:
without it no payment could ever be confirmed.

## What is and isn't handled

Handled automatically: success, declines on first payment (customer sees it on Stripe), expired checkouts, async payment failures,
monthly renewals, failed renewals (membership goes **past due**, customer is emailed once), refunds (full and partial),
subscriptions cancelled early, duplicate and re-delivered webhooks.

**Not automated (you handle these in the Stripe dashboard):**

- **Disputes / chargebacks.** Stripe emails you; respond in the dashboard. The app will not mark the membership as disputed. If you decide to end that membership, use Admin → Memberships → Change status → Cancelled (this also cancels the subscription).
- **Updating a customer's card for a failed monthly payment.** The failure email tells them to contact your team. Stripe's dashboard can send them an update link, or they can be given a new payment link from Admin.
- **Tax.** No sales tax is calculated. Ask your accountant whether pet memberships are taxable in California.
- **Stripe fees** are not shown anywhere; your payouts are net of fees.

## Safety rules built in

- The browser never sends a price; the server always recalculates.
- Webhook signatures are verified on the raw request body. A forged "paid" message is rejected.
- Every payment-state change is atomic and idempotent, so Stripe's automatic retries are harmless.
- Unique database indexes on Stripe IDs are a second barrier against double-processing.
- Secret keys exist only in server environment variables, never in the website code.
