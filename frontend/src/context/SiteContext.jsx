import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { getMemberCount, getPlans, getSettings } from '../services/api';

const SiteContext = createContext(null);

export function SiteProvider({ children }) {
  const [settings, setSettings] = useState(null);
  const [plansData, setPlansData] = useState(null);
  const [count, setCount] = useState(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      const [s, p, c] = await Promise.all([getSettings(), getPlans(), getMemberCount()]);
      setSettings(s); setPlansData(p); setCount(c); setFailed(false);
    } catch { setFailed(true); }
  }, []);

  useEffect(() => { load(); }, [load]);

  // Keep the 500-member counter live without a page reload.
  useEffect(() => {
    const refresh = () => getMemberCount().then(setCount).catch(() => {});
    const id = setInterval(refresh, 60000);
    const onVisible = () => { if (document.visibilityState === 'visible') refresh(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', onVisible); };
  }, []);

  const value = useMemo(() => ({
    settings, plans: plansData?.plans || null, discount: plansData?.multiPetDiscount || null,
    billingModel: plansData?.billingModel ?? settings?.billingModel ?? null,
    count, failed, reload: load,
    assistancePercent: settings?.assistancePercent ?? 95,
    reuseWaitDays: settings?.reuseWaitDays ?? 30,
  }), [settings, plansData, count, failed, load]);

  return <SiteContext.Provider value={value}>{children}</SiteContext.Provider>;
}

export const useSite = () => useContext(SiteContext);
