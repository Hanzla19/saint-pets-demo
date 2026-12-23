export const settings = { businessName: 'Saint Pets', supportPhone: '', smsNumber: '', supportEmail: '', businessAddress: 'San Diego, California, USA', announcement: '', assistancePercent: 95, reuseWaitDays: 30, billingModel: 'upfront', checkoutOpen: true };
export const plansData = {
  billingModel: 'upfront', multiPetDiscount: null,
  plans: [3, 6, 12].map((m) => ({ key: `${m}-month`, name: `${m}-Month Membership`, durationMonths: m, monthlyPriceCents: 3999, fullTermPriceCents: 3999 * m, features: ['Access to 24/7 human support', 'Visit any veterinarian you choose'] })),
};
export const count = { confirmed: 127, target: 500, remaining: 373, percent: 25.4, reached: false, countMode: 'unique_owners' };
