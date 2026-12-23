import { useRef } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Check, Users } from 'lucide-react';
import Button from '../components/Button';
import { useSite } from '../context/SiteContext';
import { formatCents } from '../utils/format';

function TiltCard({ children, className = '' }) {
  const ref = useRef(null);
  const reduce = useReducedMotion();
  const move = (e) => {
    if (reduce || e.pointerType !== 'mouse') return;
    const el = ref.current; const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width; const y = (e.clientY - r.top) / r.height;
    el.classList.add('is-moving');
    el.style.transform = `perspective(1000px) rotateX(${((0.5 - y) * 8).toFixed(2)}deg) rotateY(${((x - 0.5) * 10).toFixed(2)}deg) translateY(-6px)`;
    el.style.setProperty('--mx', `${x * 100}%`); el.style.setProperty('--my', `${y * 100}%`);
  };
  const leave = () => { const el = ref.current; el.classList.remove('is-moving'); el.style.transform = ''; };
  return <div ref={ref} onPointerMove={move} onPointerLeave={leave} className={`tilt relative ${className}`}>{children}<span className="glare" aria-hidden="true" /></div>;
}

function billingNote(model, plan) {
  if (model === 'monthly') return `Billed ${formatCents(plan.monthlyPriceCents)} each month for ${plan.durationMonths} months.`;
  if (model === 'upfront') return `Billed once: ${formatCents(plan.fullTermPriceCents)} for the full ${plan.durationMonths} months.`;
  return 'Your billing option is confirmed at checkout.';
}

export default function Plans() {
  const { plans, billingModel, discount, failed } = useSite();
  const reduce = useReducedMotion();
  return (
    <section id="plans" aria-labelledby="plans-title" className="dark-surface relative isolate overflow-hidden bg-forest py-20 text-cream md:py-28">
      <div aria-hidden="true" className="absolute -left-40 top-10 -z-10 h-[34rem] w-[34rem] rounded-full bg-forest-700/70 blur-3xl" />
      <div aria-hidden="true" className="absolute -right-40 bottom-0 -z-10 h-[30rem] w-[30rem] rounded-full bg-champagne/15 blur-3xl" />
      <div className="container-x">
        <div className="mx-auto max-w-2xl text-center">
          <h2 id="plans-title" className="text-4xl font-semibold md:text-5xl">Membership plans</h2>
          <p className="mt-4 text-lg text-cream/80">Every plan is $39.99 a month. Choose how long you want to be covered.</p>
        </div>

        {plans ? (
          <ul className="mt-14 grid gap-6 md:grid-cols-3 lg:gap-8" style={{ perspective: '1200px' }}>
            {plans.map((p, i) => (
              <motion.li key={p.key} initial={reduce ? false : { opacity: 0, y: 40 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-10% 0px' }} transition={{ duration: 0.7, delay: i * 0.1, ease: [0.22, 1, 0.36, 1] }}>
                <TiltCard className="glass flex h-full flex-col rounded-[1.75rem] p-7 shadow-glow md:p-8">
                  <div className="flex items-end gap-3">
                    <span className="font-display text-7xl font-semibold leading-none text-champagne">{p.durationMonths}</span>
                    <span className="pb-2 text-xl text-cream/90">months</span>
                  </div>
                  <h3 className="mt-2 text-xl font-semibold">{p.name}</h3>
                  <p className="mt-6"><span className="font-display text-4xl font-semibold">{formatCents(p.monthlyPriceCents)}</span><span className="text-cream/80">/month</span></p>
                  <p className="mt-1 text-sm text-cream/80">Full-term total {formatCents(p.fullTermPriceCents)}</p>
                  <p className="mt-3 rounded-xl bg-forest-950/40 px-3 py-2 text-sm text-cream/90">{billingNote(billingModel, p)}</p>
                  <ul className="mt-6 space-y-3 text-[15px]">
                    {p.features.map((f) => (
                      <li key={f} className="flex items-start gap-3"><Check className="mt-0.5 h-5 w-5 shrink-0 text-champagne" aria-hidden="true" /><span>{f}</span></li>
                    ))}
                  </ul>
                  <Button to={`/join?plan=${p.key}`} variant="gold" className="mt-8 w-full" aria-label={`Select plan: ${p.name}`}>Select plan</Button>
                </TiltCard>
              </motion.li>
            ))}
          </ul>
        ) : (
          <p className="mt-14 text-center text-cream/80" role="status">{failed ? 'Plans are unavailable right now. Please check back shortly.' : 'Loading plans…'}</p>
        )}

        <p className="mx-auto mt-10 flex max-w-2xl items-start justify-center gap-3 text-center text-cream/85">
          <Users className="mt-0.5 h-5 w-5 shrink-0 text-champagne" aria-hidden="true" />
          <span>
            Registering two or more pets? Multiple-pet discounts apply automatically and are shown before you pay.
            {discount && <> Currently {discount.type === 'percent' ? `${discount.value}% off` : `${formatCents(discount.value)} off each month`} {discount.appliesTo === 'additional_pets' ? 'for each additional pet' : 'for every pet'}.</>}
          </span>
        </p>
      </div>
    </section>
  );
}
