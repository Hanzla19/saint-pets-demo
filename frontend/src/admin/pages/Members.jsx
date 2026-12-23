import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Download, Search } from 'lucide-react';
import { apiError } from '../../services/api';
import { adminApi, saveBlob } from '../adminApi';
import { Btn, Card, Empty, ErrorNote, PageHeader, Pagination, StatusBadge, Table, Td, fmtDate, useAsync, useDebounced, useToast } from '../ui';

export default function Members() {
  const nav = useNavigate(); const toast = useToast();
  const [f, setF] = useState({ q: '', status: '', city: '', state: '' });
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState(false);
  const dq = useDebounced(f.q); const dcity = useDebounced(f.city); const dstate = useDebounced(f.state);
  const params = { q: dq, status: f.status, city: dcity, state: dstate };
  const { data, loading, error, reload } = useAsync(() => adminApi.members({ ...params, page, limit: 20 }), [dq, f.status, dcity, dstate, page]);
  const set = (k) => (e) => { setF((x) => ({ ...x, [k]: e.target.value })); setPage(1); };

  const exportCsv = async () => {
    setExporting(true);
    try { const { blob, filename } = await adminApi.exportMembers(params); saveBlob(blob, filename); toast('Member list exported'); }
    catch (e) { toast(apiError(e).message, 'error'); } finally { setExporting(false); }
  };
  const filtered = Boolean(dq || f.status || dcity || dstate);

  return (
    <>
      <PageHeader title="Members" subtitle="Everyone who has registered. This list is private to you.">
        <Btn variant="ghost" onClick={exportCsv} disabled={exporting}><Download className="h-4 w-4" aria-hidden="true" />{exporting ? 'Exporting…' : 'Export CSV'}</Btn>
      </PageHeader>
      <Card>
        <form role="search" aria-label="Filter members" onSubmit={(e) => e.preventDefault()} className="mb-5 grid gap-3 md:grid-cols-12">
          <div className="relative md:col-span-5"><label htmlFor="m-q" className="sr-only">Search by owner, Member ID or pet name</label><Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-charcoal/50" aria-hidden="true" /><input id="m-q" className="input !pl-11" placeholder="Search owner, Member ID or pet name" value={f.q} onChange={set('q')} /></div>
          <div className="md:col-span-3"><label htmlFor="m-status" className="sr-only">Membership status</label><select id="m-status" className="input" value={f.status} onChange={set('status')}><option value="">All statuses</option><option value="active">Active</option><option value="expired">Expired</option><option value="pending">Pending</option><option value="past_due">Past due</option><option value="cancelled">Cancelled</option><option value="refunded">Refunded</option></select></div>
          <div className="md:col-span-2"><label htmlFor="m-city" className="sr-only">City</label><input id="m-city" className="input" placeholder="City" value={f.city} onChange={set('city')} /></div>
          <div className="md:col-span-2"><label htmlFor="m-state" className="sr-only">State</label><input id="m-state" className="input" placeholder="State" value={f.state} onChange={set('state')} /></div>
        </form>
        <ErrorNote message={error} onRetry={reload} />
        <Table caption="Members" loading={loading} head={['Owner', 'Pets', 'Location', 'Member ID', 'Plan', 'Registered', 'Status']}
          empty={data && !data.items.length && (filtered ? <Empty title="No members match those filters">Try a different search, or clear the filters.</Empty> : <Empty title="No members yet">Once someone registers and pays, they appear here.</Empty>)}>
          {(data?.items || []).map((m) => (
            <tr key={m.id} className="cursor-pointer hover:bg-cream/60" onClick={() => nav(`/admin/members/${m.id}`)}>
              <Td><Link to={`/admin/members/${m.id}`} onClick={(e) => e.stopPropagation()} className="font-semibold text-forest hover:underline">{m.fullName}</Link><br /><span className="text-xs text-charcoal/75">{m.email}</span></Td>
              <Td>{m.pets.length ? m.pets.map((p) => p.name).join(', ') : '—'}</Td>
              <Td>{[m.address?.city, m.address?.state].filter(Boolean).join(', ')}</Td>
              <Td className="font-mono text-xs">{m.memberId}</Td>
              <Td>{m.membership?.plan || '—'}</Td>
              <Td>{fmtDate(m.createdAt)}</Td>
              <Td><StatusBadge status={m.membership?.status || m.status} /></Td>
            </tr>
          ))}
        </Table>
        {data && <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} />}
      </Card>
    </>
  );
}
