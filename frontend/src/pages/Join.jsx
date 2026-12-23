import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertCircle, Check, Lock, Plus, Trash2 } from 'lucide-react';
import { useSite } from '../context/SiteContext';
import { apiError, getQuote, registerMember } from '../services/api';
import { formatCents } from '../utils/format';
import Button from '../components/Button';

const STEPS = ['Plan', 'About you', 'Your pets', 'Review and pay'];
const emptyPet = () => ({ name: '', animalType: '', breed: '', age: '' });

function Field({ id, label, error, hint, children }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-forest">{label}</label>
      {children}
      {hint && !error && <p className="mt-1 text-sm text-charcoal/75">{hint}</p>}
      {error && <p id={`${id}-err`} role="alert" className="mt-1 flex items-center gap-1.5 text-sm font-medium text-red-700"><AlertCircle className="h-4 w-4" aria-hidden="true" />{error}</p>}
    </div>
  );
}
const ctl = (id, error) => ({ id, 'aria-invalid': Boolean(error), 'aria-describedby': error ? `${id}-err` : undefined });

export function validate(step, { planKey, owner, pets, accepted }) {
  const e = {};
  if (step >= 0 && !planKey) e.planKey = 'Choose a plan to continue.';
  if (step >= 1) {
    if (!owner.fullName.trim()) e['owner.fullName'] = 'Enter your full name.';
    if (!/^\S+@\S+\.\S+$/.test(owner.email)) e['owner.email'] = 'Enter a valid email address.';
    if (!/^[0-9+()\-.\s]{7,20}$/.test(owner.phone)) e['owner.phone'] = 'Enter a valid phone number.';
    if (!owner.city.trim()) e['owner.address.city'] = 'Enter your city.';
    if (!owner.state.trim()) e['owner.address.state'] = 'Enter your state.';
    if (!/^\d{5}(-\d{4})?$/.test(owner.zip)) e['owner.address.zip'] = 'Enter a 5-digit ZIP code.';
  }
  if (step >= 2) {
    pets.forEach((p, i) => {
      if (!p.name.trim()) e[`pets.${i}.name`] = 'Enter your pet\u2019s name.';
      if (!p.animalType.trim()) e[`pets.${i}.animalType`] = 'Enter the kind of animal.';
    });
  }
  if (step >= 3 && !accepted) e.acceptTerms = 'Please accept the terms to continue.';
  return e;
}

