import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, CheckCircle2, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { apiError } from '../services/api';

/* ---------- data hooks ---------- */
export function useAsync(fn, deps) {
  const [state, setState] = useState({ loading: true, data: null, error: '' });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    setState((s) => ({ ...s, loading: true, error: '' }));
    fn().then((data) => live && setState({ loading: false, data, error: '' }))
      .catch((e) => live && setState((s) => ({ loading: false, data: s.data, error: apiError(e).message })));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  return { ...state, reload: useCallback(() => setTick((t) => t + 1), []) };
}

export function useDebounced(value, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

/* ---------- toasts ---------- */
const ToastCtx = createContext(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const push = useCallback((message, type = 'success') => {
    const id = Math.random().toString(36).slice(2);
    setItems((l) => [...l, { id, message, type }]);
    setTimeout(() => setItems((l) => l.filter((x) => x.id !== id)), 5000);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="fixed bottom-4 right-4 z-[80] flex max-w-sm flex-col gap-2" role="status" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={`flex items-start gap-3 rounded-2xl px-4 py-3 text-sm font-medium shadow-lift ${t.type === 'error' ? 'bg-red-800 text-white' : 'bg-forest text-cream'}`}>
            {t.type === 'error' ? <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" /> : <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-champagne" aria-hidden="true" />}
            {t.message}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

/* ---------- small building blocks ---------- */
export const money = (c) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format((c || 0) / 100);
export const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }) : '—');

export function PageHeader({ title, subtitle, children }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div><h1 className="text-3xl font-semibold md:text-4xl">{title}</h1>{subtitle && <p className="mt-1 max-w-2xl text-charcoal/70">{subtitle}</p>}</div>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

export const Card = ({ className = '', children, ...p }) => <div className={`min-w-0 rounded-3xl bg-white p-5 shadow-lift md:p-6 ${className}`} {...p}>{children}</div>;

const BADGE = {
  active: 'bg-sage/60 text-forest', succeeded: 'bg-sage/60 text-forest',
  pending: 'bg-champagne/40 text-forest', past_due: 'bg-orange-100 text-orange-900', partially_refunded: 'bg-orange-100 text-orange-900',
  expired: 'bg-charcoal/10 text-charcoal', cancelled: 'bg-charcoal/10 text-charcoal', canceled: 'bg-charcoal/10 text-charcoal', inactive: 'bg-charcoal/10 text-charcoal',
  refunded: 'bg-red-100 text-red-900', failed: 'bg-red-100 text-red-900',
};
export function StatusBadge({ status }) {
  return <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${BADGE[status] || 'bg-charcoal/10'}`}>{String(status || '—').replace('_', ' ')}</span>;
}

export function ErrorNote({ message, onRetry }) {
  if (!message) return null;
  return (
    <p role="alert" className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl bg-red-50 px-4 py-3 font-medium text-red-900">
      <AlertCircle className="h-5 w-5 shrink-0" aria-hidden="true" />{message}
      {onRetry && <button type="button" onClick={onRetry} className="ml-auto rounded-full border border-red-900/30 px-3 py-1 text-sm hover:bg-red-100">Try again</button>}
    </p>
  );
}

export function Empty({ title, children }) {
  return <div className="px-4 py-14 text-center"><p className="font-display text-xl font-semibold text-forest">{title}</p>{children && <p className="mx-auto mt-2 max-w-md text-charcoal/70">{children}</p>}</div>;
}

/** Table wrapper: scrolls sideways on small screens instead of squashing. */
export function Table({ head, children, loading, empty, caption }) {
  return (
    <div role="region" aria-label={caption} tabIndex={0} className={`relative overflow-x-auto rounded-2xl ring-1 ring-forest/10 ${loading ? 'opacity-60 transition-opacity' : ''}`} aria-busy={loading}>
      <table className="w-full min-w-[720px] text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-cream text-forest"><tr>{head.map((h, i) => <th key={`${h}-${i}`} scope="col" className="whitespace-nowrap px-4 py-3 font-semibold">{h || <span className="sr-only">Actions</span>}</th>)}</tr></thead>
        <tbody className="divide-y divide-forest/10 bg-white">{children}</tbody>
      </table>
      {empty}
    </div>
  );
}
export const Td = ({ children, className = '' }) => <td className={`px-4 py-3 align-top ${className}`}>{children}</td>;
export const MemberLink = ({ member }) => (member ? <Link to={`/admin/members/${member.id}`} className="font-semibold text-forest underline-offset-2 hover:underline">{member.fullName}</Link> : <span>—</span>);

export function Pagination({ page, pages, total, onPage }) {
  if (!total) return null;
  return (
    <nav aria-label="Pagination" className="mt-4 flex items-center justify-between gap-3 text-sm">
      <p className="text-charcoal/70">{total} {total === 1 ? 'result' : 'results'}</p>
      <div className="flex items-center gap-2">
        <button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)} className="inline-flex items-center gap-1 rounded-full border border-forest/30 px-3 py-1.5 font-semibold text-forest hover:bg-forest/5 disabled:opacity-40"><ChevronLeft className="h-4 w-4" aria-hidden="true" />Previous</button>
        <span aria-current="page">Page {page} of {pages}</span>
        <button type="button" disabled={page >= pages} onClick={() => onPage(page + 1)} className="inline-flex items-center gap-1 rounded-full border border-forest/30 px-3 py-1.5 font-semibold text-forest hover:bg-forest/5 disabled:opacity-40">Next<ChevronRight className="h-4 w-4" aria-hidden="true" /></button>
      </div>
    </nav>
  );
}

export function Btn({ variant = 'primary', className = '', ...p }) {
  const v = { primary: 'bg-forest text-cream hover:bg-forest-700', ghost: 'border border-forest/30 text-forest hover:bg-forest/5', danger: 'bg-red-800 text-white hover:bg-red-900', gold: 'bg-champagne text-forest hover:bg-champagne-300' }[variant];
  return <button type="button" className={`inline-flex items-center justify-center gap-2 rounded-full px-4 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${v} ${className}`} {...p} />;
}

export function Field({ id, label, error, hint, children }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-forest">{label}</label>
      {children}
      {hint && !error && <p className="mt-1 text-xs text-charcoal/75">{hint}</p>}
      {error && <p id={`${id}-err`} role="alert" className="mt-1 text-sm font-medium text-red-700">{error}</p>}
    </div>
  );
}

/** Accessible modal: focus moves in, Esc and backdrop close it, focus returns on close. */
export function Modal({ title, onClose, children, wide = false }) {
  const ref = useRef(null);
  useEffect(() => {
    const prev = document.activeElement;
    ref.current?.querySelector('input,select,textarea,button')?.focus();
    const esc = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => { window.removeEventListener('keydown', esc); prev?.focus?.(); };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[70] grid place-items-center bg-forest-950/60 p-4 backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label={title} className={`max-h-[90vh] w-full overflow-y-auto rounded-3xl bg-white p-6 shadow-lift md:p-8 ${wide ? 'max-w-2xl' : 'max-w-lg'}`}>
        <div className="mb-5 flex items-start justify-between gap-4"><h2 className="text-2xl font-semibold">{title}</h2><button type="button" onClick={onClose} aria-label="Close" className="rounded-full p-1.5 hover:bg-forest/10"><X className="h-5 w-5" /></button></div>
        {children}
      </div>
    </div>
  );
}
