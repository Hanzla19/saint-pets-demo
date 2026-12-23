import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { CreditCard, FileClock, IdCard, LifeBuoy, LayoutDashboard, LogOut, Menu, PawPrint, Percent, QrCode, Settings, Users, X } from 'lucide-react';
import Logo from '../components/Logo';
import { useAdmin } from './AdminAuth';

const NAV = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/members', label: 'Members', icon: Users },
  { to: '/admin/pets', label: 'Pets', icon: PawPrint },
  { to: '/admin/memberships', label: 'Memberships', icon: IdCard },
  { to: '/admin/requests', label: 'Requests', icon: LifeBuoy },
  { to: '/admin/payments', label: 'Payments', icon: CreditCard },
  { to: '/admin/discounts', label: 'Discounts', icon: Percent },
  { to: '/admin/qr', label: 'QR code', icon: QrCode },
  { to: '/admin/settings', label: 'Settings', icon: Settings },
  { to: '/admin/audit', label: 'Audit log', icon: FileClock },
];

function Sidebar({ onNavigate }) {
  const { admin, logout } = useAdmin();
  return (
    <div className="dark-surface flex h-full flex-col bg-forest-950 text-cream">
      <div className="px-5 py-6"><Logo light /><p className="mt-2 text-xs text-cream/60">Owner dashboard</p></div>
      <nav aria-label="Admin" className="flex-1 space-y-1 overflow-y-auto px-3">
        {NAV.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} onClick={onNavigate} className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-medium transition ${isActive ? 'bg-champagne text-forest' : 'text-cream/85 hover:bg-cream/10'}`}>
            <Icon className="h-5 w-5" aria-hidden="true" />{label}
          </NavLink>
        ))}
      </nav>
      <div className="border-t border-cream/10 p-4">
        <p className="truncate text-sm text-cream/70" title={admin?.email}>{admin?.email}</p>
        <button type="button" onClick={logout} className="mt-2 inline-flex items-center gap-2 rounded-full border border-cream/30 px-4 py-2 text-sm font-semibold hover:bg-cream/10"><LogOut className="h-4 w-4" aria-hidden="true" />Sign out</button>
      </div>
    </div>
  );
}

export default function AdminLayout() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => { const esc = (e) => e.key === 'Escape' && setOpen(false); window.addEventListener('keydown', esc); return () => window.removeEventListener('keydown', esc); }, []);
  return (
    <div className="min-h-screen bg-cream-200 lg:pl-64">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block"><Sidebar /></aside>
      <header className="sticky top-0 z-20 flex items-center justify-between bg-forest-950 px-4 py-3 text-cream lg:hidden">
        <Logo light className="!h-8" />
        <button type="button" aria-label="Open menu" aria-expanded={open} onClick={() => setOpen(true)} className="grid h-11 w-11 place-items-center rounded-full hover:bg-cream/10"><Menu className="h-6 w-6" /></button>
      </header>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button type="button" aria-label="Close menu" className="absolute inset-0 bg-forest-950/60" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-72 max-w-[85%]"><Sidebar onNavigate={() => setOpen(false)} /><button type="button" aria-label="Close menu" onClick={() => setOpen(false)} className="absolute right-3 top-4 rounded-full p-2 text-cream hover:bg-cream/10"><X className="h-5 w-5" /></button></div>
        </div>
      )}
      <main id="admin-main" className="mx-auto max-w-7xl px-4 py-8 md:px-8 md:py-10"><Outlet /></main>
    </div>
  );
}
