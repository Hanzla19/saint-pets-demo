import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Download, ExternalLink, FileText, Phone } from 'lucide-react';
import { apiError } from '../../services/api';
import { adminApi, saveBlob } from '../adminApi';
import { Btn, Card, ErrorNote, Field, PageHeader, StatusBadge, fmtDate, money, useAsync, useToast } from '../ui';

const STATUS_LABEL = { new: 'New', under_review: 'Under review', contacting_clinic: 'Contacting veterinary clinic', approved: 'Approved', completed: 'Completed', rejected: 'Rejected' };
const kb = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
const when = (d) => new Date(d).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });

/** Files are fetched through the signed-in session (never a public URL) and shown from a temporary in-memory link. */
function Doc({ doc }) {
  const toast = useToast();
  const [url, setUrl] = useState('');
  const isImage = /^image\/(jpeg|png|webp)$/.test(doc.mimeType);
  useEffect(() => {
    if (!isImage) return undefined;
    let u; let live = true;
    adminApi.documentBlob(doc.id).then((b) => { if (live) { u = URL.createObjectURL(b); setUrl(u); } }).catch(() => {});
    return () => { live = false; if (u) URL.revokeObjectURL(u); };
  }, [doc.id, isImage]);
  const open = async () => { try { const b = await adminApi.documentBlob(doc.id); window.open(URL.createObjectURL(b), '_blank', 'noopener'); } catch (e) { toast(apiError(e).message, 'error'); } };
  const download = async () => { try { saveBlob(await adminApi.documentBlob(doc.id, true), doc.name); } catch (e) { toast(apiError(e).message, 'error'); } };
  return (
    <li className="overflow-hidden rounded-2xl bg-white ring-1 ring-forest/15">
      <div className="relative grid aspect-[4/3] place-items-center overflow-hidden bg-cream">
        {isImage ? (url ? <button type="button" onClick={open} className="absolute inset-0" aria-label={`Open ${doc.name} full size`}><img src={url} alt={`Uploaded ${doc.kind === 'bill' ? 'bill' : 'document'}: ${doc.name}`} className="absolute inset-0 h-full w-full object-contain" /></button> : <span className="text-sm text-charcoal/75" role="status">Loading…</span>)
          : <div className="text-center text-forest"><FileText className="mx-auto h-10 w-10" aria-hidden="true" /><p className="mt-1 text-xs">{doc.mimeType === 'application/pdf' ? 'PDF' : 'HEIC photo'}</p></div>}
      </div>
      <div className="p-3"><p className="truncate text-sm font-semibold" title={doc.name}>{doc.name}</p><p className="text-xs text-charcoal/75">{doc.kind === 'bill' ? 'Bill' : 'Supporting'} &middot; {kb(doc.sizeBytes)}</p>
        <div className="mt-2 flex gap-2">{doc.mimeType !== 'image/heic' && <Btn variant="ghost" onClick={open} className="!px-3 !py-1.5"><ExternalLink className="h-4 w-4" aria-hidden="true" />Open</Btn>}<Btn variant="ghost" onClick={download} className="!px-3 !py-1.5"><Download className="h-4 w-4" aria-hidden="true" />Save</Btn></div></div>
    </li>
  );
}

