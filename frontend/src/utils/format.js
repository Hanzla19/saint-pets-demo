export const formatCents = (c) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format((c || 0) / 100);

export const telHref = (n) => (n ? `tel:${n.replace(/[^\d+]/g, '')}` : null);
export const smsHref = (n) => (n ? `sms:${n.replace(/[^\d+]/g, '')}` : null);
export const formatDate = (d) => (d ? new Date(d).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }) : '');
