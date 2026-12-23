import { useRef } from 'react';
import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion';
import { PawPrint } from 'lucide-react';
import Photo from '../components/Photo';

export default function AllAnimals() {
  const ref = useRef(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] });
  const a = useTransform(scrollYProgress, [0, 1], reduce ? [0, 0] : [50, -50]);
  const b = useTransform(scrollYProgress, [0, 1], reduce ? [0, 0] : [-30, 70]);
  const band = Array.from({ length: 8 });

  return (
    <section id="all-animals" ref={ref} aria-labelledby="animals-title" className="relative overflow-hidden bg-cream-200 py-20 md:py-28">
      <div className="container-x grid items-center gap-12 lg:grid-cols-12">
        <div className="lg:col-span-6">
          <h2 id="animals-title" className="text-5xl font-semibold leading-[1.02] md:text-6xl lg:text-7xl">ALL ANIMALS WELCOME!</h2>
          <p className="mt-6 max-w-lg text-lg leading-relaxed text-charcoal/80">Dogs, cats and every other kind of animal family member have a place at Saint Pets. If they&rsquo;re part of your home, they&rsquo;re welcome here.</p>
        </div>
        <div className="grid grid-cols-2 gap-4 lg:col-span-6">
          <motion.div style={{ y: a }} className="aspect-[4/5] overflow-hidden rounded-[2rem] shadow-lift"><Photo src="/photos/dog.jpg" alt="A happy dog looking at the camera" hint="public/photos/dog.jpg" /></motion.div>
          <motion.div style={{ y: b }} className="mt-10 aspect-[4/5] overflow-hidden rounded-[2rem] shadow-lift"><Photo src="/photos/cat.jpg" alt="A relaxed cat resting on a sofa" hint="public/photos/cat.jpg" /></motion.div>
        </div>
      </div>

      <div className="dark-surface mt-20 overflow-hidden bg-forest py-5 text-champagne" aria-hidden="true">
        <div className="flex w-max animate-marquee gap-10 whitespace-nowrap font-display text-2xl font-semibold md:text-3xl">
          {[...band, ...band].map((_, i) => (
            <span key={i} className="inline-flex items-center gap-10">ALL ANIMALS WELCOME!<PawPrint className="h-6 w-6" /></span>
          ))}
        </div>
      </div>
    </section>
  );
}
