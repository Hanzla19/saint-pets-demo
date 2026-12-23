# Business rules, assumptions and open decisions

Everything below is what the software actually does. Nothing was invented beyond your brief. Where the brief was
silent, the behaviour is **configurable** and listed under "Decisions needed".

## Rules the system enforces

| Rule | Where |
|---|---|
| Base price is **$39.99 per month** on every plan | Plans (Admin → Settings → Plans and pricing) |
| Plans last **3, 6 or 12 months**; full-term totals are $119.97 / $239.94 / $479.88 per pet | Calculated from the monthly price |
| A membership becomes **active only after verified payment** (signed Stripe webhook), or by an owner's manual, reasoned, audited change | Payment code, Admin → Memberships |
| Member IDs look like `SP-K7M2Q-9XWBD`: random, unguessable, confusable letters (0/O/1/I/L) excluded | Created when the member record is created; shown to the customer only after payment is confirmed |
| The **500-member counter** counts only active, unexpired memberships. Pending, failed, abandoned, expired, cancelled, refunded never count | Default: unique owners. Switch to "every paid membership" in Settings |
| The goal number (500) is editable | Admin → Settings → Member goal |
| Multiple-pet discount is calculated by the server and shown before checkout | Admin → Discounts. **Ships disabled with no amount** |
| Only **one discount** can be active at a time | Turning one on turns the others off |
| Members can ask for help only if the pet is in a **currently active** membership | Vet-bill form |
| After a request is **approved or completed**, the membership can't be used again for **30 days** (configurable). Rejecting a request frees it again | Admin → Settings → "Days before a member can use their membership again" |
| "Up to **95%**" of an eligible bill, "no stated price limit": shown on the site as *up to* and *subject to membership terms and approval*, never as a guarantee. **No cap is placed on bill amounts** | Admin → Settings (percentage shown on the site) |
| Submitting a request **never** marks a bill paid. Emails and pages say so | Vet-bill flow |
| Customers do **not** have accounts. Members identify themselves with Member ID + owner name + pet name | Vet-bill form |
| Only the owner can sign in. There is **no public admin sign-up** | Created once by `npm run seed` |
| Expired memberships are marked expired hourly; the counter ignores them even before that runs | Server job |
| Renewal reminders are emailed **14 days** before a term ends (configurable, 0 = off), once per membership | Admin → Settings |
| Renewing while still covered **extends**: the new term starts when the current one ends | Renewal links |
| Monthly plans bill exactly N times for an N-month plan | Subscription end date is set at first payment |
| Every sensitive admin action is recorded in the **audit log** (who, what, before/after, why) | Admin → Audit log |

## Assumptions I made (please confirm or correct)

1. **The $39.99/month is charged per pet.** A 2-pet household on the 3-month plan pays 2 × $119.97 before discount. If it should be a flat price per household, tell me: it is a small change in one function.
2. **The multiple-pet discount applies per month**, either as a percentage or fixed dollars, to *additional pets* or *every pet*, starting from a minimum pet count (default 2). You choose all of it.
3. **"Use again after 30 days" starts counting from the approval date** of the last request, not from the date the vet visit happened.
4. **A member's identity for vet-bill requests** is Member ID + owner name + pet name. This is a deliberate balance: Member IDs are unguessable and the endpoint is rate-limited, and the extra name check stops someone who merely saw an ID.
5. **Early renewal does not carry over a discount unless it is currently active.** Renewals use today's prices and today's discount.
6. **"Renew" keeps the same pets** (customers can drop some). Adding a new pet at renewal isn't supported yet: they'd register a new membership.
7. **The goal counts "unique owners"** by default (your brief's stated default).

## Decisions needed from you

| # | Decision | Why it matters | Where it's set |
|---|---|---|---|
| 1 | **Monthly subscription or full amount upfront?** | Registration stays closed until you choose | Admin → Settings → Billing |
| 2 | **Multiple-pet discount:** type, amount, minimum pets, who it applies to | Ships disabled so nothing is promised | Admin → Discounts |
| 3 | **Is the price per pet or per household?** (assumption 1) | Changes what customers are charged | Ask me |
| 4 | **Support phone and text numbers** | Call/text buttons stay switched off until set | Admin → Settings |
| 5 | **Legal text:** Privacy Policy, Terms and Conditions, Membership Terms | The pages say "will be published before launch" and don't invent policy. Have a lawyer write these; the membership terms must match the 95% / 30-day promises | `frontend/src/pages/Legal.jsx` |
| 6 | **What happens at the end of a monthly plan?** Currently the subscription stops after N payments and the customer is reminded to renew. Auto-renew is not built | Business choice | Ask me |
| 7 | **Refund policy** for customers | Refunds are done by you in Stripe; the system reacts | Your policy |
| 8 | **Data retention / deletion.** There is no "delete member" button (the audit trail matters). Deletion on request would be done directly in the database | Privacy law (e.g. California) may require a process | See OPERATIONS.md |
| 9 | **Email sender address and domain** | Needed for emails to land in inboxes (see DEPLOYMENT.md) | `EMAIL_FROM`, DNS |
| 10 | **Logo, photography** | Placeholders until supplied | `frontend/public/` |
| 11 | **Where bill photos are kept** and for how long | Customer documents are sensitive | `STORAGE_DRIVER`, OPERATIONS.md |
