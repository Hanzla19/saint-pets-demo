import { useState } from 'react';
import { apiError } from '../services/api';
import { adminApi } from './adminApi';
import { Btn, Field, Modal, StatusBadge, fmtDate, useToast } from './ui';

/** Manual membership correction. Always needs a reason; every change is written to the audit log. */
export function StatusModal({ membership, onClose, onDone }) {
  const toast = useToast();
  const [status, setStatus] = useState(membership.status === 'active' ? 'cancelled' : 'active');
  const [endDate, setEndDate] = useState('');
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const stripeNote = membership.billingModel === 'monthly' && status === 'cancelled';

  const submit = async (e) => {
    e.preventDefault();
    if (reason.trim().length < 5) { setErrors({ reason: 'Give a reason of at least 5 characters.' }); return; }
    setBusy(true); setErrors({});
    try {
      await adminApi.updateMembership(membership.id, { status, ...(endDate && { endDate: new Date(endDate).toISOString() }), reason: reason.trim() });
      toast('Membership updated');
      onDone();
    } catch (err) {
      const { message, fields } = apiError(err);
      setErrors({ form: message, ...fields });
      setBusy(false);
    }
  };
  return (
    <Modal title="Change membership status" onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <p className="text-sm text-charcoal/75">Currently <StatusBadge status={membership.status} />{membership.endDate && <> &middot; ends {fmtDate(membership.endDate)}</>}</p>
        {errors.form && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-900">{errors.form}</p>}
        <Field id="ms-status" label="New status">
          <select id="ms-status" className="input" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="active">Active</option><option value="past_due">Past due</option><option value="expired">Expired</option><option value="cancelled">Cancelled</option>
          </select>
        </Field>
        <Field id="ms-end" label="New end date (optional)" hint="Needed to reactivate a membership that has already passed its end date.">
          <input id="ms-end" type="date" className="input" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
        </Field>
        <Field id="ms-reason" label="Reason" error={errors.reason}>
          <textarea id="ms-reason" rows={3} className="input" value={reason} onChange={(e) => setReason(e.target.value)} aria-invalid={Boolean(errors.reason)} aria-describedby={errors.reason ? 'ms-reason-err' : undefined} placeholder="Why is this change needed? It is saved in the audit log." />
        </Field>
        {stripeNote && <p className="rounded-xl bg-champagne/30 px-4 py-3 text-sm text-forest">This also cancels the customer&rsquo;s monthly Stripe subscription so they are not billed again.</p>}
        {status === 'active' && <p className="rounded-xl bg-champagne/30 px-4 py-3 text-sm text-forest">Active memberships count toward your member goal. Only activate when payment has been verified.</p>}
        <div className="flex justify-end gap-2 pt-2"><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save change'}</Btn></div>
      </form>
    </Modal>
  );
}

export function PetModal({ pet, onClose, onDone }) {
  const toast = useToast();
  const [f, setF] = useState({ name: pet.name || '', animalType: pet.animalType || '', breed: pet.breed || '', age: pet.age || '' });
  const [errors, setErrors] = useState({}); const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const submit = async (e) => {
    e.preventDefault();
    const er = {};
    if (!f.name.trim()) er.name = 'Enter a name.'; if (!f.animalType.trim()) er.animalType = 'Enter the kind of animal.';
    setErrors(er); if (Object.keys(er).length) return;
    setBusy(true);
    try { await adminApi.updatePet(pet.id || pet._id, f); toast('Pet updated'); onDone(); }
    catch (err) { setErrors({ form: apiError(err).message }); setBusy(false); }
  };
  return (
    <Modal title="Edit pet" onClose={onClose}>
      <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
        {errors.form && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-900 sm:col-span-2">{errors.form}</p>}
        <Field id="pet-name" label="Name" error={errors.name}><input id="pet-name" className="input" value={f.name} onChange={set('name')} aria-invalid={Boolean(errors.name)} /></Field>
        <Field id="pet-type" label="Kind of animal" error={errors.animalType}><input id="pet-type" className="input" value={f.animalType} onChange={set('animalType')} aria-invalid={Boolean(errors.animalType)} /></Field>
        <Field id="pet-breed" label="Breed"><input id="pet-breed" className="input" value={f.breed} onChange={set('breed')} /></Field>
        <Field id="pet-age" label="Age"><input id="pet-age" className="input" value={f.age} onChange={set('age')} /></Field>
        <div className="flex justify-end gap-2 pt-2 sm:col-span-2"><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save pet'}</Btn></div>
      </form>
    </Modal>
  );
}

/** Creates a secure, time-limited renewal/payment link the owner can paste into a text, or email to the customer. */
export function PaymentLinkModal({ membershipId, onClose }) {
  const toast = useToast();
  const [link, setLink] = useState(null); const [busy, setBusy] = useState(''); const [err, setErr] = useState('');
  const make = async (send) => {
    setBusy(send ? 'send' : 'make'); setErr('');
    try { const r = await adminApi.renewalLink(membershipId, send); setLink(r); if (send) toast('Link emailed to the customer'); }
    catch (e) { setErr(apiError(e).message); } finally { setBusy(''); }
  };
  const copy = async () => { try { await navigator.clipboard.writeText(link.url); toast('Link copied'); } catch { toast('Copy failed. Select the link and copy it manually.', 'error'); } };
  return (
    <Modal title="Payment link" onClose={onClose}>
      <p className="text-sm text-charcoal/75">Creates a secure link where this customer can renew and pay on Stripe. It works for 30 days and only for this membership.</p>
      {err && <p role="alert" className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-900">{err}</p>}
      {link ? (
        <div className="mt-5 space-y-3">
          <label htmlFor="pl-url" className="block text-sm font-semibold text-forest">Link</label>
          <input id="pl-url" readOnly className="input font-mono text-xs" value={link.url} onFocus={(e) => e.target.select()} />
          <div className="flex flex-wrap gap-2"><Btn onClick={copy}>Copy link</Btn><Btn variant="ghost" onClick={() => make(true)} disabled={Boolean(busy)}>{busy === 'send' ? 'Sending…' : link.emailed ? 'Email again' : 'Email to customer'}</Btn></div>
        </div>
      ) : (
        <div className="mt-6 flex flex-wrap gap-2"><Btn onClick={() => make(false)} disabled={Boolean(busy)}>{busy === 'make' ? 'Creating…' : 'Create link'}</Btn><Btn variant="ghost" onClick={() => make(true)} disabled={Boolean(busy)}>{busy === 'send' ? 'Sending…' : 'Create and email it'}</Btn></div>
      )}
    </Modal>
  );
}