export default function RequestDetail() {
  const { id } = useParams(); const toast = useToast();
  const { data: r, loading, error, reload } = useAsync(() => adminApi.request(id), [id]);
  const [status, setStatus] = useState(''); const [note, setNote] = useState(''); const [msg, setMsg] = useState(''); const [stErr, setStErr] = useState(''); const [busy, setBusy] = useState(false);
  const [newNote, setNewNote] = useState(''); const [noteErr, setNoteErr] = useState('');

  if (!r) return <><Link to="/admin/requests" className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-forest"><ArrowLeft className="h-4 w-4" />Requests</Link><ErrorNote message={error} onRetry={reload} />{loading && <p role="status">Loading…</p>}</>;
  const options = Object.keys(STATUS_LABEL).filter((s) => s !== r.status);

  const change = async (e) => {
    e.preventDefault(); setStErr('');
    if (!status) { setStErr('Choose the new status.'); return; }
    if (status === 'rejected' && note.trim().length < 3) { setStErr('Add a note explaining the decision.'); return; }
    setBusy(true);
    try { await adminApi.setRequestStatus(id, { status, ...(note.trim() && { note: note.trim() }), ...(msg.trim() && { memberMessage: msg.trim() }) }); toast('Status updated. The member has been emailed.'); setStatus(''); setNote(''); setMsg(''); reload(); }
    catch (err) { setStErr(apiError(err).message); } finally { setBusy(false); }
  };
  const addNote = async (e) => {
    e.preventDefault(); setNoteErr('');
    if (!newNote.trim()) { setNoteErr('Write a note first.'); return; }
    try { await adminApi.addRequestNote(id, newNote.trim()); setNewNote(''); toast('Note added'); reload(); } catch (err) { setNoteErr(apiError(err).message); }
  };

  return (
    <>
      <Link to="/admin/requests" className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-forest hover:underline"><ArrowLeft className="h-4 w-4" aria-hidden="true" />Requests</Link>
      <PageHeader title={`Request ${r.requestNumber}`} subtitle={`Received ${when(r.createdAt)}`}><StatusBadge status={r.status} /></PageHeader>
      <ErrorNote message={error} onRetry={reload} />
      <p className="mb-6 rounded-2xl bg-champagne/30 px-5 py-3 text-sm text-forest">A submitted request is not a payment. Nothing has been paid to the clinic until your team does it.</p>

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-6 lg:col-span-3">
          <Card>
            <h2 className="mb-4 text-xl font-semibold">The bill</h2>
            <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
              <div><dt className="text-sm text-charcoal/75">Amount</dt><dd className="font-display text-3xl font-semibold text-forest">{money(r.billAmountCents)}</dd></div>
              <div><dt className="text-sm text-charcoal/75">Pet</dt><dd className="font-semibold">{r.pet?.name} <span className="font-normal text-charcoal/75">{[r.pet?.animalType, r.pet?.breed].filter(Boolean).join(', ')}</span></dd></div>
              <div><dt className="text-sm text-charcoal/75">Clinic</dt><dd className="font-semibold">{r.clinic.name}</dd></div>
              <div><dt className="text-sm text-charcoal/75">Clinic phone</dt><dd><a href={`tel:${r.clinic.phone.replace(/[^\d+]/g, '')}`} className="inline-flex items-center gap-2 font-semibold text-forest underline"><Phone className="h-4 w-4" aria-hidden="true" />{r.clinic.phone}</a></dd></div>
              <div className="sm:col-span-2"><dt className="text-sm text-charcoal/75">Clinic address</dt><dd className="font-semibold">{r.clinic.address}</dd></div>
              {r.description && <div className="sm:col-span-2"><dt className="text-sm text-charcoal/75">What the member said happened</dt><dd className="whitespace-pre-wrap">{r.description}</dd></div>}
            </dl>
          </Card>
          <Card>
            <h2 className="mb-4 text-xl font-semibold">Bills and documents</h2>
            <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{r.documents.map((d) => <Doc key={d.id} doc={d} />)}</ul>
          </Card>
          <Card>
            <h2 className="mb-4 text-xl font-semibold">Internal notes</h2>
            <p className="mb-3 text-sm text-charcoal/75">Only you can see these. They are never emailed to the member.</p>
            {r.notes.length ? <ul className="mb-5 space-y-3">{r.notes.map((n) => <li key={n.id} className="rounded-xl bg-cream px-4 py-3"><p className="whitespace-pre-wrap">{n.text}</p><p className="mt-1 text-xs text-charcoal/75">{n.by} &middot; {when(n.at)}</p></li>)}</ul> : <p className="mb-5 text-charcoal/75">No notes yet.</p>}
            <form onSubmit={addNote} noValidate className="space-y-3"><Field id="rd-note" label="Add a note" error={noteErr}><textarea id="rd-note" rows={3} className="input" value={newNote} onChange={(e) => setNewNote(e.target.value)} /></Field><Btn type="submit" variant="ghost">Save note</Btn></form>
          </Card>
        </div>

        <div className="space-y-6 lg:col-span-2">
          <Card>
            <h2 className="mb-4 text-xl font-semibold">Member</h2>
            <p className="font-semibold"><Link to={`/admin/members/${r.member._id || r.member.id}`} className="text-forest underline">{r.member.fullName}</Link></p>
            <p className="font-mono text-sm text-charcoal/70">{r.member.memberId}</p>
            <p className="mt-2 text-sm"><a className="underline" href={`tel:${r.member.phone.replace(/[^\d+]/g, '')}`}>{r.member.phone}</a> &middot; {r.member.email}</p>
            {r.membership && <p className="mt-3 text-sm text-charcoal/80">{r.membership.plan} &middot; <StatusBadge status={r.membership.status} /> &middot; ends {fmtDate(r.membership.endDate)}</p>}
            <p className={`mt-3 rounded-xl px-3 py-2 text-sm ${r.reuse.eligible ? 'bg-sage/40 text-forest' : 'bg-orange-100 text-orange-900'}`}>{r.reuse.eligible ? 'Eligible to use their membership.' : `Used recently. Eligible again on ${fmtDate(r.reuse.eligibleOn)}.`}</p>
            {r.otherRequests.length > 0 && <div className="mt-4"><p className="text-sm font-semibold">Their other requests</p><ul className="mt-1 space-y-1 text-sm">{r.otherRequests.map((o) => <li key={o.id}><Link className="text-forest underline" to={`/admin/requests/${o.id}`}>{o.requestNumber}</Link> <StatusBadge status={o.status} /></li>)}</ul></div>}
          </Card>

          <Card>
            <h2 className="mb-4 text-xl font-semibold">Update status</h2>
            <form onSubmit={change} noValidate className="space-y-4">
              {stErr && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-900">{stErr}</p>}
              <Field id="rd-status" label="Move this request to"><select id="rd-status" className="input" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Choose…</option>{options.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}</select></Field>
              <Field id="rd-snote" label={status === 'rejected' ? 'Reason for your records (required)' : 'Note for your records (optional)'}><textarea id="rd-snote" rows={2} className="input" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
              <Field id="rd-msg" label="Message to the member (optional)" hint="Included in the email they receive about this change."><textarea id="rd-msg" rows={2} className="input" value={msg} onChange={(e) => setMsg(e.target.value)} /></Field>
              <Btn type="submit" disabled={busy}>{busy ? 'Saving…' : 'Update status'}</Btn>
              {['approved', 'completed'].includes(status) && <p className="text-sm text-charcoal/70">Approving starts the member&rsquo;s wait before they can use their membership again.</p>}
            </form>
          </Card>

          <Card>
            <h2 className="mb-4 text-xl font-semibold">History</h2>
            <ol className="space-y-4 border-l-2 border-forest/15 pl-4">
              {[...r.history].reverse().map((h, i) => (
                <li key={i} className="relative"><span className="absolute -left-[1.4rem] top-1.5 h-3 w-3 rounded-full bg-forest" aria-hidden="true" />
                  <p className="font-semibold">{STATUS_LABEL[h.status]}</p><p className="text-xs text-charcoal/75">{when(h.at)}{h.by && ` \u00B7 ${h.by}`}</p>{h.note && <p className="mt-1 text-sm">{h.note}</p>}</li>
              ))}
            </ol>
            {r.resolution && <p className="mt-4 rounded-xl bg-cream px-4 py-3 text-sm"><strong>Resolution:</strong> {r.resolution}</p>}
          </Card>
        </div>
      </div>
    </>
  );
}
