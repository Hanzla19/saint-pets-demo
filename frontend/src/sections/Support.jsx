import { Link } from 'react-router-dom';
import { Headset, MessageSquareText, PhoneCall } from 'lucide-react';
import SupportButtons from '../components/SupportButtons';
import { useSite } from '../context/SiteContext';
import { smsHref, telHref } from '../utils/format';

export default function Support() {
  const { settings } = useSite();
  const phone = settings?.supportPhone; const sms = settings?.smsNumber || phone;
  return (
    <section id="contact" aria-labelledby="support-title" className="bg-sage py-20 md:py-28">
      <div className="container-x grid items-center gap-12 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <h2 id="support-title" className="text-4xl font-semibold leading-[1.08] md:text-5xl lg:text-6xl">HUMAN SUPPORT. 24 HOURS A DAY. 7 DAYS A WEEK.</h2>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-forest/90">When your pet needs care, you won&rsquo;t be sent to a chatbot. An actual person answers your call or text, takes your details and handles your request.</p>
          <SupportButtons className="mt-8" />
          <p className="mt-6 text-forest/90">Already a member and holding a vet bill? <Link to="/assistance" className="font-semibold underline">Send us the details online</Link>.</p>
        </div>
        <div className="lg:col-span-5">
          <div className="dark-surface rounded-[2rem] bg-forest p-7 text-cream shadow-lift md:p-9">
            <p className="inline-flex items-center gap-2.5 rounded-full bg-cream/10 px-3.5 py-1.5 text-sm font-semibold">
              <span className="relative flex h-2.5 w-2.5"><span className="absolute inline-flex h-full w-full animate-pulseDot rounded-full bg-champagne" /><span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-champagne" /></span>
              Open 24/7
            </p>
            <Headset className="mt-6 h-12 w-12 text-champagne" aria-hidden="true" />
            <dl className="mt-6 space-y-5">
              <div>
                <dt className="flex items-center gap-2 text-sm text-cream/75"><PhoneCall className="h-4 w-4" aria-hidden="true" />Call</dt>
                <dd className="mt-1 font-display text-3xl font-semibold">{phone ? <a href={telHref(phone)} className="hover:text-champagne">{phone}</a> : <span className="text-cream/70">Number coming soon</span>}</dd>
              </div>
              <div>
                <dt className="flex items-center gap-2 text-sm text-cream/75"><MessageSquareText className="h-4 w-4" aria-hidden="true" />Text</dt>
                <dd className="mt-1 font-display text-3xl font-semibold">{sms ? <a href={smsHref(sms)} className="hover:text-champagne">{sms}</a> : <span className="text-cream/70">Number coming soon</span>}</dd>
              </div>
            </dl>
          </div>
        </div>
      </div>
    </section>
  );
}
