import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Pencil } from 'lucide-react';
import { apiError } from '../../services/api';
import { adminApi } from '../adminApi';
import { StatusModal, PetModal, PaymentLinkModal } from '../modals';
import { Btn, Card, Empty, ErrorNote, Field, PageHeader, StatusBadge, Table, Td, fmtDate, money, useAsync, useToast } from '../ui';

export default function MemberDetail() {
  const { id } = useParams(); const toast = useToast();
  const { data, error, loading, reload } = useAsync(() => adminApi.member(id), [id]);
  const [form, setForm] = useState(null); const [errors, setErrors] = useState({}); const [busy, setBusy] = useState(false);
  const [statusFor, setStatusFor] = useState(null); const [petFor, setPetFor] = useState(null); const [linkFor, setLinkFor] = useState(null);

  useEffect(() => {
    if (data) { const m = data.member; setForm({ fullName: m.fullName, email: m.email, phone: m.phone, line1: m.address?.line1 || '', city: m.address?.city || '', state: m.address?.state || '', zip: m.address?.zip || '', adminNotes: m.adminNotes || '' }); }
  }, [data]);

  if (!data || !form) return <><Link to="/admin/members" className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-forest"><ArrowLeft className="h-4 w-4" />Members</Link><ErrorNote message={error} onRetry={reload} />{loading && <p role="status">Loading…</p>}</>;
  const { member, pets, memberships, payments } = data;
  const set = (k) => (e) => setForm((x) => ({ ...x, [k]: e.target.value }));

  const save = async (e) => {
    e.preventDefault(); setBusy(true); setErrors({});
    try {
      await adminApi.updateMember(id, { fullName: form.fullName, email: form.email, phone: form.phone, adminNotes: form.adminNotes, address: { line1: form.line1, city: form.city, state: form.state, zip: form.zip } });
      toast('Member saved'); reload();
    } catch (err) {
      const { message, fields } = apiError(err);
      setErrors({ form: message, ...Object.fromEntries(Object.entries(fields).map(([k, v]) => [k.replace('address.', ''), v])) });
    } finally { setBusy(false); }
  };

  return (
    <>
      <Link to="/admin/members" className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-forest hover:underline"><ArrowLeft className="h-4 w-4" aria-hidden="true" />Members</Link>
      <PageHeader title={member.fullName} subtitle={`Member ID ${member.memberId} \u00B7 registered ${fmtDate(member.createdAt)}`}><StatusBadge status={member.status} /></PageHeader>
      <ErrorNote message={error} onRetry={reload} />

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <h2 className="mb-4 text-xl font-semibold">Owner details</h2>
          <form onSubmit={save} noValidate className="grid gap-4 sm:grid-cols-2">
            {errors.form && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-900 sm:col-span-2">{errors.form}</p>}
            <div className="sm:col-span-2"><Field id="d-name" label="Full name" error={errors.fullName}><input id="d-name" className="input" value={form.fullName} onChange={set('fullName')} /></Field></div>
            <Field id="d-email" label="Email" error={errors.email}><input id="d-email" type="email" className="input" value={form.email} onChange={set('email')} /></Field>
            <Field id="d-phone" label="Phone" error={errors.phone}><input id="d-phone" className="input" value={form.phone} onChange={set('phone')} /></Field>
            <div className="sm:col-span-2"><Field id="d-line1" label="Street address"><input id="d-line1" className="input" value={form.line1} onChange={set('line1')} /></Field></div>
            <Field id="d-city" label="City" error={errors.city}><input id="d-city" className="input" value={form.city} onChange={set('city')} /></Field>
            <div className="grid grid-cols-2 gap-4"><Field id="d-state" label="State" error={errors.state}><input id="d-state" className="input" value={form.state} onChange={set('state')} /></Field><Field id="d-zip" label="ZIP" error={errors.zip}><input id="d-zip" className="input" value={form.zip} onChange={set('zip')} /></Field></div>
            <div className="sm:col-span-2"><Field id="d-notes" label="Private notes" hint="Only you can see these."><textarea id="d-notes" rows={3} className="input" value={form.adminNotes} onChange={set('adminNotes')} /></Field></div>
            <div className="sm:col-span-2"><Btn type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</Btn></div>
          </form>
        </Card>

        <Card className="lg:col-span-2">
          <h2 className="mb-4 text-xl font-semibold">Pets</h2>
          {pets.length ? (
            <ul className="divide-y divide-forest/10">
              {pets.map((p) => (
                <li key={p._id} className="flex items-center justify-between gap-3 py-3">
                  <div><p className="font-semibold">{p.name}</p><p className="text-sm text-charcoal/70">{[p.animalType, p.breed, p.age && `${p.age} yr`].filter(Boolean).join(' \u00B7 ')}</p></div>
                  <Btn variant="ghost" onClick={() => setPetFor(p)} aria-label={`Edit ${p.name}`}><Pencil className="h-4 w-4" aria-hidden="true" />Edit</Btn>
                </li>
              ))}
            </ul>
          ) : <Empty title="No pets on file" />}
        </Card>
      </div>

      <Card className="mt-6">
        <h2 className="mb-4 text-xl font-semibold">Membership history</h2>
        <Table caption="Membership history" head={['Plan', 'Pets', 'Billing', 'Start', 'End', 'Status', '']} empty={!memberships.length && <Empty title="No memberships" />}>
          {memberships.map((ms) => (
            <tr key={ms._id}>
              <Td>{ms.plan?.name}{ms.pricing?.discount?.name && <><br /><span className="text-xs text-forest-700">Discount: {ms.pricing.discount.name}</span></>}</Td>
              <Td>{ms.pets?.map((p) => p.name).join(', ') || '—'}</Td>
              <Td>{ms.billingModel === 'monthly' ? 'Monthly' : 'Paid upfront'}</Td>
              <Td>{fmtDate(ms.startDate)}</Td><Td>{fmtDate(ms.endDate)}</Td>
              <Td><StatusBadge status={ms.effectiveStatus} /></Td>
              <Td>{ms.status !== 'refunded' && <div className="flex gap-2"><Btn variant="ghost" onClick={() => setLinkFor(ms._id)}>Payment link</Btn><Btn variant="ghost" onClick={() => setStatusFor({ id: ms._id, status: ms.effectiveStatus, endDate: ms.endDate, billingModel: ms.billingModel })}>Change status</Btn></div>}</Td>
            </tr>
          ))}
        </Table>
      </Card>

      <Card className="mt-6">
        <h2 className="mb-4 text-xl font-semibold">Payment history</h2>
        <Table caption="Payment history" head={['Date', 'Amount', 'Type', 'Reference', 'Status']} empty={!payments.length && <Empty title="No payments yet" />}>
          {payments.map((p) => (
            <tr key={p._id}><Td>{fmtDate(p.paidAt || p.createdAt)}</Td><Td className="font-semibold">{money(p.amountCents)}{p.refundedCents > 0 && <span className="block text-xs font-normal text-red-800">{money(p.refundedCents)} refunded</span>}</Td><Td>{p.kind === 'recurring' ? 'Monthly renewal' : 'Initial'}</Td><Td className="font-mono text-xs">{p.stripePaymentIntentId || p.stripeInvoiceId || p.stripeCheckoutSessionId || '—'}</Td><Td><StatusBadge status={p.status} /></Td></tr>
          ))}
        </Table>
      </Card>

      {statusFor && <StatusModal membership={statusFor} onClose={() => setStatusFor(null)} onDone={() => { setStatusFor(null); reload(); }} />}
      {linkFor && <PaymentLinkModal membershipId={linkFor} onClose={() => setLinkFor(null)} />}
      {petFor && <PetModal pet={petFor} onClose={() => setPetFor(null)} onDone={() => { setPetFor(null); reload(); }} />}
    </>
  );
}