export default function Join() {
  const { plans, billingModel, settings, discount } = useSite();
  const [params] = useSearchParams();
  const [step, setStep] = useState(0);
  const [planKey, setPlanKey] = useState(params.get('plan') || '');
  const [owner, setOwner] = useState({ fullName: '', email: '', phone: '', line1: '', city: '', state: '', zip: '' });
  const [pets, setPets] = useState([emptyPet()]);
  const [accepted, setAccepted] = useState(false);
  const [errors, setErrors] = useState({});
  const [quote, setQuote] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const heading = useRef(null);

  const plan = useMemo(() => plans?.find((p) => p.key === planKey), [plans, planKey]);
  const open = settings?.checkoutOpen;

  useEffect(() => { heading.current?.focus(); }, [step]);

  useEffect(() => {
    if (!planKey || step < 2) return undefined;
    let live = true;
    getQuote(planKey, pets.length).then((q) => live && setQuote(q)).catch(() => live && setQuote(null));
    return () => { live = false; };
  }, [planKey, pets.length, step]);

  const setO = (k) => (e) => setOwner((o) => ({ ...o, [k]: e.target.value }));
  const setP = (i, k) => (e) => setPets((ps) => ps.map((p, j) => (j === i ? { ...p, [k]: e.target.value } : p)));
  const data = { planKey, owner, pets, accepted };

  const next = () => {
    const e = validate(step, data);
    const own = Object.fromEntries(Object.entries(e).filter(([k]) => stepOf(k) === step));
    setErrors(own);
    if (Object.keys(own).length === 0) setStep((s) => s + 1);
  };
  const stepOf = (k) => (k === 'planKey' ? 0 : k.startsWith('owner') ? 1 : k.startsWith('pets') ? 2 : 3);

  const submit = async (ev) => {
    ev.preventDefault();
    const e = validate(3, data);
    setErrors(e);
    if (Object.keys(e).length) { setStep(Math.min(...Object.keys(e).map(stepOf))); return; }
    setSubmitting(true); setFormError('');
    try {
      const res = await registerMember({
        planKey, acceptTerms: true,
        owner: { fullName: owner.fullName, email: owner.email, phone: owner.phone, address: { line1: owner.line1 || undefined, city: owner.city, state: owner.state, zip: owner.zip } },
        pets: pets.map((p) => ({ name: p.name, animalType: p.animalType, breed: p.breed || undefined, age: p.age || undefined })),
      });
      window.location.assign(res.checkoutUrl); // hand off to Stripe's hosted checkout
    } catch (err) {
      const { message, fields } = apiError(err);
      setFormError(message); setErrors(fields);
      const keys = Object.keys(fields);
      if (keys.length) setStep(Math.min(...keys.map(stepOf)));
      setSubmitting(false);
    }
  };

  const billingText = billingModel === 'monthly' ? 'Billed monthly through Stripe' : billingModel === 'upfront' ? 'One payment for the full term, through Stripe' : '';

  return (
    <section className="min-h-screen bg-cream-200 pb-24 pt-32">
      <div className="container-x max-w-4xl">
        <h1 ref={heading} tabIndex={-1} className="text-4xl font-semibold outline-none md:text-5xl">Join Saint Pets</h1>
        <p className="mt-3 text-lg text-charcoal/75">Four short steps. You&rsquo;ll pay on Stripe&rsquo;s secure page, and your Member ID appears as soon as payment is confirmed.</p>

        {settings && !open && (
          <p role="status" className="mt-6 flex items-start gap-3 rounded-2xl bg-champagne/30 px-5 py-4 text-forest">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            Registration isn&rsquo;t open yet. You can look around, but checkout is unavailable until we launch.
          </p>
        )}

        <ol className="mt-8 flex gap-2" aria-label="Progress">
          {STEPS.map((s, i) => (
            <li key={s} aria-current={i === step ? 'step' : undefined} className="flex-1">
              <div className={`h-1.5 rounded-full ${i <= step ? 'bg-forest' : 'bg-forest/15'}`} />
              <p className={`mt-2 hidden text-sm sm:block ${i === step ? 'font-semibold text-forest' : 'text-charcoal/75'}`}>{i + 1}. {s}</p>
            </li>
          ))}
        </ol>
        <p className="mt-2 text-sm font-semibold text-forest sm:hidden">Step {step + 1} of 4: {STEPS[step]}</p>

        <form onSubmit={submit} noValidate className="mt-8 rounded-[2rem] bg-white p-6 shadow-lift md:p-10">
          {formError && <p role="alert" className="mb-6 flex items-start gap-2 rounded-xl bg-red-50 px-4 py-3 font-medium text-red-800"><AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />{formError}</p>}

          {step === 0 && (
            <fieldset>
              <legend className="mb-4 font-display text-2xl font-semibold text-forest">Choose your plan</legend>
              {!plans ? <p role="status">Loading plans…</p> : (
                <div className="grid gap-3 sm:grid-cols-3">
                  {plans.map((p) => (
                    <label key={p.key} className={`cursor-pointer rounded-2xl border-2 p-5 transition has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-champagne/50 ${planKey === p.key ? 'border-forest bg-forest/5' : 'border-forest/15 hover:border-forest/40'}`}>
                      <input type="radio" name="plan" value={p.key} checked={planKey === p.key} onChange={() => setPlanKey(p.key)} className="sr-only" />
                      <span className="flex items-center justify-between"><span className="font-display text-4xl font-semibold text-forest">{p.durationMonths}<span className="text-lg"> mo</span></span>{planKey === p.key && <Check className="h-6 w-6 rounded-full bg-forest p-1 text-cream" aria-hidden="true" />}</span>
                      <span className="mt-2 block font-semibold">{formatCents(p.monthlyPriceCents)}/month</span>
                      <span className="block text-sm text-charcoal/70">Full term {formatCents(p.fullTermPriceCents)}</span>
                    </label>
                  ))}
                </div>
              )}
              {errors.planKey && <p role="alert" className="mt-3 text-sm font-medium text-red-700">{errors.planKey}</p>}
            </fieldset>
          )}

          {step === 1 && (
            <fieldset className="grid gap-5 sm:grid-cols-2">
              <legend className="mb-4 font-display text-2xl font-semibold text-forest sm:col-span-2">About you</legend>
              <div className="sm:col-span-2"><Field id="fullName" label="Full name" error={errors['owner.fullName']}><input className="input" autoComplete="name" value={owner.fullName} onChange={setO('fullName')} {...ctl('fullName', errors['owner.fullName'])} /></Field></div>
              <Field id="email" label="Email address" error={errors['owner.email']} hint="Your Member ID and receipts are sent here."><input className="input" type="email" autoComplete="email" value={owner.email} onChange={setO('email')} {...ctl('email', errors['owner.email'])} /></Field>
              <Field id="phone" label="Phone number" error={errors['owner.phone']}><input className="input" type="tel" autoComplete="tel" value={owner.phone} onChange={setO('phone')} {...ctl('phone', errors['owner.phone'])} /></Field>
              <div className="sm:col-span-2"><Field id="line1" label="Street address (optional)"><input className="input" autoComplete="street-address" value={owner.line1} onChange={setO('line1')} id="line1" /></Field></div>
              <Field id="city" label="City" error={errors['owner.address.city']}><input className="input" autoComplete="address-level2" value={owner.city} onChange={setO('city')} {...ctl('city', errors['owner.address.city'])} /></Field>
              <div className="grid grid-cols-2 gap-5">
                <Field id="state" label="State" error={errors['owner.address.state']}><input className="input" autoComplete="address-level1" value={owner.state} onChange={setO('state')} {...ctl('state', errors['owner.address.state'])} /></Field>
                <Field id="zip" label="ZIP code" error={errors['owner.address.zip']}><input className="input" inputMode="numeric" autoComplete="postal-code" value={owner.zip} onChange={setO('zip')} {...ctl('zip', errors['owner.address.zip'])} /></Field>
              </div>
            </fieldset>
          )}

          {step === 2 && (
            <fieldset>
              <legend className="mb-2 font-display text-2xl font-semibold text-forest">Your pets</legend>
              <p className="mb-5 text-charcoal/70">Add every pet you want to register. {discount ? 'Your multiple-pet discount is applied automatically.' : 'Households with two or more pets receive a discount, shown before you pay.'}</p>
              <div className="space-y-5">
                {pets.map((p, i) => (
                  <div key={i} className="rounded-2xl border border-forest/15 p-5">
                    <div className="mb-4 flex items-center justify-between"><h2 className="font-display text-xl font-semibold">Pet {i + 1}</h2>
                      {pets.length > 1 && <button type="button" onClick={() => setPets((ps) => ps.filter((_, j) => j !== i))} className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold text-red-800 hover:bg-red-50" aria-label={`Remove pet ${i + 1}`}><Trash2 className="h-4 w-4" aria-hidden="true" />Remove</button>}
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field id={`pn${i}`} label="Pet name" error={errors[`pets.${i}.name`]}><input className="input" value={p.name} onChange={setP(i, 'name')} {...ctl(`pn${i}`, errors[`pets.${i}.name`])} /></Field>
                      <Field id={`pt${i}`} label="Kind of animal" error={errors[`pets.${i}.animalType`]}><input className="input" list="animal-types" placeholder="Dog, cat, or other" value={p.animalType} onChange={setP(i, 'animalType')} {...ctl(`pt${i}`, errors[`pets.${i}.animalType`])} /></Field>
                      <Field id={`pb${i}`} label="Breed (optional)"><input className="input" value={p.breed} onChange={setP(i, 'breed')} id={`pb${i}`} /></Field>
                      <Field id={`pa${i}`} label="Age (optional)"><input className="input" value={p.age} onChange={setP(i, 'age')} id={`pa${i}`} /></Field>
                    </div>
                  </div>
                ))}
              </div>
              <datalist id="animal-types"><option value="Dog" /><option value="Cat" /></datalist>
              {pets.length < 20 && <button type="button" onClick={() => setPets((ps) => [...ps, emptyPet()])} className="mt-5 inline-flex items-center gap-2 rounded-full border-2 border-dashed border-forest/40 px-5 py-3 font-semibold text-forest hover:bg-forest/5"><Plus className="h-5 w-5" aria-hidden="true" />Add another pet</button>}
            </fieldset>
          )}

          {step === 3 && (
            <div>
              <h2 className="mb-5 font-display text-2xl font-semibold text-forest">Review your order</h2>
              <dl className="space-y-3 rounded-2xl bg-cream p-5">
                <div className="flex justify-between gap-4"><dt>{plan?.name}</dt><dd className="font-semibold">{formatCents(plan?.monthlyPriceCents)}/month</dd></div>
                <div className="flex justify-between gap-4"><dt>Pets registered</dt><dd className="font-semibold">{pets.length}</dd></div>
                {quote ? (
                  <>
                    <div className="flex justify-between gap-4"><dt>Monthly subtotal</dt><dd>{formatCents(quote.quote.subtotalMonthlyCents)}</dd></div>
                    {quote.quote.discountMonthlyCents > 0 && <div className="flex justify-between gap-4 text-forest-700"><dt>Multiple-pet discount</dt><dd>&minus;{formatCents(quote.quote.discountMonthlyCents)}/month</dd></div>}
                    <div className="flex justify-between gap-4 border-t border-forest/15 pt-3 text-lg"><dt className="font-semibold">Due today</dt><dd className="font-display text-2xl font-semibold text-forest">{quote.amountDueNowCents != null ? formatCents(quote.amountDueNowCents) : 'Shown at checkout'}</dd></div>
                    <p className="text-sm text-charcoal/70">{billingText || 'Your billing option is confirmed at checkout.'}. Full-term total {formatCents(quote.quote.fullTermTotalCents)}.</p>
                  </>
                ) : <p role="status" className="text-charcoal/70">Calculating your total…</p>}
              </dl>
              <label className="mt-6 flex cursor-pointer items-start gap-3">
                <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} className="mt-1 h-5 w-5 accent-forest" aria-invalid={Boolean(errors.acceptTerms)} aria-describedby={errors.acceptTerms ? 'terms-err' : undefined} />
                <span>I agree to the <a className="font-semibold underline" href="/terms" target="_blank" rel="noreferrer">Terms and Conditions</a>, <a className="font-semibold underline" href="/membership-terms" target="_blank" rel="noreferrer">Membership Terms</a> and <a className="font-semibold underline" href="/privacy" target="_blank" rel="noreferrer">Privacy Policy</a>.</span>
              </label>
              {errors.acceptTerms && <p id="terms-err" role="alert" className="mt-2 text-sm font-medium text-red-700">{errors.acceptTerms}</p>}
              <p className="mt-5 flex items-center gap-2 text-sm text-charcoal/70"><Lock className="h-4 w-4" aria-hidden="true" />You&rsquo;ll enter card details on Stripe&rsquo;s secure page. We never see or store your card number.</p>
            </div>
          )}

          <div className="mt-8 flex items-center justify-between gap-3">
            {step > 0 ? <Button variant="outline" onClick={() => setStep((s) => s - 1)}>Back</Button> : <span />}
            {step < 3
              ? <Button variant="primary" onClick={next}>Continue</Button>
              : <button type="submit" disabled={submitting || !open} className="inline-flex items-center justify-center gap-2 rounded-full bg-forest px-8 py-4 text-lg font-semibold text-cream shadow-lift transition hover:bg-forest-700 disabled:cursor-not-allowed disabled:opacity-60"><Lock className="h-5 w-5" aria-hidden="true" />{submitting ? 'Opening secure checkout…' : 'Pay securely'}</button>}
          </div>
        </form>
      </div>
    </section>
  );
}
