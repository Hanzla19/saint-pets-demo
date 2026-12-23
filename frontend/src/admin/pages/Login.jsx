import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, Lock } from 'lucide-react';
import Logo from '../../components/Logo';
import { apiError } from '../../services/api';
import { useAdmin } from '../AdminAuth';

export default function Login() {
  const { admin, checking, login } = useAdmin();
  const nav = useNavigate(); const loc = useLocation();
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('');
  const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  if (!checking && admin) return <Navigate to={loc.state?.from || '/admin'} replace />;

  const submit = async (e) => {
    e.preventDefault();
    if (!email.trim() || !password) { setError('Enter your email and password.'); return; }
    setBusy(true); setError('');
    try { await login(email.trim(), password); nav(loc.state?.from || '/admin', { replace: true }); }
    catch (err) { setError(err?.response?.status === 401 ? 'That email and password don\u2019t match.' : err?.response?.status === 429 ? 'Too many attempts. Please wait a few minutes and try again.' : apiError(err).message); setBusy(false); }
  };
  return (
    <main className="grid min-h-screen place-items-center bg-forest px-4">
      <div className="dark-surface w-full max-w-md">
        <div className="mb-8 text-center"><Logo light className="justify-center" /></div>
        <form onSubmit={submit} noValidate className="rounded-[2rem] bg-white p-8 shadow-lift">
          <h1 className="text-3xl font-semibold !text-forest">Owner sign in</h1>
          <p className="mt-1 text-sm text-charcoal/70">This area is private to the business owner.</p>
          {error && <p role="alert" className="mt-5 flex items-start gap-2 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-900"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{error}</p>}
          <div className="mt-6 space-y-4">
            <div><label htmlFor="adm-email" className="mb-1.5 block text-sm font-semibold text-forest">Email</label><input id="adm-email" type="email" autoComplete="username" className="input" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
            <div><label htmlFor="adm-pass" className="mb-1.5 block text-sm font-semibold text-forest">Password</label><input id="adm-pass" type="password" autoComplete="current-password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} /></div>
          </div>
          <button type="submit" disabled={busy} className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full bg-forest px-6 py-3.5 font-semibold text-cream hover:bg-forest-700 disabled:opacity-60"><Lock className="h-4 w-4" aria-hidden="true" />{busy ? 'Signing in…' : 'Sign in'}</button>
        </form>
      </div>
    </main>
  );
}
