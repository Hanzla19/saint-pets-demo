import { Suspense, lazy, useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import Home from '../pages/Home';
import PawIcon from './PawIcon';
import { scrollToSection, scrollToTop } from '../utils/scroll';

const Join = lazy(() => import('../pages/Join'));
const RegistrationSuccess = lazy(() => import('../pages/RegistrationSuccess'));
const Assistance = lazy(() => import('../pages/Assistance'));
const Renew = lazy(() => import('../pages/Renew'));
const Legal = lazy(() => import('../pages/Legal'));
const NotFound = lazy(() => import('../pages/NotFound'));

function RouteLoader() {
  return (
    <div className="grid min-h-[60vh] place-items-center" role="status" aria-label="Loading">
      <PawIcon className="h-10 w-10 animate-pulseDot text-forest" />
    </div>
  );
}

export default function PageTransition() {
  const location = useLocation();
  const reduce = useReducedMotion();

  // New page starts at the top, unless the link asked for a section.
  useEffect(() => {
    const target = location.state?.scrollTo || (location.hash ? location.hash.slice(1) : null);
    if (target) { const t = setTimeout(() => scrollToSection(target), 350); return () => clearTimeout(t); }
    scrollToTop();
    return undefined;
  }, [location.pathname, location.state, location.hash]);

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.main
        id="main"
        key={location.pathname}
        initial={reduce ? { opacity: 0 } : { opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        exit={reduce ? { opacity: 0 } : { opacity: 0, y: -10 }}
        transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
      >
        <Suspense fallback={<RouteLoader />}>
          <Routes location={location}>
            <Route path="/" element={<Home />} />
            <Route path="/join" element={<Join />} />
            <Route path="/assistance" element={<Assistance />} />
            <Route path="/renew/:token" element={<Renew />} />
            <Route path="/registration/success" element={<RegistrationSuccess />} />
            <Route path="/privacy" element={<Legal kind="privacy" />} />
            <Route path="/terms" element={<Legal kind="terms" />} />
            <Route path="/membership-terms" element={<Legal kind="membership" />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </motion.main>
    </AnimatePresence>
  );
}
