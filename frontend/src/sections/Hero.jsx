import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion';
import { Headset, PawPrint, ShieldCheck, Stethoscope } from 'lucide-react';
import Button from '../components/Button';
import StaticPets from '../components/three/StaticPets';
import { canRender3D } from '../components/three/support';
import { useSite } from '../context/SiteContext';
import { scrollToSection } from '../utils/scroll';

const HeroScene = lazy(() => import('../components/three/HeroScene'));

function SceneSlot() {
  const [mode, setMode] = useState(null); // null until we've checked the device
  useEffect(() => { setMode(canRender3D() ? '3d' : 'static'); }, []);
  if (!mode) return null;
  const fallback = <StaticPets className="h-full w-full" />;
  return mode === '3d' ? <Suspense fallback={fallback}><HeroScene /></Suspense> : fallback;
}

export default function Hero() {
  const { assistancePercent, settings } = useSite();
  const ref = useRef(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] });
  const discY = useTransform(scrollYProgress, [0, 1], reduce ? [0, 0] : [0, 90]);
  const ringY = useTransform(scrollYProgress, [0, 1], reduce ? [0, 0] : [0, 40]);
  const chipY = useTransform(scrollYProgress, [0, 1], reduce ? [0, 0] : [0, -50]);
  const up = (d = 0) => ({ initial: reduce ? false : { opacity: 0, y: 26 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.8, delay: d, ease: [0.22, 1, 0.36, 1] } });

  return (
    <section id="home" ref={ref} aria-labelledby="hero-title" className="relative isolate overflow-hidden pb-16 pt-28 md:pb-24 md:pt-32 lg:min-h-[100svh] lg:pt-24">
      <div className="container-x grid items-center gap-8 lg:grid-cols-12 lg:gap-4">
        <div className="relative z-10 lg:col-span-6">
          {settings?.announcement && <p role="status" className="mb-5 inline-block rounded-2xl bg-champagne/40 px-4 py-2.5 text-[15px] font-semibold text-forest">{settings.announcement}</p>}
          <motion.p {...up(0)} className="inline-flex items-center gap-2.5 rounded-full bg-forest/[.07] py-1.5 pl-3 pr-4 text-sm font-semibold text-forest ring-1 ring-forest/10">
            <span className="relative flex h-2.5 w-2.5"><span className="absolute inline-flex h-full w-full animate-pulseDot rounded-full bg-forest-700 opacity-70" /><span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-forest" /></span>
            Real people answer, day and night
          </motion.p>
          <motion.h1 {...up(0.08)} id="hero-title" className="mt-6 text-[clamp(2.7rem,6.2vw,5.4rem)] font-semibold leading-[1.02]">
            Because Every Pet Deserves the Best Care.
          </motion.h1>
          <motion.p {...up(0.16)} className="mt-6 max-w-xl text-lg leading-relaxed text-charcoal/80 md:text-xl">
            Join Saint Pets and give your furry family members access to dedicated pet-care assistance, with real human support available 24/7.
          </motion.p>
          <motion.div {...up(0.24)} className="mt-9 flex flex-wrap gap-3">
            <Button to="/join" variant="primary" className="px-8 py-4 text-lg">Join Saint Pets</Button>
            <Button variant="outline" className="px-8 py-4 text-lg" onClick={() => scrollToSection('how-it-works')}>How it works</Button>
          </motion.div>
          <motion.ul {...up(0.32)} className="mt-10 grid max-w-xl gap-x-6 gap-y-3 text-[15px] text-charcoal/85 sm:grid-cols-2">
            <li className="flex items-center gap-2.5"><Stethoscope className="h-5 w-5 shrink-0 text-forest" aria-hidden="true" />Any veterinarian you choose</li>
            <li className="flex items-center gap-2.5"><Headset className="h-5 w-5 shrink-0 text-forest" aria-hidden="true" />Human support, 24/7</li>
            <li className="flex items-center gap-2.5 sm:col-span-2"><ShieldCheck className="h-5 w-5 shrink-0 text-forest" aria-hidden="true" />Up to {assistancePercent}% of eligible bills handled, subject to membership terms</li>
          </motion.ul>
        </div>

        <motion.div {...up(0.1)} className="relative lg:col-span-6">
          <div className="relative mx-auto aspect-[4/3.7] w-full max-w-[640px] sm:aspect-square lg:max-w-none">
            <motion.div style={{ y: discY }} aria-hidden="true" className="absolute inset-x-[4%] inset-y-[2%] rounded-full bg-forest shadow-lift" />
            <motion.div style={{ y: ringY }} aria-hidden="true" className="absolute inset-x-[-1%] inset-y-[-2%] rounded-full border border-champagne/70" />
            <div className="absolute inset-0"><SceneSlot /></div>

            <motion.div style={{ y: chipY }} className="dark-surface absolute left-0 top-[3%] hidden rounded-2xl bg-forest-950/85 px-4 py-3 text-cream shadow-lift ring-1 ring-cream/15 backdrop-blur-md sm:block">
              <p className="font-display text-lg font-semibold leading-tight text-champagne">ALL ANIMALS<br />WELCOME!</p>
            </motion.div>
            <motion.div style={{ y: chipY }} className="dark-surface absolute -bottom-8 right-[4%] flex items-center sm:-bottom-4 gap-3 rounded-2xl bg-forest-950/85 px-4 py-3 text-cream shadow-lift ring-1 ring-cream/15 backdrop-blur-md">
              <span className="grid h-10 w-10 place-items-center rounded-full bg-champagne text-forest"><PawPrint className="h-5 w-5" aria-hidden="true" /></span>
              <span className="text-sm leading-tight"><strong className="block text-base">24/7 support</strong>A real person picks up</span>
            </motion.div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
