import { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { apiError } from '../../services/api';
import { adminApi } from '../adminApi';
import { StatusModal, PaymentLinkModal } from '../modals';
import { Btn, Card, Empty, ErrorNote, MemberLink, PageHeader, Pagination, StatusBadge, Table, Td, fmtDate, useAsync, useDebounced, useToast } from '../ui';

export default function Memberships() {
  const toast = useToast();
  const [f, setF] = useState({ q: '', status: '', plan: '', billing: '', expiringInDays: '' });
  const [page, setPage] = useState(1); const [target, setTarget] = useState(null); const [linkFor, setLinkFor] = useState(null); const [sweeping, setSweeping] = useState(false);
  const dq = useDebounced(f.q);
  const { data, loading, error, reload } = useAsync(() => adminApi.memberships({ ...f, q: dq, page, limit: 20 }), [dq, f.status, f.plan, f.billing, f.expiringInDays, page]);
  const plans = useAsync(adminApi.plans, []);
  const set = (k) => (e) => { setF((x) => ({ ...x, [k]: e.target.value })); setPage(1); };

  const sweep = async () => {
    setSweeping(true);
    try { const r = await adminApi.expireOverdue(); toast(r.expired ? `${r.expired} membership${r.expired === 1 ? '' : 's'} marked expired` : 'Nothing to expire. All records are up to date.'); reload(); }
    catch (e) { toast(apiError(e).message, 'error'); } finally { setSweeping(false); }
  };

  return (
    <>
      <PageHeader title="Memberships" subtitle="Plans, billing and renewal status for every membership.">
        <Btn variant="ghost" onClick={sweep} disabled={sweeping}><RefreshCw className="h-4 w-4" aria-hidden="true" />{sweeping ? 'Checking…' : 'Update expired memberships'}</Btn>
      </PageHeader>
      <Card>
        <form role="search" aria-label="Filter memberships" onSubmit={(e) => e.preventDefault()} className="mb-5 grid gap-3 md:grid-cols-12">
          <div className="md:col-span-3"><label htmlFor="ms-q" className="sr-only">Search by owner or Member ID</label><input id="ms-q" className="input" placeholder="Owner or Member ID" value={f.q} onChange={set('q')} /></div>
          <div className="md:col-span-2"><label htmlFor="ms-s" className="sr-only">Status</label><select id="ms-s" className="input" value={f.status} onChange={set('status')}><option value="">All statuses</option><option value="active">Active</option><option value="expired">Expired</option><option value="pending">Pending</option><option value="past_due">Past due</option><option value="cancelled">Cancelled</option><option value="refunded">Refunded</option></select></div>
          <div className="md:col-span-2"><label htmlFor="ms-p" className="sr-only">Plan</label><select id="ms-p" className="input" value={f.plan} onChange={set('plan')}><option value="">All plans</option>{(plans.data || []).map((p) => <option key={p.key} value={p.key}>{p.durationMonths}-month</option>)}</select></div>
          <div className="md:col-span-2"><label htmlFor="ms-b" className="sr-only">Billing</label><select id="ms-b" className="input" value={f.billing} onChange={set('billing')}><option value="">Any billing</option><option value="monthly">Monthly</option><option value="upfront">Paid upfront</option></select></div>
          <div className="md:col-span-3"><label htmlFor="ms-e" className="sr-only">Upcoming expirations</label><select id="ms-e" className="input" value={f.expiringInDays} onChange={set('expiringInDays')}><option value="">All end dates</option><option value="30">Expiring in 30 days</option><option value="60">Expiring in 60 days</option><option value="90">Expiring in 90 days</option></select></div>
        </form>
        <ErrorNote message={error} onRetry={reload} />
        <Table caption="Memberships" loading={loading} head={['Member', 'Plan', 'Pets', 'Status', 'Billing', 'Renewal', 'Starts', 'Ends', '']}
          empty={data && !data.items.length && <Empty title="No memberships match">{f.expiringInDays ? 'Nothing is due to expire in that window.' : 'Try changing the filters.'}</Empty>}>
          {(data?.items || []).map((m) => (
            <tr key={m.id}>
              <Td><MemberLink member={m.member} /><br /><span className="font-mono text-xs text-charcoal/75">{m.member?.memberId}</span></Td>
              <Td>{m.plan}{m.discount && <><br /><span className="text-xs text-forest-700">{m.discount}</span></>}</Td>
              <Td>{m.pets.join(', ') || '—'}</Td>
              <Td><StatusBadge status={m.status} /></Td>
              <Td>{m.billingStatus}</Td>
              <Td className="capitalize">{m.renewalStatus === 'none' ? '—' : m.renewalStatus}</Td>
              <Td>{fmtDate(m.startDate)}</Td>
              <Td>{fmtDate(m.endDate)}{m.status === 'active' && m.daysLeft != null && <span className="block text-xs text-charcoal/75">{m.daysLeft} days left</span>}</Td>
              <Td>{m.storedStatus !== 'refunded' && m.storedStatus !== 'pending' && <div className="flex gap-2"><Btn variant="ghost" onClick={() => setLinkFor(m.id)}>Link</Btn><Btn variant="ghost" onClick={() => setTarget({ id: m.id, status: m.status, endDate: m.endDate, billingModel: m.billingModel })}>Change</Btn></div>}</Td>
            </tr>
          ))}
        </Table>
        {data && <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} />}
      </Card>
      {linkFor && <PaymentLinkModal membershipId={linkFor} onClose={() => setLinkFor(null)} />}
      {target && <StatusModal membership={target} onClose={() => setTarget(null)} onDone={() => { setTarget(null); reload(); }} />}
    </>
  );
}
