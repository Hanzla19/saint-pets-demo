import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiError } from '../../services/api';
import { adminApi } from '../adminApi';
import { Btn, Card, ErrorNote, Field, PageHeader, useAsync, useToast } from '../ui';

const SETTING_KEYS = ['businessName', 'businessDescription', 'businessAddress', 'supportEmail', 'supportPhone', 'smsNumber', 'siteUrl', 'announcement', 'notifyEmail'];

function Section({ title, hint, children }) {
  return <Card className="mb-6"><h2 className="text-xl font-semibold">{title}</h2>{hint && <p className="mb-4 mt-1 max-w-2xl text-sm text-charcoal/70">{hint}</p>}<div className="mt-4">{children}</div></Card>;
}

function PlanRow({ plan, onSaved }) {
  const toast = useToast();
  const [price, setPrice] = useState((plan.monthlyPriceCents / 100).toFixed(2));
  const [features, setFeatures] = useState((plan.features || []).join('\n'));
  const [active, setActive] = useState(plan.active);
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const save = async () => {
    const n = Number(price);
    if (Number.isNaN(n) || n <= 0) { setErr('Enter a price above $0.'); return; }
    setBusy(true); setErr('');
    try { await adminApi.updatePlan(plan._id, { monthlyPriceCents: Math.round(n * 100), features: features.split('\n').map((s) => s.trim()).filter(Boolean), active }); toast(`${plan.name} saved`); onSaved(); }
    catch (e) { setErr(apiError(e).message); } finally { setBusy(false); }
  };
  return (
    <div className="grid gap-4 rounded-2xl border border-forest/15 p-4 md:grid-cols-12">
      <div className="md:col-span-3"><p className="font-semibold">{plan.name}</p><p className="text-sm text-charcoal/75">{plan.durationMonths} months</p><label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-forest" checked={active} onChange={(e) => setActive(e.target.checked)} />Shown on the website</label></div>
      <div className="md:col-span-3"><Field id={`price-${plan.key}`} label="Monthly price (USD)" error={err}><input id={`price-${plan.key}`} inputMode="decimal" className="input" value={price} onChange={(e) => setPrice(e.target.value)} /></Field></div>
      <div className="md:col-span-4"><Field id={`feat-${plan.key}`} label="Benefits (one per line)"><textarea id={`feat-${plan.key}`} rows={4} className="input" value={features} onChange={(e) => setFeatures(e.target.value)} /></Field></div>
      <div className="flex items-end md:col-span-2"><Btn onClick={save} disabled={busy} className="w-full">{busy ? 'Saving…' : 'Save plan'}</Btn></div>
    </div>
  );
}

