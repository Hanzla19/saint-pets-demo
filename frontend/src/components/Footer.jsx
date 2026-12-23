import { Link } from 'react-router-dom';
import { Clock, Mail, MapPin, MessageSquareText, Phone } from 'lucide-react';
import Logo from './Logo';
import { useSite } from '../context/SiteContext';
import { smsHref, telHref } from '../utils/format';

const nav = [['Home', '/#home'], ['How it works', '/#how-it-works'], ['Membership plans', '/#plans'], ['Benefits', '/#benefits'], ['Contact', '/#contact'], ['FAQ', '/#faq']];

export default function Footer() {
  const { settings } = useSite();
  const phone = settings?.supportPhone; const sms = settings?.smsNumber || phone; const email = settings?.supportEmail;
  return (
    <footer className="dark-surface bg-forest-950 text-cream/85">
      <div className="container-x grid gap-12 py-16 md:grid-cols-12">
        <div className="md:col-span-4">
          <Logo light />
          <p className="mt-5 max-w-sm leading-relaxed">{settings?.businessDescription || 'Saint Pets is a pet care membership that gives your pets access to dedicated assistance with eligible veterinary and pet-care expenses, backed by real human support.'}</p>
          <p className="mt-5 font-display text-xl text-champagne">ALL ANIMALS WELCOME!</p>
        </div>
        <div className="md:col-span-2">
          <h2 className="mb-4 font-sans text-sm font-semibold !text-cream">Explore</h2>
          <ul className="space-y-2.5">{nav.map(([l, h]) => <li key={l}><a className="hover:text-champagne" href={h}>{l}</a></li>)}</ul>
        </div>
        <div className="md:col-span-2">
          <h2 className="mb-4 font-sans text-sm font-semibold !text-cream">Membership</h2>
          <ul className="space-y-2.5">
            <li><Link className="hover:text-champagne" to="/join">Join Saint Pets</Link></li>
            <li><Link className="hover:text-champagne" to="/assistance">Submit a vet bill</Link></li>
            <li><a className="hover:text-champagne" href="/#plans">Plans and pricing</a></li>
            <li><Link className="hover:text-champagne" to="/membership-terms">Membership terms</Link></li>
          </ul>
        </div>
        <div className="md:col-span-4">
          <h2 className="mb-4 font-sans text-sm font-semibold !text-cream">Contact</h2>
          <ul className="space-y-3">
            <li className="flex items-start gap-3"><Clock className="mt-0.5 h-5 w-5 shrink-0 text-champagne" aria-hidden="true" />Human support, 24 hours a day, 7 days a week</li>
            <li className="flex items-start gap-3"><Phone className="mt-0.5 h-5 w-5 shrink-0 text-champagne" aria-hidden="true" />{phone ? <a className="hover:text-champagne" href={telHref(phone)}>{phone}</a> : <span>Phone number coming soon</span>}</li>
            <li className="flex items-start gap-3"><MessageSquareText className="mt-0.5 h-5 w-5 shrink-0 text-champagne" aria-hidden="true" />{sms ? <a className="hover:text-champagne" href={smsHref(sms)}>Text {sms}</a> : <span>Text line coming soon</span>}</li>
            {email && <li className="flex items-start gap-3"><Mail className="mt-0.5 h-5 w-5 shrink-0 text-champagne" aria-hidden="true" /><a className="hover:text-champagne" href={`mailto:${email}`}>{email}</a></li>}
            <li className="flex items-start gap-3"><MapPin className="mt-0.5 h-5 w-5 shrink-0 text-champagne" aria-hidden="true" />{settings?.businessAddress || 'San Diego, California, USA'}</li>
          </ul>
        </div>
      </div>
      <div className="border-t border-cream/10">
        <div className="container-x flex flex-col items-start justify-between gap-3 py-6 text-sm sm:flex-row sm:items-center">
          <p>&copy; {new Date().getFullYear()} Saint Pets. All rights reserved.</p>
          <ul className="flex flex-wrap gap-x-6 gap-y-2">
            <li><Link className="hover:text-champagne" to="/privacy">Privacy Policy</Link></li>
            <li><Link className="hover:text-champagne" to="/terms">Terms and Conditions</Link></li>
            <li><Link className="hover:text-champagne" to="/membership-terms">Membership Terms</Link></li>
          </ul>
        </div>
      </div>
    </footer>
  );
}
