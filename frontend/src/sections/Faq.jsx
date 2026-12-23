import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Plus } from 'lucide-react';
import { useSite } from '../context/SiteContext';
import { formatCents } from '../utils/format';

export default function Faq() {
  const { plans, settings, billingModel, assistancePercent, reuseWaitDays } = useSite();
  const [open, setOpen] = useState(0);
  const phone = settings?.supportPhone; const sms = settings?.smsNumber || phone;
  const monthly = plans?.[0] ? formatCents(plans[0].monthlyPriceCents) : '$39.99';
  const totals = plans ? plans.map((p) => `${p.durationMonths}-month ${formatCents(p.fullTermPriceCents)}`).join(', ') : '';
  const contact = phone || sms ? `Call ${phone || 'our support line'}${sms ? ` or text ${sms}` : ''} at any hour.` : 'Our phone and text numbers will be listed here as soon as they are confirmed.';
  const pay = {
    monthly: 'Your membership is billed monthly through Stripe for the length of the plan you choose.',
    upfront: 'You pay the full amount for your chosen term once, through Stripe.',
  }[billingModel] || 'Payments are handled securely through Stripe, and your billing option is shown at checkout.';

  const items = [
    ['What is Saint Pets?', 'Saint Pets is a pet care membership based in San Diego, California. Members get access to a 24/7 team of real people who help with eligible veterinary and pet-care expenses. All animals are welcome.'],
    ['How does membership work?', 'Choose a 3, 6 or 12-month membership and register yourself and your pets. After your payment is confirmed you receive a Member ID. When your pet needs care, visit any veterinarian, then contact our team with your Member ID, pet name and owner name, plus the clinic details and a photo of the bill.'],
    ['How much does membership cost?', `Every plan is ${monthly} per month. Over the full term that comes to ${totals || 'the totals shown in the plans section'}. If you register more than one pet, your exact total is shown before you pay.`],
    ['Can I register multiple pets?', 'Yes. You can add each of your pets during registration, and every pet is linked to your Member ID.'],
    ['Do you offer multiple-pet discounts?', 'Yes. Customers with two or more pets receive a discount, which is calculated automatically and shown before checkout.'],
    ['Can I visit any veterinarian?', 'Yes. You can take your pet to any veterinarian of your choice.'],
    ['How do I contact your support team?', `${contact} A live human representative will handle your request.`],
    ['How does the 95% bill assistance process work?', `After the vet examines your pet, you contact us with your membership details and the clinic information, and send photos of the bill. We contact the clinic and handle up to ${assistancePercent}% of the eligible bill within minutes, according to the membership terms and approval process. This is up to ${assistancePercent}%, not an unconditional guarantee.`],
    ['When can I use my membership again?', `After ${reuseWaitDays} days you become eligible to use your membership again, with no stated price limit, subject to the approved membership terms.`],
    ['How do I receive my Member ID?', 'Your Member ID is created as soon as your payment is confirmed. It appears on your confirmation page and is sent to the email address you registered with.'],
    ['How long does membership last?', 'Your plan lasts 3, 6 or 12 months, depending on the plan you choose, starting once your payment is confirmed.'],
    ['How do payments work?', `${pay} Card details are entered on Stripe\u2019s secure page. Saint Pets never sees or stores your card number.`],
  ];

  return (
    <section id="faq" aria-labelledby="faq-title" className="section-y">
      <div className="container-x grid gap-12 lg:grid-cols-12">
        <div className="lg:col-span-4"><h2 id="faq-title" className="text-4xl font-semibold md:text-5xl lg:sticky lg:top-28">Questions, answered</h2></div>
        <div className="divide-y divide-forest/15 border-y border-forest/15 lg:col-span-8">
          {items.map(([q, a], i) => {
            const isOpen = open === i;
            return (
              <div key={q}>
                <h3>
                  <button type="button" id={`faq-q-${i}`} aria-expanded={isOpen} aria-controls={`faq-a-${i}`} onClick={() => setOpen(isOpen ? -1 : i)} className="flex w-full items-center justify-between gap-6 py-5 text-left font-display text-xl font-semibold text-forest md:text-2xl">
                    {q}
                    <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full border border-forest/30 transition-transform duration-300 ${isOpen ? 'rotate-45 bg-forest text-cream' : ''}`}><Plus className="h-5 w-5" aria-hidden="true" /></span>
                  </button>
                </h3>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div id={`faq-a-${i}`} role="region" aria-labelledby={`faq-q-${i}`} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }} className="overflow-hidden">
                      <p className="max-w-2xl pb-6 leading-relaxed text-charcoal/85">{a}</p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
