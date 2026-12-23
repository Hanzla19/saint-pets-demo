import { useState } from 'react';
import { adminApi } from '../adminApi';
import { Card, Empty, ErrorNote, MemberLink, PageHeader, Pagination, StatusBadge, Table, Td, fmtDate, money, useAsync, useDebounced } from '../ui';

export default function Payments() {
  const [f, setF] = useState({ q: '', status: '', kind: '', from: '', to: '' });
  const [page, setPage] = useState(1);
  const dq = useDebounced(f.q);
  const { data, loading, error, reload } = useAsync(() => adminApi.payments({ ...f, q: dq, page, limit: 20 }), [dq, f.status, f.kind, f.from, f.to, page]);
  const set = (k) => (e) => { setF((x) => ({ ...x, [k]: e.target.value })); setPage(1); };
  const s = data?.summary || {};

  return (
    <>
      <PageHeader title="Payments" subtitle="Every payment, matched to its Stripe reference." />
      {data && (
        <div className="mb-6 grid gap-4 sm:grid-cols-3">
          <Card><p className="text-sm font-semibold text-charcoal/70">Paid (this view)</p><p className="font-display text-3xl font-semibold text-forest">{money((s.succeeded?.cents || 0) + (s.partially_refunded?.cents || 0))}</p></Card>
          <Card><p className="text-sm font-semibold text-charcoal/70">Pending</p><p className="font-display text-3xl font-semibold text-forest">{s.pending?.count || 0}</p></Card>
          <Card><p className="text-sm font-semibold text-charcoal/70">Refunded or failed</p><p className="font-display text-3xl font-semibold text-forest">{(s.refunded?.count || 0) + (s.failed?.count || 0)}</p></Card>
        </div>
      )}
      <Card>
        <form role="search" aria-label="Filter payments" onSubmit={(e) => e.preventDefault()} className="mb-5 grid gap-3 md:grid-cols-12">
          <div className="md:col-span-4"><label htmlFor="pay-q" className="sr-only">Search customer, Member ID or Stripe reference</label><input id="pay-q" className="input" placeholder="Customer, Member ID or Stripe reference" value={f.q} onChange={set('q')} /></div>
          <div className="md:col-span-2"><label htmlFor="pay-s" className="sr-only">Status</label><select id="pay-s" className="input" value={f.status} onChange={set('status')}><option value="">All statuses</option><option value="succeeded">Succeeded</option><option value="pending">Pending</option><option value="failed">Failed</option><option value="canceled">Canceled</option><option value="refunded">Refunded</option><option value="partially_refunded">Partially refunded</option></select></div>
          <div className="md:col-span-2"><label htmlFor="pay-k" className="sr-only">Type</label><select id="pay-k" className="input" value={f.kind} onChange={set('kind')}><option value="">All types</option><option value="initial">Initial</option><option value="recurring">Monthly renewal</option></select></div>
          <div className="md:col-span-2"><label htmlFor="pay-from" className="mb-1 block text-xs font-semibold text-charcoal/75">From</label><input id="pay-from" type="date" className="input" value={f.from} onChange={set('from')} /></div>
          <div className="md:col-span-2"><label htmlFor="pay-to" className="mb-1 block text-xs font-semibold text-charcoal/75">To</label><input id="pay-to" type="date" className="input" value={f.to} onChange={set('to')} /></div>
        </form>
        <ErrorNote message={error} onRetry={reload} />
        <Table caption="Payments" loading={loading} head={['Payment ID', 'Member', 'Amount', 'Date', 'Method', 'Stripe reference', 'Status']} empty={data && !data.items.length && <Empty title="No payments found">Payments appear here after customers check out.</Empty>}>
          {(data?.items || []).map((p) => (
            <tr key={p.id}>
              <Td className="font-mono text-xs">…{p.id.slice(-8)}{p.kind === 'recurring' && <span className="block font-sans text-charcoal/75">renewal</span>}</Td>
              <Td><MemberLink member={p.member} /><br /><span className="font-mono text-xs text-charcoal/75">{p.member?.memberId}</span></Td>
              <Td className="font-semibold">{money(p.amountCents)}{p.refundedCents > 0 && <span className="block text-xs font-normal text-red-800">{money(p.refundedCents)} refunded</span>}</Td>
              <Td>{fmtDate(p.date)}</Td><Td className="capitalize">{p.method}</Td>
              <Td className="max-w-[14rem] break-all font-mono text-xs">{p.reference || '—'}</Td>
              <Td><StatusBadge status={p.status} />{p.failureReason && <span className="mt-1 block text-xs text-red-800">{p.failureReason}</span>}{p.reviewNote && <span className="mt-1 block text-xs text-orange-900">{p.reviewNote}</span>}</Td>
            </tr>
          ))}
        </Table>
        {data && <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} />}
      </Card>
    </>
  );
}
