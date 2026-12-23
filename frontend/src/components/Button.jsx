import { Link } from 'react-router-dom';

const base = 'inline-flex items-center justify-center gap-2 rounded-full px-6 py-3.5 text-base font-semibold transition duration-200 will-change-transform active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-60 aria-disabled:cursor-not-allowed aria-disabled:opacity-60';
const variants = {
  primary: 'bg-forest text-cream shadow-lift hover:-translate-y-0.5 hover:bg-forest-700',
  gold: 'bg-champagne text-forest shadow-glow hover:-translate-y-0.5 hover:bg-champagne-300',
  outline: 'border-2 border-forest/80 text-forest hover:-translate-y-0.5 hover:bg-forest hover:text-cream',
  outlineLight: 'border-2 border-cream/70 text-cream hover:-translate-y-0.5 hover:bg-cream hover:text-forest',
  light: 'bg-cream text-forest hover:-translate-y-0.5 hover:bg-white',
};

/** Renders a router Link (to), an anchor (href) or a button, with one consistent look. */
export default function Button({ variant = 'primary', to, href, className = '', children, ...rest }) {
  const cls = `${base} ${variants[variant]} ${className}`;
  if (to) return <Link to={to} className={cls} {...rest}>{children}</Link>;
  if (href) return <a href={href} className={cls} {...rest}>{children}</a>;
  return <button type="button" className={cls} {...rest}>{children}</button>;
}
