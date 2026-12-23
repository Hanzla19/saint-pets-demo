import { useRef } from 'react';
import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion';
import { BadgeCheck, CalendarClock, ClipboardCheck, HandCoins, Headset, Receipt, Stethoscope } from 'lucide-react';
import Button from '../components/Button';
import { useSite } from '../context/SiteContext';

export default function HowItWorks() {
  const { assistancePercent, reuseWaitDays } = useSite();
  const listRef = useRef(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: listRef, offset: ['start 65%', 'end 55%'] });
  const fill = useTransform(scrollYProgress, [0, 1], ['0%', '100%']);

  const steps = [
    { icon: Stethoscope, title: 'Visit any veterinarian', text: 'Whenever your pet needs attention, take it to any veterinarian of your choice.' },
    { icon: ClipboardCheck, title: 'Get your pet checked', text: 'Once you arrive, the veterinarian examines your pet and provides the cost of the visit or treatment.' },
    { icon: Headset, title: 'Contact our 24/7 team', text: 'Call or text Saint Pets. A live human representative will attend to your request.' },
    { icon: BadgeCheck, title: 'Provide your membership details', text: 'Tell us:', list: ['Member ID number', 'Pet name', 'Owner name'] },
    { icon: Receipt, title: 'Submit the veterinary information', text: 'Send us:', list: ['Photos of the veterinary bills', 'Veterinary clinic name', 'Clinic location or address', 'Clinic phone number', 'Supporting documents, if required'] },
    { icon: HandCoins, title: 'We handle the bill', text: `Saint Pets contacts the veterinary clinic and handles up to ${assistancePercent}% of the eligible bill within minutes, according to the membership terms and approval process.`, hero: true },
    { icon: CalendarClock, title: 'Use your membership again', text: `After ${reuseWaitDays} days, the member becomes eligible to use the membership again, with no stated price limit, subject to the approved membership terms.` },
  ];

  return (
    <section id="how-it-works" aria-labelledby="how-title" className="section-y">
      <div className="container-x grid gap-12 lg:grid-cols-12 lg:gap-16">
        <div className="lg:col-span-5">
          <div className="lg:sticky lg:top-28">
            <h2 id="how-title" className="text-4xl font-semibold leading-tight md:text-5xl">HOW IT WORKS</h2>
            <p className="mt-5 max-w-md text-lg leading-relaxed text-charcoal/80">Seven simple steps from the vet&rsquo;s exam room to a settled bill. You choose the vet. We make the calls.</p>
            <Button to="/join" variant="primary" className="mt-8">Join Saint Pets</Button>
          </div>
        </div>

        <ol ref={listRef} className="relative lg:col-span-7">
          <span aria-hidden="true" className="absolute bottom-6 left-6 top-6 w-0.5 rounded bg-forest/15" />
          <motion.span aria-hidden="true" style={{ height: reduce ? '100%' : fill }} className="absolute left-6 top-6 w-0.5 max-h-[calc(100%-3rem)] rounded bg-forest" />
          {steps.map((s, i) => {
            const Icon = s.icon;
            return (
              <motion.li key={s.title} initial={reduce ? false : { opacity: 0.35, x: 24 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true, margin: '-15% 0px' }} transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }} className="relative pb-8 pl-20 last:pb-0">
                <span className={`absolute left-0 top-0 grid h-12 w-12 place-items-center rounded-full ring-4 ring-cream ${s.hero ? 'bg-champagne text-forest' : 'bg-forest text-cream'}`}>
                  <Icon className="h-6 w-6" aria-hidden="true" />
                </span>
                <div className={`rounded-3xl p-6 md:p-7 ${s.hero ? 'dark-surface bg-forest text-cream shadow-lift' : 'bg-white shadow-lift'}`}>
                  <p className={`text-sm font-semibold ${s.hero ? 'text-champagne' : 'text-forest-700'}`}>Step {i + 1}</p>
                  <h3 className="mt-1 text-2xl font-semibold">{s.title}</h3>
                  {s.hero && <p className="mt-3 font-display text-5xl font-semibold text-champagne">up to {assistancePercent}%</p>}
                  <p className={`mt-3 leading-relaxed ${s.hero ? 'text-cream/85' : 'text-charcoal/80'}`}>{s.text}</p>
                  {s.list && (
                    <ul className="mt-3 flex flex-wrap gap-2">
                      {s.list.map((l) => <li key={l} className="rounded-full bg-sage/40 px-3.5 py-1.5 text-sm font-medium text-forest">{l}</li>)}
                    </ul>
                  )}
                </div>
              </motion.li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
