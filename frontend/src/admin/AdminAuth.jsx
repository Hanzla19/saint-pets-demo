import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { adminApi } from './adminApi';

const Ctx = createContext(null);
export const useAdmin = () => useContext(Ctx);

export function AdminAuthProvider({ children }) {
  const [admin, setAdmin] = useState(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let live = true;
    adminApi.me().then((r) => live && setAdmin(r.admin)).catch(() => {}).finally(() => live && setChecking(false));
    const expired = () => setAdmin(null);
    window.addEventListener('admin-unauthorized', expired);
    return () => { live = false; window.removeEventListener('admin-unauthorized', expired); };
  }, []);

  const login = useCallback(async (email, password) => { const r = await adminApi.login(email, password); setAdmin(r.admin); }, []);
  const logout = useCallback(async () => { try { await adminApi.logout(); } finally { setAdmin(null); } }, []);
  const value = useMemo(() => ({ admin, checking, login, logout }), [admin, checking, login, logout]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function RequireAdmin({ children }) {
  const { admin, checking } = useAdmin();
  const loc = useLocation();
  if (checking) return <div className="grid min-h-screen place-items-center bg-cream-200" role="status">Checking your session…</div>;
  if (!admin) return <Navigate to="/admin/login" replace state={{ from: loc.pathname + loc.search }} />;
  return children;
}
