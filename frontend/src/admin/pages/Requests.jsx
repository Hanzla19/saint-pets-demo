import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Paperclip, Search } from 'lucide-react';
import { adminApi } from '../adminApi';
import { Card, Empty, ErrorNote, MemberLink, PageHeader, Pagination, StatusBadge, Table, Td, fmtDate, money, useAsync, useDebounced } from '../ui';

const TABS = [['', 'All'], ['new', 'New'], ['under_review', 'Under review'], ['contacting_clinic', 'Contacting clinic'], ['approved', 'Approved'], ['completed', 'Completed'], ['rejected', 'Rejected']];

export default function Requests() {
  const nav = useNavigate(); const [sp] = useSearchParams();
  const [status, setStatus] = useState(''); const [q, setQ] = useState(''); const [page, setPage] = useState(1);
  const openOnly = sp.get('open') === '1' && !status;
  const dq = useDebounced(q);
  const { data, loading, error, reload } = useAsync(() => adminApi.requests({ status, q: dq, page, limit: 20, ...(openOnly && { open: true }) }), [status, dq, page, openOnly]);
  const counts = data?.counts || {};
  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  return (
    <>
      <PageHeader title="Assistance requests" subtitle="Vet bills your members have sent in. Work each one through to a decision." />
      <Card>
        <div role="tablist" aria-label="Filter by status" className="mb-5 flex flex-wrap gap-2">
          {TABS.map(([v, label]) => (
            <button key={v} role="tab" type="button" aria-selected={status === v} onClick={() => { setStatus(v); setPage(1); }} className={`rounded-full px-4 py-2 text-sm font-semibold transition ${status === v ? 'bg-forest text-cream' : 'bg-forest/5 text-forest hover:bg-forest/10'}`}>
              {label}<span className={`ml-2 rounded-full px-2 py-0.5 text-xs ${status === v ? 'bg-cream/20' : 'bg-forest/10'}`}>{v ? counts[v] ?? 0 : total}</span>
            </button>
          ))}
        </div>
        {openOnly && <p className="mb-4 rounded-xl bg-champagne/30 px-4 py-2 text-sm text-forest">Showing only requests that still need attention. Choose a tab to see others.</p>}
        <div className="relative mb-5 max-w-md"><label htmlFor="rq-q" className="sr-only">Search requests</label><Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-charcoal/50" aria-hidden="true" /><input id="rq-q" className="input !pl-11" placeholder="Request no., member, pet or clinic" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} /></div>
        <ErrorNote message={error} onRetry={reload} />
        <Table caption="Assistance requests" loading={loading} head={['Request', 'Member', 'Pet', 'Clinic', 'Bill', 'Files', 'Received', 'Status']} empty={data && !data.items.length && <Empty title="No requests here">{dq || status ? 'Nothing matches that filter.' : 'When a member submits a vet bill it will show up here, and you\u2019ll get an email.'}</Empty>}>
          {(data?.items || []).map((r) => (
            <tr key={r.id} className="cursor-pointer hover:bg-cream/60" onClick={() => nav(`/admin/requests/${r.id}`)}>
              <Td className="font-mono text-xs font-semibold"><a href={`/admin/requests/${r.id}`} onClick={(e) => { e.preventDefault(); e.stopPropagation(); nav(`/admin/requests/${r.id}`); }} className="text-forest underline">{r.requestNumber}</a></Td>
              <Td onClick={(e) => e.stopPropagation()}><MemberLink member={r.member} /><br /><span className="font-mono text-xs text-charcoal/75">{r.member?.memberId}</span></Td>
              <Td>{r.pet}</Td><Td>{r.clinicName}</Td><Td className="font-semibold">{money(r.billAmountCents)}</Td>
              <Td><span className="inline-flex items-center gap-1"><Paperclip className="h-4 w-4" aria-hidden="true" />{r.files}</span></Td>
              <Td>{fmtDate(r.createdAt)}</Td><Td><StatusBadge status={r.status} /></Td>
            </tr>
          ))}
        </Table>
        {data && <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} />}
      </Card>
    </>
  );
}