function PasswordForm() {
  const toast = useToast();
  const [f, setF] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const submit = async (e) => {
    e.preventDefault(); setErr('');
    if (f.newPassword.length < 12) { setErr('Use at least 12 characters.'); return; }
    if (f.newPassword !== f.confirm) { setErr('The new passwords don\u2019t match.'); return; }
    setBusy(true);
    try { await adminApi.changePassword({ currentPassword: f.currentPassword, newPassword: f.newPassword }); toast('Password changed'); setF({ currentPassword: '', newPassword: '', confirm: '' }); }
    catch (e2) { setErr(apiError(e2).message); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit} noValidate className="grid max-w-xl gap-4">
      {err && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-900">{err}</p>}
      <Field id="pw-cur" label="Current password"><input id="pw-cur" type="password" autoComplete="current-password" className="input" value={f.currentPassword} onChange={set('currentPassword')} /></Field>
      <Field id="pw-new" label="New password" hint="At least 12 characters."><input id="pw-new" type="password" autoComplete="new-password" className="input" value={f.newPassword} onChange={set('newPassword')} /></Field>
      <Field id="pw-conf" label="Confirm new password"><input id="pw-conf" type="password" autoComplete="new-password" className="input" value={f.confirm} onChange={set('confirm')} /></Field>
      <div><Btn type="submit" disabled={busy}>{busy ? 'Changing…' : 'Change password'}</Btn></div>
    </form>
  );
}

export default function Settings() {
  const toast = useToast();
  const s = useAsync(adminApi.settings, []);
  const plans = useAsync(adminApi.plans, []);
  const [f, setF] = useState(null); const [errors, setErrors] = useState({}); const [busy, setBusy] = useState(false);

  useEffect(() => { if (s.data) setF({ ...Object.fromEntries(SETTING_KEYS.map((k) => [k, s.data[k] || ''])), membershipTarget: String(s.data.membershipTarget), countMode: s.data.countMode, billingModel: s.data.billingModel || '', liveCheckoutEnabled: Boolean(s.data.liveCheckoutEnabled), reuseWaitDays: String(s.data.reuseWaitDays), expiryReminderDays: String(s.data.expiryReminderDays ?? 14), assistancePercent: String(s.data.assistancePercent) }); }, [s.data]);
  if (!f) return <><PageHeader title="Settings" /><ErrorNote message={s.error} onRetry={s.reload} />{s.loading && <p role="status">Loading…</p>}</>;
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  const save = async (e) => {
    e.preventDefault();
    const er = {};
    const target = Number(f.membershipTarget); if (!Number.isInteger(target) || target < 1) er.membershipTarget = 'Enter a whole number of 1 or more.';
    const days = Number(f.reuseWaitDays); if (!Number.isInteger(days) || days < 0) er.reuseWaitDays = 'Enter a whole number of days.';
    const rem = Number(f.expiryReminderDays); if (!Number.isInteger(rem) || rem < 0 || rem > 90) er.expiryReminderDays = 'Enter 0 to 90 days (0 turns reminders off).';
    const pct = Number(f.assistancePercent); if (Number.isNaN(pct) || pct < 0 || pct > 100) er.assistancePercent = 'Enter a number from 0 to 100.';
    if (f.liveCheckoutEnabled && !f.billingModel) er.billingModel = 'Choose a billing model before opening registration.';
    setErrors(er); if (Object.keys(er).length) return;
    setBusy(true);
    try {
      await adminApi.updateSettings({ ...Object.fromEntries(SETTING_KEYS.map((k) => [k, f[k]])), membershipTarget: target, countMode: f.countMode, billingModel: f.billingModel || null, liveCheckoutEnabled: f.liveCheckoutEnabled, reuseWaitDays: days, expiryReminderDays: rem, assistancePercent: pct });
      toast('Settings saved'); s.reload();
    } catch (err) { const { message, fields } = apiError(err); setErrors({ form: message, ...fields }); } finally { setBusy(false); }
  };

  return (
    <>
      <PageHeader title="Settings" subtitle="Everything customers see, and the rules behind your membership." />
      <form onSubmit={save} noValidate>
        {errors.form && <p role="alert" className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-900">{errors.form}</p>}
        <Section title="Business information">
          <div className="grid gap-4 md:grid-cols-2">
            <Field id="s-name" label="Business name"><input id="s-name" className="input" value={f.businessName} onChange={set('businessName')} /></Field>
            <Field id="s-email" label="Support email" error={errors.supportEmail}><input id="s-email" type="email" className="input" value={f.supportEmail} onChange={set('supportEmail')} /></Field>
            <div className="md:col-span-2"><Field id="s-addr" label="Business address"><input id="s-addr" className="input" value={f.businessAddress} onChange={set('businessAddress')} /></Field></div>
            <div className="md:col-span-2"><Field id="s-desc" label="Short description (shown in the footer)"><textarea id="s-desc" rows={3} className="input" value={f.businessDescription} onChange={set('businessDescription')} /></Field></div>
          </div>
        </Section>
        <Section title="24/7 support numbers" hint="Until you add these, the call and text buttons on the website stay switched off.">
          <div className="grid gap-4 md:grid-cols-2">
            <Field id="s-phone" label="Support phone"><input id="s-phone" type="tel" className="input" value={f.supportPhone} onChange={set('supportPhone')} /></Field>
            <Field id="s-sms" label="Text (SMS) number" hint="Leave blank to use the support phone."><input id="s-sms" type="tel" className="input" value={f.smsNumber} onChange={set('smsNumber')} /></Field>
          </div>
        </Section>
        <Section title="Email alerts" hint="Where we tell you a member has submitted a vet bill. Customer emails are sent from the address set up on the server.">
          <Field id="s-notify" label="Send new-request alerts to" error={errors.notifyEmail} hint="If blank, alerts go to your support email."><input id="s-notify" type="email" className="input" value={f.notifyEmail} onChange={set('notifyEmail')} /></Field>
        </Section>
        <Section title="Website" hint="Your real website address is used for the QR code and for the page customers return to after paying.">
          <div className="grid gap-4">
            <Field id="s-url" label="Website address" error={errors.siteUrl} hint="For example https://www.yourdomain.com"><input id="s-url" className="input" placeholder="https://" value={f.siteUrl} onChange={set('siteUrl')} /></Field>
            <Field id="s-ann" label="Announcement banner (optional)" hint="Shown at the top of the homepage. Leave blank for none."><input id="s-ann" className="input" maxLength={300} value={f.announcement} onChange={set('announcement')} /></Field>
          </div>
        </Section>
        <Section title="Membership rules">
          <div className="grid gap-4 md:grid-cols-2">
            <Field id="s-target" label="Member goal" error={errors.membershipTarget}><input id="s-target" inputMode="numeric" className="input" value={f.membershipTarget} onChange={set('membershipTarget')} /></Field>
            <Field id="s-count" label="What counts toward the goal"><select id="s-count" className="input" value={f.countMode} onChange={set('countMode')}><option value="unique_owners">Unique owners with an active membership</option><option value="paid_memberships">Every paid, active membership</option></select></Field>
            <Field id="s-days" label="Days before a member can use their membership again" error={errors.reuseWaitDays}><input id="s-days" inputMode="numeric" className="input" value={f.reuseWaitDays} onChange={set('reuseWaitDays')} /></Field>
            <Field id="s-rem" label="Send renewal reminders this many days before a membership ends" error={errors.expiryReminderDays} hint="0 turns reminders off."><input id="s-rem" inputMode="numeric" className="input" value={f.expiryReminderDays} onChange={set('expiryReminderDays')} /></Field>
            <Field id="s-pct" label="Share of an eligible bill handled (up to %)" error={errors.assistancePercent}><input id="s-pct" inputMode="decimal" className="input" value={f.assistancePercent} onChange={set('assistancePercent')} /></Field>
          </div>
        </Section>
        <Section title="Billing and registration" hint="Choose how customers pay, then open registration. Use Stripe test keys until you have verified a full test payment.">
          <fieldset>
            <legend className="mb-2 text-sm font-semibold text-forest">Billing model</legend>
            <div className="grid gap-3 md:grid-cols-2">
              {[['monthly', 'Monthly recurring', 'Customers are billed each month for the length of their plan.'], ['upfront', 'Full term upfront', 'Customers pay once for the whole 3, 6 or 12 months.']].map(([v, t, d]) => (
                <label key={v} className={`flex cursor-pointer items-start gap-3 rounded-2xl border-2 p-4 ${f.billingModel === v ? 'border-forest bg-forest/5' : 'border-forest/15'}`}>
                  <input type="radio" name="billing" className="mt-1 h-4 w-4 accent-forest" checked={f.billingModel === v} onChange={() => setF((x) => ({ ...x, billingModel: v }))} /><span><span className="block font-semibold">{t}</span><span className="text-sm text-charcoal/70">{d}</span></span>
                </label>
              ))}
            </div>
            {errors.billingModel && <p role="alert" className="mt-2 text-sm font-medium text-red-700">{errors.billingModel}</p>}
          </fieldset>
          <label className={`mt-5 flex items-start gap-3 ${f.billingModel ? '' : 'opacity-60'}`}>
            <input type="checkbox" className="mt-1 h-5 w-5 accent-forest" checked={f.liveCheckoutEnabled} disabled={!f.billingModel} onChange={set('liveCheckoutEnabled')} />
            <span><span className="block font-semibold">Registration is open</span><span className="text-sm text-charcoal/70">{f.billingModel ? 'When on, visitors can register and pay.' : 'Choose a billing model first.'}</span></span>
          </label>
        </Section>
        <div className="sticky bottom-4 z-10 mb-10 flex justify-end"><Btn type="submit" disabled={busy} className="px-8 py-3 shadow-lift">{busy ? 'Saving…' : 'Save settings'}</Btn></div>
      </form>

      <Section title="Plans and pricing" hint="Prices are per month. The full-term price on the website is calculated for you. Existing members keep the price they paid.">
        <ErrorNote message={plans.error} onRetry={plans.reload} />
        <div className="space-y-4">{(plans.data || []).map((p) => <PlanRow key={p._id} plan={p} onSaved={plans.reload} />)}</div>
        <p className="mt-4 text-sm text-charcoal/70">Multiple-pet discounts are managed on the <Link to="/admin/discounts" className="font-semibold text-forest underline">Discounts</Link> page.</p>
      </Section>
      <Section title="Change your password"><PasswordForm /></Section>
    </>
  );
}
