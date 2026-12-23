import { useRef } from 'react';
import { useInView } from 'framer-motion';
import { PartyPopper } from 'lucide-react';
import { useSite } from '../context/SiteContext';
import useCountUp from '../hooks/useCountUp';
import PawIcon from '../components/PawIcon';
import Button from '../components/Button';

export default function MemberCounter() {
  const { count, failed } = useSite();
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: '-10% 0px' });
  const confirmed = useCountUp(count?.confirmed ?? 0, inView && Boolean(count));
  const target = count?.target ?? 500;
  const pct = count && inView ? count.percent : 0;
  const left = count ? count.remaining : null;

  return (
    <section id="members" aria-labelledby="members-title" className="relative px-4 sm:px-6 lg:px-8">
      <div ref={ref} className="dark-surface relative mx-auto max-w-7xl overflow-hidden rounded-[2rem] bg-forest px-6 py-12 text-cream shadow-lift md:px-14 md:py-16">
        <div aria-hidden="true" className="absolute -right-24 -top-24 h-72 w-72 rounded-full border border-champagne/30" />
        <div aria-hidden="true" className="absolute -bottom-32 left-1/3 h-80 w-80 rounded-full bg-forest-700/60" />
        <div className="relative grid items-center gap-10 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <h2 id="members-title" className="text-3xl font-semibold leading-tight md:text-4xl lg:text-[2.6rem]">HELP US REACH OUR FIRST {target} MEMBERS!</h2>
            <p className="mt-4 max-w-md text-cream/80">Every new member brings us closer to opening our doors. The count below updates itself as memberships are confirmed.</p>
            {count?.reached && (
              <p role="status" className="mt-6 flex items-start gap-3 rounded-2xl bg-champagne px-5 py-4 font-semibold text-forest">
                <PartyPopper className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                We did it! We&rsquo;ve reached our first {target} members. Thank you for being part of Saint Pets.
              </p>
            )}
          </div>

          <div className="lg:col-span-7">
            {count ? (
              <>
                <p className="flex flex-wrap items-baseline gap-x-3 font-display" aria-live="polite" aria-atomic="true">
                  <span className="text-7xl font-semibold leading-none text-champagne md:text-8xl lg:text-9xl" aria-label={`${count.confirmed} of ${target} members`}>{confirmed}</span>
                  <span className="text-3xl text-cream/70 md:text-5xl">/ {target} MEMBERS</span>
                </p>
                <div className="relative mt-8" role="progressbar" aria-label="Progress toward member goal" aria-valuemin={0} aria-valuemax={target} aria-valuenow={count.confirmed}>
                  <div className="h-5 overflow-hidden rounded-full bg-cream/15 ring-1 ring-cream/20">
                    <div className="h-full rounded-full bg-gradient-to-r from-champagne-700 via-champagne to-champagne-300 transition-[width] duration-[1600ms] ease-out" style={{ width: `${pct}%` }} />
                  </div>
                  <span aria-hidden="true" className="absolute -top-2.5 grid h-10 w-10 -translate-x-1/2 place-items-center rounded-full bg-cream text-forest shadow-lift transition-[left] duration-[1600ms] ease-out" style={{ left: `clamp(1.25rem, ${pct}%, calc(100% - 1.25rem))` }}>
                    <PawIcon className="h-5 w-5" />
                  </span>
                </div>
                <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
                  <p className="font-display text-2xl text-cream">{left} MEMBERS LEFT</p>
                  {!count.reached && <Button to="/join" variant="gold">Become a member</Button>}
                </div>
              </>
            ) : (
              <p className="text-lg text-cream/80" role="status">{failed ? 'The member count is unavailable right now. Please check back shortly.' : 'Loading the member count…'}</p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
