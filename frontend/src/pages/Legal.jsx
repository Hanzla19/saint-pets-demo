import { useSite } from '../context/SiteContext';

const COPY = {
  privacy: 'Privacy Policy',
  terms: 'Terms and Conditions',
  membership: 'Membership Terms',
};

/** Placeholder: the real legal text must come from the business owner (or their lawyer). Nothing is invented here. */
export default function Legal({ kind }) {
  const { settings } = useSite();
  return (
    <section className="min-h-[70vh] bg-cream pb-24 pt-36">
      <div className="container-x max-w-3xl">
        <h1 className="text-4xl font-semibold md:text-5xl">{COPY[kind]}</h1>
        <p className="mt-6 text-lg leading-relaxed text-charcoal/80">The full text of our {COPY[kind].toLowerCase()} will be published here before launch. If you have questions in the meantime, please contact our team{settings?.supportEmail ? ` at ${settings.supportEmail}` : ''}.</p>
      </div>
    </section>
  );
}
