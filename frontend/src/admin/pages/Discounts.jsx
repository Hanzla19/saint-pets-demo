import { useState } from 'react';
import { Pencil, Plus } from 'lucide-react';
import { apiError } from '../../services/api';
import { adminApi } from '../adminApi';
import { Btn, Card, Empty, ErrorNote, Field, MemberLink, Modal, PageHeader, StatusBadge, Table, Td, fmtDate, money, useAsync, useToast } from '../ui';

const blank = { name: 'Multiple-pet discount', type: 'percent', value: '', minPets: 2, appliesTo: 'additional_pets', enabled: false };

function DiscountModal({ discount, onClose, onDone }) {
  const toast = useToast();
  const isNew = !discount;
  const [f, setF] = useState(discount ? { ...discount, value: discount.type === 'fixed' ? (discount.value / 100).toString() : String(discount.value) } : blank);
  const [errors, setErrors] = useState({}); const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    const n = Number(f.value); const er = {};
    if (!f.name.trim()) er.name = 'Give the discount a name.';
    if (f.value === '' || Number.isNaN(n) || n < 0) er.value = 'Enter an amount of 0 or more.';
    else if (f.type === 'percent' && n > 100) er.value = 'A percentage can\u2019t be more than 100.';
    setErrors(er); if (Object.keys(er).length) return;
    const body = { name: f.name.trim(), type: f.type, value: f.type === 'fixed' ? Math.round(n * 100) : n, minPets: Number(f.minPets), appliesTo: f.appliesTo, enabled: f.enabled };
    setBusy(true);
    try { await (isNew ? adminApi.createDiscount(body) : adminApi.updateDiscount(discount._id, body)); toast('Discount saved'); onDone(); }
    catch (err) { setErrors({ form: apiError(err).message }); setBusy(false); }
  };
  return (
    <Modal title={isNew ? 'New discount' : 'Edit discount'} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        {errors.form && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-900">{errors.form}</p>}
        <Field id="dc-name" label="Name" error={errors.name}><input id="dc-name" className="input" value={f.name} onChange={set('name')} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="dc-type" label="Type"><select id="dc-type" className="input" value={f.type} onChange={set('type')}><option value="percent">Percentage off</option><option value="fixed">Dollars off each month</option></select></Field>
          <Field id="dc-value" label={f.type === 'percent' ? 'Percent off' : 'Dollars off per month'} error={errors.value}><input id="dc-value" inputMode="decimal" className="input" value={f.value} onChange={set('value')} /></Field>
          <Field id="dc-min" label="Applies from this many pets"><select id="dc-min" className="input" value={f.minPets} onChange={set('minPets')}>{[2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} or more</option>)}</select></Field>
          <Field id="dc-applies" label="Applies to"><select id="dc-applies" className="input" value={f.appliesTo} onChange={set('appliesTo')}><option value="additional_pets">Each additional pet (after the first)</option><option value="all_pets">Every pet</option></select></Field>
        </div>
        <label className="flex items-center gap-3"><input type="checkbox" className="h-5 w-5 accent-forest" checked={f.enabled} onChange={set('enabled')} /><span className="font-medium">Active (customers receive this discount)</span></label>
        {f.enabled && <p className="rounded-xl bg-champagne/30 px-4 py-3 text-sm text-forest">Only one discount can be active. Saving this turns off any other.</p>}
        <div className="flex justify-end gap-2 pt-2"><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save discount'}</Btn></div>
      </form>
    </Modal>
  );
}

const describe = (d) => `${d.type === 'percent' ? `${d.value}% off` : `${money(d.value)} off each month`} \u00B7 ${d.appliesTo === 'all_pets' ? 'every pet' : 'each additional pet'} \u00B7 from ${d.minPets} pets`;

export default function Discounts() {
  const toast = useToast();
  const list = useAsync(adminApi.discounts, []);
  const applied = useAsync(() => adminApi.appliedDiscounts({ limit: 20 }), []);
  const [edit, setEdit] = useState(undefined); // undefined = closed, null = new

  const toggle = async (d) => {
    try { await adminApi.updateDiscount(d._id, { enabled: !d.enabled }); toast(d.enabled ? 'Discount turned off' : 'Discount turned on'); list.reload(); }
    catch (e) { toast(apiError(e).message, 'error'); }
  };
  const done = () => { setEdit(undefined); list.reload(); applied.reload(); };

  return (
    <>
      <PageHeader title="Discounts" subtitle="Multiple-pet discounts are calculated automatically at checkout and shown to the customer before they pay.">
        <Btn onClick={() => setEdit(null)}><Plus className="h-4 w-4" aria-hidden="true" />New discount</Btn>
      </PageHeader>
      <ErrorNote message={list.error} onRetry={list.reload} />
      <Card>
        <h2 className="mb-4 text-xl font-semibold">Your discounts</h2>
        {list.data && !list.data.length ? <Empty title="No discounts yet">Create one to reward customers who register two or more pets.</Empty> : (
          <ul className="divide-y divide-forest/10">
            {(list.data || []).map((d) => (
              <li key={d._id} className="flex flex-wrap items-center justify-between gap-3 py-4">
                <div><p className="font-semibold">{d.name} <StatusBadge status={d.enabled ? 'active' : 'inactive'} /></p><p className="text-sm text-charcoal/70">{d.value > 0 ? describe(d) : 'No amount set yet'}</p></div>
                <div className="flex gap-2"><Btn variant="ghost" onClick={() => setEdit(d)}><Pencil className="h-4 w-4" aria-hidden="true" />Edit</Btn><Btn variant={d.enabled ? 'ghost' : 'gold'} onClick={() => toggle(d)}>{d.enabled ? 'Turn off' : 'Turn on'}</Btn></div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="mt-6">
        <h2 className="text-xl font-semibold">Where discounts were applied</h2>
        {applied.data && <p className="mb-4 mt-1 text-sm text-charcoal/70">{applied.data.summary.memberships} confirmed membership{applied.data.summary.memberships === 1 ? '' : 's'} received a discount, worth {money(applied.data.summary.discountPerMonthCents)} per month in total.</p>}
        <Table caption="Applied discounts" loading={applied.loading} head={['Member', 'Plan', 'Pets', 'Discount', 'Saved per month', 'Saved over term', 'Date']} empty={applied.data && !applied.data.items.length && <Empty title="No discounts applied yet">They appear here once a customer with multiple pets completes payment.</Empty>}>
          {(applied.data?.items || []).map((r) => <tr key={r.id}><Td><MemberLink member={r.member} /></Td><Td>{r.plan}</Td><Td>{r.petCount}</Td><Td>{r.discount}</Td><Td>{money(r.discountMonthlyCents)}</Td><Td>{money(r.discountTermCents)}</Td><Td>{fmtDate(r.date)}</Td></tr>)}
        </Table>
      </Card>
      {edit !== undefined && <DiscountModal discount={edit} onClose={() => setEdit(undefined)} onDone={done} />}
    </>
  );
}
