import { MessageSquareText, PhoneCall } from 'lucide-react';
import { useSite } from '../context/SiteContext';
import { smsHref, telHref } from '../utils/format';
import Button from './Button';

/** Click-to-call / click-to-text. Disabled (not faked) until the client supplies the numbers. */
export default function SupportButtons({ dark = false, className = '' }) {
  const { settings } = useSite();
  const tel = telHref(settings?.supportPhone);
  const sms = smsHref(settings?.smsNumber || settings?.supportPhone);
  const callProps = tel ? { href: tel } : { 'aria-disabled': true, onClick: (e) => e.preventDefault(), href: '#contact', title: 'Phone number coming soon' };
  const textProps = sms ? { href: sms } : { 'aria-disabled': true, onClick: (e) => e.preventDefault(), href: '#contact', title: 'Text number coming soon' };
  return (
    <div className={`flex flex-wrap gap-3 ${className}`}>
      <Button variant={dark ? 'gold' : 'primary'} {...callProps}><PhoneCall className="h-5 w-5" aria-hidden="true" />Call us</Button>
      <Button variant={dark ? 'outlineLight' : 'outline'} {...textProps}><MessageSquareText className="h-5 w-5" aria-hidden="true" />Text us</Button>
    </div>
  );
}
