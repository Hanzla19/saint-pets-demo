import { Bath, HeartPulse, PawPrint, Scissors, Siren, Stethoscope, Sparkles } from 'lucide-react';
import { useSite } from '../context/SiteContext';
import Photo from '../components/Photo';

export default function Benefits() {
  const { assistancePercent } = useSite();
  const tile = 'relative overflow-hidden rounded-3xl p-6 md:p-7';
  return (
    <section id="benefits" aria-labelledby="benefits-title" className="section-y">
      <div className="container-x">
        <div className="max-w-3xl">
          <h2 id="benefits-title" className="text-4xl font-semibold leading-tight md:text-5xl">From Everyday Pet Care to Major Surgeries &mdash; We&rsquo;re Here to Help.</h2>
          <p className="mt-5 max-w-2xl text-lg leading-relaxed text-charcoal/80">
            Members can request help with the eligible services below. Saint Pets handles up to {assistancePercent}% of an eligible bill, subject to the membership terms and approval process. It isn&rsquo;t unconditional coverage.
          </p>
        </div>

        <ul className="mt-12 grid grid-cols-2 gap-4 md:grid-cols-6 md:gap-5">
          <li className={`${tile} col-span-2 min-h-[320px] bg-forest p-0 text-cream md:col-span-3 md:row-span-2`}>
            <div className="absolute inset-0"><Photo src="/photos/vet-visit.jpg" alt="A veterinarian gently examining a dog" hint="public/photos/vet-visit.jpg" /></div>
            <div className="dark-surface absolute inset-x-0 bottom-0 bg-gradient-to-t from-forest-950/90 via-forest-950/55 to-transparent p-6 pt-24 md:p-7 md:pt-28">
              <Stethoscope className="h-7 w-7 text-champagne" aria-hidden="true" />
              <h3 className="mt-3 text-2xl font-semibold">Veterinary visits</h3>
            </div>
          </li>
          <li className={`${tile} col-span-2 bg-white shadow-lift md:col-span-3`}><HeartPulse className="h-7 w-7 text-forest" aria-hidden="true" /><h3 className="mt-3 text-2xl font-semibold">Medical treatments</h3></li>
          <li className={`${tile} dark-surface col-span-2 bg-forest text-cream shadow-lift md:col-span-3`}><Siren className="h-7 w-7 text-champagne" aria-hidden="true" /><h3 className="mt-3 text-2xl font-semibold">Major surgeries</h3></li>
          <li className={`${tile} col-span-1 bg-sage/50 md:col-span-2`}><Scissors className="h-6 w-6 text-forest" aria-hidden="true" /><h3 className="mt-3 text-xl font-semibold">Nail trimming</h3></li>
          <li className={`${tile} col-span-1 bg-sage/50 md:col-span-2`}><Bath className="h-6 w-6 text-forest" aria-hidden="true" /><h3 className="mt-3 text-xl font-semibold">Pet bathing</h3></li>
          <li className={`${tile} col-span-2 bg-sage/50 md:col-span-2`}><Sparkles className="h-6 w-6 text-forest" aria-hidden="true" /><h3 className="mt-3 text-xl font-semibold">Grooming</h3></li>
          <li className={`${tile} col-span-2 flex items-center gap-4 bg-champagne/30 md:col-span-6`}><PawPrint className="h-7 w-7 shrink-0 text-forest" aria-hidden="true" /><h3 className="text-xl font-semibold">Other eligible pet-care services</h3></li>
        </ul>
      </div>
    </section>
  );
}
