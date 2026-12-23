import { useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, FileText, ImagePlus, Trash2 } from 'lucide-react';
import { apiError, submitAssistance } from '../services/api';
import SupportButtons from '../components/SupportButtons';
import useNoIndex from '../hooks/useNoIndex';
import Button from '../components/Button';

const MAX_BYTES = 8 * 1024 * 1024;
const OK_EXT = /\.(jpe?g|png|webp|heic|heif|pdf)$/i;
const size = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

/** Client-side checks give instant feedback; the server independently verifies every file's real contents. */
export function checkFiles(existing, incoming, max) {
  const problems = []; const accepted = [...existing];
  for (const f of incoming) {
    if (!OK_EXT.test(f.name)) problems.push(`${f.name}: use a JPG, PNG, WebP, HEIC or PDF file.`);
    else if (f.size > MAX_BYTES) problems.push(`${f.name} is ${size(f.size)}. Each file must be 8 MB or smaller.`);
    else if (accepted.length >= max) problems.push(`You can attach up to ${max} files here.`);
    else accepted.push(f);
  }
  return { accepted, problems };
}

function FilePicker({ id, label, hint, files, setFiles, max, error, required }) {
  const [problems, setProblems] = useState([]);
  const input = useRef(null);
  const onPick = (e) => {
    const { accepted, problems: p } = checkFiles(files, Array.from(e.target.files || []), max);
    setFiles(accepted); setProblems([...new Set(p)]); e.target.value = '';
  };
  return (
    <div>
      <p id={`${id}-label`} className="mb-1.5 text-sm font-semibold text-forest">{label}{required && <span className="text-red-700"> *</span>}</p>
      <input ref={input} id={id} type="file" multiple accept="image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf,.heic,.heif" onChange={onPick} className="sr-only" aria-labelledby={`${id}-label`} aria-describedby={`${id}-hint`} />
      <button type="button" onClick={() => input.current?.click()} className="flex w-full flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-forest/30 bg-cream px-4 py-8 text-center text-forest transition hover:border-forest hover:bg-forest/5">
        <ImagePlus className="h-8 w-8" aria-hidden="true" /><span className="font-semibold">Choose photos or PDFs</span>
        <span id={`${id}-hint`} className="text-sm text-charcoal/70">{hint}</span>
      </button>
      {files.length > 0 && (
        <ul className="mt-3 space-y-2" aria-label={`${label} selected`}>
          {files.map((f, i) => (
            <li key={`${f.name}-${i}`} className="flex items-center gap-3 rounded-xl bg-white px-3 py-2 ring-1 ring-forest/10">
              <FileText className="h-5 w-5 shrink-0 text-forest" aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate text-sm font-medium">{f.name}</span><span className="text-xs text-charcoal/75">{size(f.size)}</span>
              <button type="button" onClick={() => setFiles(files.filter((_, j) => j !== i))} aria-label={`Remove ${f.name}`} className="rounded-full p-1.5 text-red-800 hover:bg-red-50"><Trash2 className="h-4 w-4" /></button>
            </li>
          ))}
        </ul>
      )}
      {problems.map((p) => <p key={p} role="alert" className="mt-2 text-sm font-medium text-red-700">{p}</p>)}
      {error && <p role="alert" className="mt-2 text-sm font-medium text-red-700">{error}</p>}
    </div>
  );
}

const Field = ({ id, label, error, hint, children }) => (
  <div>
    <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-forest">{label}</label>{children}
    {hint && !error && <p className="mt-1 text-xs text-charcoal/75">{hint}</p>}
    {error && <p id={`${id}-err`} role="alert" className="mt-1 flex items-center gap-1.5 text-sm font-medium text-red-700"><AlertCircle className="h-4 w-4" aria-hidden="true" />{error}</p>}
  </div>
);
const aria = (id, e) => ({ id, 'aria-invalid': Boolean(e), 'aria-describedby': e ? `${id}-err` : undefined });

