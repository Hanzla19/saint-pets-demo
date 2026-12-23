import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { AlertCircle, Lock } from 'lucide-react';
import { apiError, getQuote, getRenewal, startRenewal } from '../services/api';
import { formatCents, formatDate } from '../utils/format';
import useNoIndex from '../hooks/useNoIndex';
import Button from '../components/Button';

export default function Renew() {
  useNoIndex();
  const { token } = useParams();
  const [info, setInfo] = useState(null); const [loadError, setLoadError] = useState('');
  const [planKey, setPlanKey] = useState(''); const [picked, setPicked] = useState([]);
  const [quote, setQuote] = useState(null); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    getRenewal(token).then((d) => { if (!live) return; setInfo(d); setPlanKey(d.defaultPlanKey || d.plans[0]?.key || ''); setPicked(d.pets.map((p) => p.id)); })
      .catch((e) => live && setLoadError(apiError(e).message));
    return () => { live = false; };
  }, [token]);

  useEffect(() => {
    if (!info || !planKey || !picked.length) { setQuote(null); return undefined; }
    let live = true;
    getQuote(planKey, picked.length).then((q) => live && setQuote(q)).catch(() => live && setQuote(null));
    return () => { live = false; };
  }, [info, planKey, picked.length]);

  const toggle = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const note = useMemo(() => (info?.billingModel === 'monthly' ? 'Billed monthly through Stripe' : info?.billingModel === 'upfront' ? 'One payment for the full term, through Stripe' : ''), [info]);

  const pay = async () => {
    if (!picked.length) { setError('Choose at least one pet to renew.'); return; }
    setBusy(true); setError('');
    try { const r = await startRenewal(token, { planKey, petIds: picked }); window.location.assign(r.checkoutUrl); }
    catch (e) { setError(apiError(e).message); setBusy(false); }
  };

  if (loadError) {
    return (
      <section className="grid min-h-screen place-items-center bg-cream-200 px-4 pt-28"><div className="max-w-lg rounded-[2rem] bg-white p-10 text-center shadow-lift">
        <AlertCircle className="mx-auto h-12 w-12 text-red-700" aria-hidden="true" /><h1 className="mt-4 text-3xl font-semibold">We can&rsquo;t open this link</h1>
        <p role="alert" className="mt-3 text-charcoal/80">{loadError}</p><Button to="/" className="mt-8">Back to home</Button></div></section>
    );
  }
  if (!info) return <section className="grid min-h-screen place-items-center bg-cream-200 pt-28" role="status">Loading your membership…</section>;

  return (
    <section className="min-h-screen bg-cream-200 pb-24 pt-32">
      <div className="container-x max-w-3xl">
        <h1 className="text-4xl font-semibold md:text-5xl">Renew your membership</h1>
        <p className="mt-3 text-lg text-charcoal/75">Hi {info.firstName}. Your {info.current.plan} {info.current.status === 'active' ? `ends on ${formatDate(info.current.endDate)}` : `ended on ${formatDate(info.current.endDate)}`}.
          {info.current.status === 'active' ? ' Renew now and your new term begins right when this one ends.' : ' Renew now and your new term starts today.'}</p>
        {!info.checkoutOpen && <p role="status" className="mt-6 rounded-2xl bg-champagne/30 px-5 py-4 text-forest">Renewals aren&rsquo;t open yet. Please check back soon or contact our team.</p>}

        <div className="mt-8 space-y-8 rounded-[2rem] bg-white p-6 shadow-lift md:p-10">
          <fieldset><legend className="mb-3 font-display text-2xl font-semibold text-forest">Choose your plan</legend>
            <div className="grid gap-3 sm:grid-cols-3">
              {info.plans.map((p) => (
                <label key={p.key} className={`cursor-pointer rounded-2xl border-2 p-4 has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-champagne/50 ${planKey === p.key ? 'border-forest bg-forest/5' : 'border-forest/15'}`}>
                  <input type="radio" name="plan" className="sr-only" checked={planKey === p.key} onChange={() => setPlanKey(p.key)} />
                  <span className="font-display text-3xl font-semibold text-forest">{p.durationMonths} months</span><span className="block text-sm text-charcoal/70">{formatCents(p.monthlyPriceCents)}/month</span>
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset><legend className="mb-3 font-display text-2xl font-semibold text-forest">Pets to renew</legend>
            <ul className="space-y-2">{info.pets.map((p) => (
              <li key={p.id}><label className="flex cursor-pointer items-center gap-3 rounded-xl border border-forest/15 px-4 py-3"><input type="checkbox" className="h-5 w-5 accent-forest" checked={picked.includes(p.id)} onChange={() => toggle(p.id)} /><span className="font-semibold">{p.name}</span><span className="text-sm text-charcoal/75">{p.animalType}</span></label></li>
            ))}</ul>
          </fieldset>
          <div className="rounded-2xl bg-cream p-5" aria-live="polite">
            {quote ? (<>
              <div className="flex justify-between"><span>{picked.length} {picked.length === 1 ? 'pet' : 'pets'}</span><span>{formatCents(quote.quote.subtotalMonthlyCents)}/month</span></div>
              {quote.quote.discountMonthlyCents > 0 && <div className="flex justify-between text-forest-700"><span>Multiple-pet discount</span><span>&minus;{formatCents(quote.quote.discountMonthlyCents)}/month</span></div>}
              <div className="mt-3 flex items-baseline justify-between border-t border-forest/15 pt-3"><span className="font-semibold">Due today</span><span className="font-display text-3xl font-semibold text-forest">{quote.amountDueNowCents != null ? formatCents(quote.amountDueNowCents) : 'Shown at checkout'}</span></div>
              <p className="mt-1 text-sm text-charcoal/70">{note && `${note}. `}Full-term total {formatCents(quote.quote.fullTermTotalCents)}.</p>
            </>) : <p className="text-charcoal/70">{picked.length ? 'Calculating your total…' : 'Choose at least one pet.'}</p>}
          </div>
          {error && <p role="alert" className="flex items-start gap-2 rounded-xl bg-red-50 px-4 py-3 font-medium text-red-900"><AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />{error}</p>}
          <button type="button" onClick={pay} disabled={busy || !info.checkoutOpen || !picked.length} className="inline-flex items-center gap-2 rounded-full bg-forest px-8 py-4 text-lg font-semibold text-cream shadow-lift hover:bg-forest-700 disabled:opacity-60"><Lock className="h-5 w-5" aria-hidden="true" />{busy ? 'Opening secure checkout…' : 'Renew securely'}</button>
          <p className="text-sm text-charcoal/70">You&rsquo;ll pay on Stripe&rsquo;s secure page. We never see or store your card number.</p>
        </div>
      </div>
    </section>
  );
}
