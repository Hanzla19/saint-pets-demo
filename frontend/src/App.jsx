import { Suspense, lazy } from 'react';
import { useLocation } from 'react-router-dom';
import { SiteProvider } from './context/SiteContext';
import useLenis from './hooks/useLenis';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import PageTransition from './components/PageTransition';
import PawIcon from './components/PawIcon';

// The admin area is a separate chunk: public visitors never download it.
const AdminApp = lazy(() => import('./admin/AdminApp'));

function PublicSite() {
  useLenis();
  return (
    <SiteProvider>
      <a href="#main" className="sr-only z-[60] rounded-full bg-forest px-4 py-2 text-cream focus:not-sr-only focus:fixed focus:left-4 focus:top-4">Skip to content</a>
      <Navbar />
      <PageTransition />
      <Footer />
    </SiteProvider>
  );
}

export default function App() {
  const { pathname } = useLocation();
  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    return (
      <Suspense fallback={<div className="grid min-h-screen place-items-center bg-cream-200" role="status" aria-label="Loading"><PawIcon className="h-10 w-10 animate-pulseDot text-forest" /></div>}>
        <AdminApp />
      </Suspense>
    );
  }
  return <PublicSite />;
}