export function validate(f, bills) {
  const e = {};
  if (!/^SP-[A-HJKMNP-Z2-9]{5}-[A-HJKMNP-Z2-9]{5}$/i.test(f.memberId.trim())) e.memberId = 'Enter your Member ID, like SP-ABCDE-12345.';
  if (!f.ownerName.trim()) e.ownerName = 'Enter the owner\u2019s name.';
  if (!f.petName.trim()) e.petName = 'Enter your pet\u2019s name.';
  if (!f.clinicName.trim()) e.clinicName = 'Enter the clinic name.';
  if (!f.clinicAddress.trim()) e.clinicAddress = 'Enter the clinic address.';
  if (!/^[0-9+()\-.\s]{7,20}$/.test(f.clinicPhone.trim())) e.clinicPhone = 'Enter a valid clinic phone number.';
  if (!/^\$?\d[\d,]*(\.\d{1,2})?$/.test(f.billAmount.trim()) || Number(f.billAmount.replace(/[$,]/g, '')) <= 0) e.billAmount = 'Enter the bill amount in dollars, like 125.50.';
  if (!bills.length) e.bills = 'Attach at least one photo or PDF of the veterinary bill.';
  return e;
}

export default function Assistance() {
  useNoIndex();
  const [f, setF] = useState({ memberId: '', ownerName: '', petName: '', clinicName: '', clinicAddress: '', clinicPhone: '', billAmount: '', description: '' });
  const [bills, setBills] = useState([]); const [extra, setExtra] = useState([]);
  const [errors, setErrors] = useState({}); const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false); const [progress, setProgress] = useState(0); const [done, setDone] = useState(null);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: k === 'memberId' ? e.target.value.toUpperCase() : e.target.value }));

  const submit = async (ev) => {
    ev.preventDefault();
    const er = validate(f, bills); setErrors(er); setFormError('');
    if (Object.keys(er).length) { document.getElementById(Object.keys(er)[0] === 'bills' ? 'bills' : Object.keys(er)[0])?.focus(); return; }
    const fd = new FormData();
    Object.entries({ ...f, memberId: f.memberId.trim(), billAmount: f.billAmount.trim() }).forEach(([k, v]) => fd.append(k, v));
    bills.forEach((b) => fd.append('bills', b)); extra.forEach((b) => fd.append('documents', b));
    setBusy(true); setProgress(0);
    try { setDone(await submitAssistance(fd, setProgress)); }
    catch (err) { const { message, fields } = apiError(err); setFormError(message); setErrors(fields); setBusy(false); }
  };

  if (done) {
    return (
      <section className="min-h-screen bg-cream-200 px-4 pb-24 pt-32">
        <div className="mx-auto max-w-2xl rounded-[2rem] bg-white p-8 shadow-lift md:p-12" aria-live="polite">
          <CheckCircle2 className="h-14 w-14 text-forest" aria-hidden="true" />
          <h1 className="mt-4 text-4xl font-semibold">We received your request</h1>
          <p className="mt-3 text-lg text-charcoal/80">Your request number is</p>
          <p className="my-2 inline-block rounded-2xl bg-forest px-5 py-3 font-display text-3xl font-semibold tracking-wider text-champagne" data-testid="request-number">{done.requestNumber}</p>
          <p className="mt-2 text-charcoal/70">Keep this number handy if you contact us.</p>
          <h2 className="mt-8 text-2xl font-semibold">What happens next</h2>
          <ol className="mt-3 list-decimal space-y-2 pl-6 text-charcoal/85"><li>A member of our team reviews your request and your bill.</li><li>We contact the veterinary clinic.</li><li>We keep you updated by email at each step.</li></ol>
          <p className="mt-6 rounded-2xl bg-champagne/30 px-5 py-4 text-forest">Submitting a request doesn&rsquo;t mean the bill has been approved or paid. We&rsquo;ll confirm each step with you.</p>
          <p className="mt-6 font-semibold text-forest">Need something faster? Reach us any time, 24/7.</p>
          <SupportButtons className="mt-3" />
          <Button to="/" variant="outline" className="mt-8">Back to home</Button>
        </div>
      </section>
    );
  }

  return (
    <section className="min-h-screen bg-cream-200 pb-24 pt-32">
      <div className="container-x max-w-3xl">
        <h1 className="text-4xl font-semibold md:text-5xl">Submit a vet bill</h1>
        <p className="mt-3 text-lg text-charcoal/75">For Saint Pets members. After your vet visit, send us your details and photos of the bill, and our team will take it from there. You can always call or text us instead, 24/7.</p>
        <form onSubmit={submit} noValidate className="mt-8 space-y-8 rounded-[2rem] bg-white p-6 shadow-lift md:p-10">
          {formError && <p role="alert" className="flex items-start gap-2 rounded-xl bg-red-50 px-4 py-3 font-medium text-red-900"><AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />{formError}</p>}
          <fieldset className="grid gap-5 sm:grid-cols-2">
            <legend className="mb-4 font-display text-2xl font-semibold text-forest">Your membership</legend>
            <div className="sm:col-span-2"><Field id="memberId" label="Member ID" error={errors.memberId} hint="It starts with SP- and is in your welcome email."><input className="input font-mono uppercase" autoComplete="off" value={f.memberId} onChange={set('memberId')} {...aria('memberId', errors.memberId)} /></Field></div>
            <Field id="ownerName" label="Owner name" error={errors.ownerName}><input className="input" autoComplete="name" value={f.ownerName} onChange={set('ownerName')} {...aria('ownerName', errors.ownerName)} /></Field>
            <Field id="petName" label="Pet name" error={errors.petName}><input className="input" value={f.petName} onChange={set('petName')} {...aria('petName', errors.petName)} /></Field>
          </fieldset>
          <fieldset className="grid gap-5 sm:grid-cols-2">
            <legend className="mb-4 font-display text-2xl font-semibold text-forest">Veterinary clinic</legend>
            <Field id="clinicName" label="Clinic name" error={errors.clinicName}><input className="input" value={f.clinicName} onChange={set('clinicName')} {...aria('clinicName', errors.clinicName)} /></Field>
            <Field id="clinicPhone" label="Clinic phone" error={errors.clinicPhone}><input className="input" type="tel" value={f.clinicPhone} onChange={set('clinicPhone')} {...aria('clinicPhone', errors.clinicPhone)} /></Field>
            <div className="sm:col-span-2"><Field id="clinicAddress" label="Clinic address or location" error={errors.clinicAddress}><input className="input" value={f.clinicAddress} onChange={set('clinicAddress')} {...aria('clinicAddress', errors.clinicAddress)} /></Field></div>
          </fieldset>
          <fieldset className="grid gap-5">
            <legend className="mb-4 font-display text-2xl font-semibold text-forest">The bill</legend>
            <div className="max-w-xs"><Field id="billAmount" label="Bill amount (USD)" error={errors.billAmount}><input className="input" inputMode="decimal" placeholder="125.50" value={f.billAmount} onChange={set('billAmount')} {...aria('billAmount', errors.billAmount)} /></Field></div>
            <Field id="description" label="What happened? (optional)"><textarea rows={3} className="input" maxLength={3000} value={f.description} onChange={set('description')} id="description" /></Field>
            <FilePicker id="bills" label="Photos or PDFs of the veterinary bill" required hint="JPG, PNG, WebP, HEIC or PDF. Up to 6 files, 8 MB each." files={bills} setFiles={setBills} max={6} error={errors.bills} />
            <FilePicker id="documents" label="Other supporting documents (optional)" hint="For example medical records. Up to 4 files, 8 MB each." files={extra} setFiles={setExtra} max={4} />
          </fieldset>
          {busy && <div role="progressbar" aria-label="Upload progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}><div className="h-3 overflow-hidden rounded-full bg-forest/10"><div className="h-full rounded-full bg-forest transition-[width]" style={{ width: `${progress}%` }} /></div><p className="mt-1 text-sm text-charcoal/70">{progress < 100 ? `Uploading… ${progress}%` : 'Finishing up…'}</p></div>}
          <button type="submit" disabled={busy} className="inline-flex w-full items-center justify-center rounded-full bg-forest px-8 py-4 text-lg font-semibold text-cream shadow-lift transition hover:bg-forest-700 disabled:opacity-60 sm:w-auto">{busy ? 'Sending…' : 'Send request'}</button>
        </form>
      </div>
    </section>
  );
}
