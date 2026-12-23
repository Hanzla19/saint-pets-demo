import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Pencil, Search, Trash2 } from 'lucide-react';
import { apiError } from '../../services/api';
import { adminApi } from '../adminApi';
import { PetModal } from '../modals';
import { Btn, Card, Empty, ErrorNote, Modal, PageHeader, Pagination, StatusBadge, Table, Td, useAsync, useDebounced, useToast } from '../ui';

export default function Pets() {
  const toast = useToast();
  const [q, setQ] = useState(''); const [page, setPage] = useState(1);
  const dq = useDebounced(q);
  const { data, loading, error, reload } = useAsync(() => adminApi.pets({ q: dq, page, limit: 20 }), [dq, page]);
  const [edit, setEdit] = useState(null); const [del, setDel] = useState(null); const [delErr, setDelErr] = useState(''); const [busy, setBusy] = useState(false);

  const remove = async () => {
    setBusy(true); setDelErr('');
    try { await adminApi.deletePet(del.id); toast(`${del.name} deleted`); setDel(null); reload(); }
    catch (e) { setDelErr(apiError(e).message); } finally { setBusy(false); }
  };
  return (
    <>
      <PageHeader title="Pets" subtitle="Every registered pet and who they belong to." />
      <Card>
        <div className="relative mb-5 max-w-md"><label htmlFor="p-q" className="sr-only">Search pets</label><Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-charcoal/50" aria-hidden="true" /><input id="p-q" className="input !pl-11" placeholder="Search pet, breed or owner" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} /></div>
        <ErrorNote message={error} onRetry={reload} />
        <Table caption="Pets" loading={loading} head={['Pet', 'Type', 'Breed', 'Age', 'Owner', 'Membership', '']} empty={data && !data.items.length && <Empty title={dq ? 'No pets match that search' : 'No pets registered yet'} />}>
          {(data?.items || []).map((p) => (
            <tr key={p.id}>
              <Td className="font-semibold">{p.name}</Td><Td>{p.animalType}</Td><Td>{p.breed || '—'}</Td><Td>{p.age || '—'}</Td>
              <Td>{p.member ? <Link className="font-semibold text-forest hover:underline" to={`/admin/members/${p.member._id || p.member.id}`}>{p.member.fullName}</Link> : '—'}<br /><span className="font-mono text-xs text-charcoal/75">{p.member?.memberId}</span></Td>
              <Td>{p.memberships.length ? <div className="flex flex-wrap gap-1">{p.memberships.map((m) => <StatusBadge key={m.id} status={m.status} />)}</div> : '—'}</Td>
              <Td><div className="flex gap-2"><Btn variant="ghost" onClick={() => setEdit(p)} aria-label={`Edit ${p.name}`}><Pencil className="h-4 w-4" aria-hidden="true" /></Btn><Btn variant="ghost" onClick={() => { setDel(p); setDelErr(''); }} aria-label={`Delete ${p.name}`}><Trash2 className="h-4 w-4 text-red-800" aria-hidden="true" /></Btn></div></Td>
            </tr>
          ))}
        </Table>
        {data && <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} />}
      </Card>
      {edit && <PetModal pet={edit} onClose={() => setEdit(null)} onDone={() => { setEdit(null); reload(); }} />}
      {del && (
        <Modal title={`Delete ${del.name}?`} onClose={() => setDel(null)}>
          <p className="text-charcoal/80">This permanently removes {del.name} from your records. Pets that belong to a current membership can&rsquo;t be deleted.</p>
          {delErr && <p role="alert" className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-900">{delErr}</p>}
          <div className="mt-6 flex justify-end gap-2"><Btn variant="ghost" onClick={() => setDel(null)}>Cancel</Btn><Btn variant="danger" onClick={remove} disabled={busy}>{busy ? 'Deleting…' : 'Delete pet'}</Btn></div>
        </Modal>
      )}
    </>
  );
}
