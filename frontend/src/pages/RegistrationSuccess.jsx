import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Copy, Loader2, XCircle } from 'lucide-react';
import { getRegistrationStatus } from '../services/api';
import { formatDate } from '../utils/format';
import useNoIndex from '../hooks/useNoIndex';
import Button from '../components/Button';

const MAX_TRIES = 24; // about 1 minute, then we tell the person what to expect

export default function RegistrationSuccess() {
  useNoIndex();
  const [params] = useSearchParams();
  const sessionId = params.get('session_id');
  const [state, setState] = useState({ status: sessionId ? 'pending' : 'missing' });
  const [copied, setCopied] = useState(false);
  const [timedOut, setTimedOut] = useState(false);

  useEffect(() => {
    if (!sessionId) return undefined;
    let live = true; let tries = 0; let timer;
    const poll = async () => {
      try {
        const s = await getRegistrationStatus(sessionId);
        if (!live) return;
        setState(s);
        if (s.status !== 'pending') return;
      } catch { /* keep polling */ }
      tries += 1;
      if (tries >= MAX_TRIES) { if (live) setTimedOut(true); return; }
      timer = setTimeout(poll, 2500);
    };
    poll();
    return () => { live = false; clearTimeout(timer); };
  }, [sessionId]);

  const copy = async () => {
    try { await navigator.clipboard.writeText(state.memberId); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* ignore */ }
  };

  return (
    <section className="grid min-h-screen place-items-center bg-cream-200 px-4 pb-20 pt-32">
      <div className="w-full max-w-xl rounded-[2rem] bg-white p-8 text-center shadow-lift md:p-12" aria-live="polite">
        {state.status === 'confirmed' && (
          <>
            <CheckCircle2 className="mx-auto h-16 w-16 text-forest" aria-hidden="true" />
            <h1 className="mt-4 text-4xl font-semibold">{state.renewal ? 'Your membership is renewed!' : 'Welcome to Saint Pets!'}</h1>
            <p className="mt-3 text-charcoal/80">Your payment is confirmed and your membership is active. Keep your Member ID handy. You&rsquo;ll give it to our team when you need help.</p>
            <div className="mt-8 rounded-2xl bg-forest px-6 py-6 text-cream">
              <p className="text-sm text-cream/75">Your Member ID</p>
              <p className="mt-1 font-display text-4xl font-semibold tracking-wider text-champagne" data-testid="member-id">{state.memberId}</p>
              <button type="button" onClick={copy} className="mt-3 inline-flex items-center gap-2 rounded-full bg-cream/10 px-4 py-2 text-sm font-semibold hover:bg-cream/20"><Copy className="h-4 w-4" aria-hidden="true" />{copied ? 'Copied' : 'Copy Member ID'}</button>
            </div>
            <p className="mt-6 text-charcoal/80">{state.planName}, active from {formatDate(state.startDate)} to {formatDate(state.endDate)}.</p>
            <Button to="/" variant="primary" className="mt-8">Back to home</Button>
          </>
        )}
        {state.status === 'pending' && (
          <>
            <Loader2 className="mx-auto h-14 w-14 animate-spin text-forest" aria-hidden="true" />
            <h1 className="mt-4 text-3xl font-semibold">Confirming your payment…</h1>
            <p className="mt-3 text-charcoal/80">{timedOut ? 'This is taking longer than usual. Your Member ID will be emailed to you once the payment clears. If you don\u2019t receive it, please contact our support team.' : 'This usually takes a few seconds. Please keep this page open.'}</p>
          </>
        )}
        {['failed', 'canceled', 'refunded', 'partially_refunded'].includes(state.status) && (
          <>
            <XCircle className="mx-auto h-16 w-16 text-red-700" aria-hidden="true" />
            <h1 className="mt-4 text-3xl font-semibold">We couldn&rsquo;t complete your membership</h1>
            <p className="mt-3 text-charcoal/80">No active membership was created from this payment. You can try again, or contact our support team if you were charged.</p>
            <Button to="/join" variant="primary" className="mt-8">Try again</Button>
          </>
        )}
        {state.status === 'missing' && (
          <>
            <h1 className="text-3xl font-semibold">We couldn&rsquo;t find that registration</h1>
            <p className="mt-3 text-charcoal/80">Open this page from the link at the end of checkout, or start a new registration.</p>
            <Button to="/join" variant="primary" className="mt-8">Join Saint Pets</Button>
          </>
        )}
      </div>
    </section>
  );
}
