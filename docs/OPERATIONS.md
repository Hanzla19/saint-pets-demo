# Running Saint Pets day to day

## Your routine

| How often | What |
|---|---|
| Every day | Admin → **Requests**. New vet bills wait here (you also get an alert email). The dashboard's "Open requests" card shows how many need you. |
| Weekly | Admin → **Memberships** → "Expiring in 30 days" to see who's coming up. Reminder emails go out automatically; you can also send someone a payment link. |
| Weekly | Glance at Admin → **Payments** for anything *failed* or flagged with an orange note. |
| Monthly | Stripe dashboard: payouts, disputes, failed subscription payments. |
| Monthly | Check that a recent backup exists (below). |
| After any change to prices, billing or discounts | Make one test registration (Stripe test mode on a staging copy, or a small real one you refund). |

Admin → **Audit log** is a permanent record of who changed what and why. Look there first if something looks wrong.

## Backups

Your records (members, pets, payments, requests, and the bill photos if `STORAGE_DRIVER=database`) live in MongoDB.
**If the database is lost and there is no backup, those records are gone.** Stripe keeps its own payment history,
but not your members, pets or requests.

### Option 1: Atlas Cloud Backup (recommended)

On a **paid cluster (M10 or larger)**, Atlas Cloud Backup is on by default: scheduled snapshots with a retention policy you
can set. Confirm in Atlas → your cluster → **Backup**. (Per MongoDB's documentation it is not available on Free
clusters; a paid backup add-on for Free clusters exists only as a private preview.)

### Option 2: scheduled `mongodump` (works on any cluster, including Free)

Install the [MongoDB Database Tools](https://www.mongodb.com/docs/database-tools/) on an always-on computer or server,
then run (macOS/Linux):

```bash
mongodump --uri="mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/saint-pets" --gzip --archive="saint-pets-$(date +%F).gz"
```

Schedule it daily (for example with `cron`: `0 3 * * * /path/to/backup.sh`) and **copy the files off that machine**
(a second location or cloud storage). Keep at least 14 daily copies. A backup on the same machine as the database
doesn't protect you from a lost machine. Treat these files as **sensitive**: they contain customer personal data.
Encrypt them or store them somewhere access-controlled.

### Restore drill (do this once before launch, and every few months)

A backup you've never restored is a hope, not a backup.

```bash
# restore into a SCRATCH database, never over live data
mongorestore --uri="mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net" --gzip --archive="saint-pets-2027-01-05.gz" --nsFrom="saint-pets.*" --nsTo="restore-test.*"
```

Then point a local copy of the app's `MONGODB_URI` at `restore-test` and confirm members, payments and requests are there.
Delete the scratch database afterwards.

### Bill photos

- `STORAGE_DRIVER=database`: included in the database backup. Nothing extra to do.
- `STORAGE_DRIVER=disk`: back up the `UPLOAD_DIR` folder too (and make sure it is on a persistent disk).

## Monitoring

- Point a free uptime monitor (UptimeRobot, Better Stack, etc.) at `https://your-domain.com/api/health/ready`.
  It returns `200` only when the server **and the database** are reachable, and `503` otherwise.
- Stripe dashboard → Developers → **Webhooks**: if deliveries show failures, payments aren't being confirmed. Fix quickly;
  Stripe retries for a few days, and the app handles retries safely.
- Read your host's logs after each deploy. The server prints a clear line for every configuration warning.

## Security care

- **Admin password:** long and unique. Change it in Admin → Settings → Change your password.
- **Forgot it, or locked out?** On the server (or your computer pointed at the live database):
  ```bash
  ADMIN_EMAIL=you@your-domain.com NEW_ADMIN_PASSWORD='a new long password' npm --prefix backend run reset-admin
  ```
  This is recorded in the audit log. After 5 wrong passwords the account locks for 15 minutes by itself.
- **Rotating secrets:** changing `JWT_SECRET` signs the admin out *and invalidates every renewal link already
  emailed* (customers then need a fresh link: Admin → Memberships → Link). Do it if you suspect the secret leaked;
  otherwise leave it. Rotating Stripe keys: create the new key, update the server, then delete the old key.
- **Who has access:** the hosting account, MongoDB Atlas, Stripe, the domain, and the email provider are all keys to the
  business. Use unique passwords and turn on **two-factor authentication** on every one of them.
- **Keep dependencies current:** every few months run `npm audit` in `backend` and `frontend`, update, run `npm test`, redeploy.
- **Customer files:** bill photos can contain personal details. They're only reachable by a signed-in admin.
  Never share the database or the backup files.

## Personal data requests (privacy)

The system stores: owner name, email, phone, address, pets, memberships, payment records (never card numbers), vet-bill
requests and photos. If someone asks you to delete their data, **laws such as California's apply, and financial records
may have to be kept**: ask your lawyer or accountant what you must keep and for how long. There is deliberately no
"delete member" button (it would also erase evidence you may need). Deleting or anonymising a person's records is
done directly in MongoDB; if you want a safe, audited tool for it, ask me to build one once you know your retention rules.

## Known limits

- No automatic renewal after a plan's term ends. The customer is reminded and renews with one link.
- Disputes/chargebacks are handled in Stripe, not in the app.
- Customers can't change their own details; the owner edits them (Admin → Members).
- Bill-photo checks verify the *file type*, not the *picture content*: a corrupt "image" could be stored, but only you can ever open it.
- Emails are sent with the first attempt only; if your email provider is down at that moment, a customer's email can be missed
  (renewal reminders are the exception: they retry on the next hourly run).
