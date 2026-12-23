import { useState } from 'react';
import { adminApi } from '../adminApi';
import { Card, Empty, ErrorNote, PageHeader, Pagination, Table, Td, useAsync } from '../ui';

export default function AuditLog() {
  const [action, setAction] = useState(''); const [page, setPage] = useState(1);
  const { data, loading, error, reload } = useAsync(() => adminApi.audit({ action, page, limit: 25 }), [action, page]);
  return (
    <>
      <PageHeader title="Audit log" subtitle="A permanent record of sensitive changes: who did what, and when." />
      <Card>
        <div className="mb-5 max-w-xs"><label htmlFor="a-act" className="sr-only">Filter by type</label>
          <select id="a-act" className="input" value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }}>
            <option value="">All actions</option><option value="admin">Sign-ins and password</option><option value="member">Member edits</option><option value="membership">Membership changes</option><option value="pet">Pet changes</option><option value="settings">Settings</option><option value="discount">Discounts</option><option value="members.export">Exports</option>
          </select></div>
        <ErrorNote message={error} onRetry={reload} />
        <Table caption="Audit log" loading={loading} head={['When', 'Who', 'Action', 'Record', 'Details']} empty={data && !data.items.length && <Empty title="Nothing logged yet" />}>
          {(data?.items || []).map((a) => (
            <tr key={a.id}>
              <Td className="whitespace-nowrap">{new Date(a.createdAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}</Td>
              <Td>{a.admin || '—'}</Td><Td className="font-mono text-xs">{a.action}</Td>
              <Td>{a.entityType}<br /><span className="font-mono text-xs text-charcoal/75">{a.entityId?.slice(-8)}</span></Td>
              <Td>{a.after?.reason ? <span>{a.after.reason}</span> : (a.before || a.after) ? <details><summary className="cursor-pointer text-forest underline">View</summary><pre className="mt-2 max-w-md overflow-x-auto whitespace-pre-wrap rounded-lg bg-cream p-2 text-xs">{JSON.stringify({ before: a.before, after: a.after }, null, 1)}</pre></details> : '—'}</Td>
            </tr>
          ))}
        </Table>
        {data && <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} />}
      </Card>
    </>
  );
}
