import { Link } from 'react-router-dom';
import { CalendarX2, LifeBuoy, CircleDollarSign, Clock3, IdCard, PawPrint, ReceiptText, Users } from 'lucide-react';
import { adminApi } from '../adminApi';
import { Card, Empty, ErrorNote, PageHeader, StatusBadge, Table, Td, fmtDate, money, useAsync } from '../ui';

function Stat({ icon: Icon, label, value, note, tone = 'bg-white' }) {
  return (
    <div className={`rounded-3xl p-5 shadow-lift ${tone}`}>
      <div className="flex items-center justify-between"><p className="text-sm font-semibold text-charcoal/70">{label}</p><Icon className="h-5 w-5 text-forest/70" aria-hidden="true" /></div>
      <p className="mt-2 font-display text-4xl font-semibold text-forest" data-testid={`stat-${label}`}>{value}</p>
      {note && <p className="mt-1 text-xs text-charcoal/75">{note}</p>}
    </div>
  );
}

export default function Dashboard() {
  const { data, loading, error, reload } = useAsync(adminApi.stats, []);
  if (!data) return <><PageHeader title="Dashboard" /><ErrorNote message={error} onRetry={reload} />{loading && <p role="status">Loading…</p>}</>;
  const { totals: t, target: g } = data;
  return (
    <>
      <PageHeader title="Dashboard" subtitle="How Saint Pets is doing right now." />
      <ErrorNote message={error} onRetry={reload} />

      <Card className="dark-surface mb-6 !bg-forest text-cream">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div><p className="text-sm text-cream/75">Progress to first {g.target} members</p>
            <p className="font-display text-5xl font-semibold text-champagne">{g.confirmed}<span className="text-2xl text-cream/70"> / {g.target}</span></p></div>
          <p className="text-lg">{g.remaining} to go &middot; {g.percent}%</p>
        </div>
        <div className="mt-4 h-4 overflow-hidden rounded-full bg-cream/15" role="progressbar" aria-label="Member goal progress" aria-valuemin={0} aria-valuemax={g.target} aria-valuenow={g.confirmed}>
          <div className="h-full rounded-full bg-champagne" style={{ width: `${g.percent}%` }} />
        </div>
        <p className="mt-3 text-xs text-cream/65">Counting {g.countMode === 'paid_memberships' ? 'paid memberships' : 'unique owners with an active membership'}. Change this in Settings.</p>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat icon={Users} label="Total members" value={t.members} />
        <Stat icon={IdCard} label="Active memberships" value={t.activeMemberships} />
        <Stat icon={CalendarX2} label="Expired memberships" value={t.expiredMemberships} />
        <Stat icon={Clock3} label="Pending memberships" value={t.pendingMemberships} note="Awaiting payment" />
        <Link to="/admin/requests?open=1" className="block"><Stat icon={LifeBuoy} label="Open requests" value={t.openRequests ?? 0} note="Vet bills waiting on you" tone={t.openRequests ? 'bg-champagne/30' : 'bg-white'} /></Link>
        <Stat icon={PawPrint} label="Registered pets" value={t.pets} />
        <Stat icon={ReceiptText} label="Successful payments" value={t.successfulPayments} />
        <Stat icon={CircleDollarSign} label="Total revenue" value={money(t.revenueCents)} note={t.refundedCents ? `After ${money(t.refundedCents)} in refunds` : 'No refunds'} tone="bg-champagne/30" />
      </div>

      <div className="mt-8 grid gap-6 2xl:grid-cols-2">
        <Card>
          <div className="mb-4 flex items-center justify-between"><h2 className="text-xl font-semibold">Recent registrations</h2><Link to="/admin/members" className="text-sm font-semibold text-forest underline">All members</Link></div>
          <Table caption="Recent registrations" head={['Owner', 'Plan', 'Date', 'Status']} empty={!data.recentRegistrations.length && <Empty title="No registrations yet">New members will appear here as they sign up.</Empty>}>
            {data.recentRegistrations.map((r) => (
              <tr key={r.id}><Td><Link to={`/admin/members/${r.id}`} className="font-semibold text-forest hover:underline">{r.fullName}</Link><br /><span className="font-mono text-xs text-charcoal/75">{r.memberId}</span></Td><Td>{r.plan || '—'}</Td><Td>{fmtDate(r.createdAt)}</Td><Td><StatusBadge status={r.status} /></Td></tr>
            ))}
          </Table>
        </Card>
        <Card>
          <div className="mb-4 flex items-center justify-between"><h2 className="text-xl font-semibold">Recent payments</h2><Link to="/admin/payments" className="text-sm font-semibold text-forest underline">All payments</Link></div>
          <Table caption="Recent payments" head={['Customer', 'Amount', 'Date', 'Status']} empty={!data.recentPayments.length && <Empty title="No payments yet">Payments appear here once customers check out.</Empty>}>
            {data.recentPayments.map((p) => (
              <tr key={p.id}><Td>{p.memberName || '—'}<br /><span className="font-mono text-xs text-charcoal/75">{p.memberId}</span></Td><Td className="font-semibold">{money(p.amountCents)}</Td><Td>{fmtDate(p.createdAt)}</Td><Td><StatusBadge status={p.status} /></Td></tr>
            ))}
          </Table>
        </Card>
      </div>
    </>
  );
}
