import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Menu, X } from 'lucide-react';
import Logo from './Logo';
import Button from './Button';
import { lenisRef, scrollToSection } from '../utils/scroll';

const links = [
  { label: 'Home', id: 'home' },
  { label: 'How it works', id: 'how-it-works' },
  { label: 'Membership plans', id: 'plans' },
  { label: 'Benefits', id: 'benefits' },
  { label: 'Contact', id: 'contact' },
];

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { pathname } = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 24);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);

  useEffect(() => { setOpen(false); }, [pathname]);

  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    lenisRef.current?.[open ? 'stop' : 'start']();
    const esc = (e) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', esc);
    return () => { window.removeEventListener('keydown', esc); document.body.style.overflow = ''; lenisRef.current?.start(); };
  }, [open]);

  const go = (e, id) => {
    e.preventDefault();
    setOpen(false);
    if (pathname !== '/') navigate('/', { state: { scrollTo: id } });
    else if (id === 'home') { window.scrollTo({ top: 0, behavior: 'smooth' }); lenisRef.current?.scrollTo(0); }
    else setTimeout(() => scrollToSection(id), open ? 250 : 0);
  };

  return (
    <header className={`fixed inset-x-0 top-0 z-50 transition-all duration-300 ${scrolled ? 'py-2' : 'py-4'}`}>
      <div className="container-x">
        <nav aria-label="Main" className={`relative z-50 flex items-center justify-between rounded-full px-4 py-2 transition-all duration-300 sm:px-6 ${open ? 'bg-transparent' : scrolled ? 'bg-cream/92 shadow-lift backdrop-blur-xl ring-1 ring-forest/10' : 'bg-transparent'}`}>
          <Link to="/" aria-label="Saint Pets home" onClick={(e) => pathname === '/' && go(e, 'home')}><Logo light={open} /></Link>
          <ul className="hidden items-center gap-1 lg:flex">
            {links.map((l) => (
              <li key={l.id}>
                <a href={`/#${l.id}`} onClick={(e) => go(e, l.id)} className="rounded-full px-4 py-2 text-[15px] font-medium text-forest transition hover:bg-forest/10">{l.label}</a>
              </li>
            ))}
          </ul>
          <div className="flex items-center gap-2">
            <Button to="/join" variant={open ? 'gold' : 'primary'} className="!px-5 !py-2.5 text-[15px]">Join now</Button>
            <button type="button" className={`grid h-11 w-11 place-items-center rounded-full lg:hidden ${open ? 'text-cream hover:bg-cream/10' : 'text-forest hover:bg-forest/10'}`} aria-expanded={open} aria-controls="mobile-menu" aria-label={open ? 'Close menu' : 'Open menu'} onClick={() => setOpen((o) => !o)}>
              {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
            </button>
          </div>
        </nav>
      </div>

      <AnimatePresence>
        {open && (
          <motion.div id="mobile-menu" role="dialog" aria-modal="true" aria-label="Menu" initial={{ clipPath: 'circle(0% at calc(100% - 3rem) 2.5rem)' }} animate={{ clipPath: 'circle(150% at calc(100% - 3rem) 2.5rem)' }} exit={{ clipPath: 'circle(0% at calc(100% - 3rem) 2.5rem)' }} transition={{ duration: 0.5, ease: [0.76, 0, 0.24, 1] }} className="dark-surface fixed inset-0 z-40 flex flex-col bg-forest px-6 pb-10 pt-28 lg:hidden">
            <ul className="space-y-1">
              {links.map((l, i) => (
                <motion.li key={l.id} initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.15 + i * 0.05 }}>
                  <a href={`/#${l.id}`} onClick={(e) => go(e, l.id)} className="block border-b border-cream/15 py-4 font-display text-3xl text-cream">{l.label}</a>
                </motion.li>
              ))}
            </ul>
            <Button to="/join" variant="gold" className="mt-auto w-full">Join Saint Pets</Button>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
