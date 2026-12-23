import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../admin/adminApi', () => {
  const names = ['login', 'logout', 'me', 'changePassword', 'stats', 'members', 'member', 'updateMember', 'pets', 'updatePet', 'deletePet', 'memberships', 'updateMembership', 'expireOverdue', 'payments', 'discounts', 'createDiscount', 'updateDiscount', 'appliedDiscounts', 'settings', 'updateSettings', 'plans', 'updatePlan', 'qrInfo', 'qrBlob', 'audit', 'exportMembers'];
  return { adminApi: Object.fromEntries(names.map((n) => [n, vi.fn()])), saveBlob: vi.fn() };
});
import { adminApi, saveBlob } from '../admin/adminApi';
import AdminApp from '../admin/AdminApp';

const ADMIN = { id: 'a1', email: 'owner@saintpets.test', name: 'Owner' };
const stats = {
  totals: { members: 6, activeMemberships: 2, expiredMemberships: 1, pendingMemberships: 1, pets: 6, successfulPayments: 5, revenueCents: 45788, refundedCents: 12997 },
  target: { confirmed: 2, target: 500, remaining: 498, percent: 0.4, countMode: 'unique_owners' },
  recentRegistrations: [{ id: 'm1', fullName: 'Alice Active', memberId: 'SP-AAAAA-AAAAA', createdAt: '2026-12-01', plan: '3-Month Membership', status: 'active' }],
  recentPayments: [{ id: 'p1', amountCents: 22794, status: 'succeeded', createdAt: '2026-12-01', memberName: 'Alice Active', memberId: 'SP-AAAAA-AAAAA' }],
};
const membersPage = { items: [
  { id: 'm1', memberId: 'SP-AAAAA-AAAAA', fullName: 'Alice Active', email: 'alice@x.com', address: { city: 'San Diego', state: 'CA' }, status: 'active', createdAt: '2026-12-01', pets: [{ id: 'p1', name: 'Rex' }, { id: 'p2', name: 'Mia' }], membership: { id: 'ms1', plan: '3-Month Membership', status: 'active', endDate: '2027-03-01' } },
  { id: 'm2', memberId: 'SP-BBBBB-BBBBB', fullName: 'Bob Expired', email: 'bob@x.com', address: { city: 'Los Angeles', state: 'CA' }, status: 'active', createdAt: '2026-09-01', pets: [], membership: { id: 'ms2', plan: '3-Month Membership', status: 'expired', endDate: '2026-12-01' } },
], total: 2, page: 1, pages: 1 };

const go = (route = '/admin') => render(<MemoryRouter initialEntries={[route]}><AdminApp /></MemoryRouter>);
const signedIn = () => adminApi.me.mockResolvedValue({ admin: ADMIN });

beforeEach(() => {
  vi.clearAllMocks();
  adminApi.stats.mockResolvedValue(stats);
  adminApi.members.mockResolvedValue(membersPage);
  adminApi.plans.mockResolvedValue([{ _id: 'pl3', key: '3-month', name: '3-Month Membership', durationMonths: 3, monthlyPriceCents: 3999, features: ['A', 'B'], active: true }]);
  URL.createObjectURL = vi.fn(() => 'blob:x'); URL.revokeObjectURL = vi.fn();
});

describe('authentication', () => {
  it('sends signed-out visitors to the login page, never showing admin data', async () => {
    adminApi.me.mockRejectedValue({ response: { status: 401 } });
    go('/admin/members');
    expect(await screen.findByRole('heading', { name: 'Owner sign in' })).toBeInTheDocument();
    expect(adminApi.members).not.toHaveBeenCalled();
  });

  it('signs in and shows the dashboard', async () => {
    const user = userEvent.setup();
    adminApi.me.mockRejectedValue({ response: { status: 401 } });
    adminApi.login.mockResolvedValue({ admin: ADMIN });
    go();
    await user.type(await screen.findByLabelText('Email'), 'owner@saintpets.test');
    await user.type(screen.getByLabelText('Password'), 'correct-horse-battery');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(adminApi.login).toHaveBeenCalledWith('owner@saintpets.test', 'correct-horse-battery');
    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
  });

  it('shows a clear message for wrong credentials and for lockout', async () => {
    const user = userEvent.setup();
    adminApi.me.mockRejectedValue({ response: { status: 401 } });
    adminApi.login.mockRejectedValueOnce({ response: { status: 401, data: { error: 'Invalid email or password' } } }).mockRejectedValueOnce({ response: { status: 429 } });
    go('/admin/login');
    await user.type(await screen.findByLabelText('Email'), 'a@b.co'); await user.type(screen.getByLabelText('Password'), 'x');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/don.t match/);
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/Too many attempts/));
  });

  it('returns to the login page when the session expires mid-use', async () => {
    signedIn(); go();
    await screen.findByRole('heading', { name: 'Dashboard' });
    act(() => { window.dispatchEvent(new Event('admin-unauthorized')); });
    expect(await screen.findByRole('heading', { name: 'Owner sign in' })).toBeInTheDocument();
  });
});

describe('dashboard', () => {
  it('shows every required statistic and the goal progress', async () => {
    signedIn(); go();
    await screen.findByRole('heading', { name: 'Dashboard' });
    for (const [label, value] of [['Total members', '6'], ['Active memberships', '2'], ['Expired memberships', '1'], ['Pending memberships', '1'], ['Registered pets', '6'], ['Successful payments', '5'], ['Total revenue', '$457.88']]) {
      expect(screen.getByTestId(`stat-${label}`)).toHaveTextContent(value);
    }
    expect(screen.getByRole('progressbar', { name: /goal/i })).toHaveAttribute('aria-valuenow', '2');
    expect(screen.getByText(/498 to go/)).toBeInTheDocument();
    expect(screen.getAllByText('Alice Active').length).toBeGreaterThan(0);
  });
  it('shows an error with a retry instead of blank or fake numbers', async () => {
    signedIn(); adminApi.stats.mockRejectedValueOnce({ message: 'x' }).mockResolvedValueOnce(stats);
    const user = userEvent.setup(); go();
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('stat-Total members')).toBeInTheDocument();
  });
});

describe('members', () => {
  it('lists owner, pets, location, Member ID, plan, date and status', async () => {
    signedIn(); go('/admin/members');
    const row = (await screen.findByText('Alice Active')).closest('tr');
    for (const t of ['Rex, Mia', 'San Diego, CA', 'SP-AAAAA-AAAAA', '3-Month Membership', 'active']) expect(within(row).getByText(t)).toBeInTheDocument();
    expect(within(screen.getByText('Bob Expired').closest('tr')).getByText('expired')).toBeInTheDocument();
  });
  it('searches (debounced) and filters, sending the right query', async () => {
    const user = userEvent.setup(); signedIn(); go('/admin/members');
    await screen.findByText('Alice Active');
    await user.type(screen.getByLabelText(/Search by owner/), 'buddy');
    await waitFor(() => expect(adminApi.members).toHaveBeenLastCalledWith(expect.objectContaining({ q: 'buddy', page: 1 })));
    await user.selectOptions(screen.getByLabelText('Membership status'), 'expired');
    await waitFor(() => expect(adminApi.members).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'expired' })));
    await user.type(screen.getByLabelText('City'), 'Austin');
    await waitFor(() => expect(adminApi.members).toHaveBeenLastCalledWith(expect.objectContaining({ city: 'Austin' })));
    expect(adminApi.members.mock.calls.length).toBeLessThan(15); // typing is debounced, not one request per keystroke
  });
  it('explains an empty search result and an empty system differently', async () => {
    const user = userEvent.setup(); signedIn();
    adminApi.members.mockResolvedValue({ items: [], total: 0, page: 1, pages: 1 });
    go('/admin/members');
    expect(await screen.findByText('No members yet')).toBeInTheDocument();
    await user.type(screen.getByLabelText(/Search by owner/), 'zzz');
    expect(await screen.findByText('No members match those filters')).toBeInTheDocument();
  });
  it('exports the filtered list as a CSV download', async () => {
    const user = userEvent.setup(); signedIn();
    adminApi.exportMembers.mockResolvedValue({ blob: new Blob(['x']), filename: 'saint-pets-members-2026-12-19.csv' });
    go('/admin/members');
    await screen.findByText('Alice Active');
    await user.selectOptions(screen.getByLabelText('Membership status'), 'active');
    await user.click(screen.getByRole('button', { name: 'Export CSV' }));
    await waitFor(() => expect(saveBlob).toHaveBeenCalledWith(expect.any(Blob), 'saint-pets-members-2026-12-19.csv'));
    expect(adminApi.exportMembers).toHaveBeenCalledWith(expect.objectContaining({ status: 'active' }));
  });
});

describe('membership status change', () => {
  const detail = { member: { _id: 'm1', fullName: 'Alice Active', memberId: 'SP-AAAAA-AAAAA', status: 'active', createdAt: '2026-12-01', email: 'a@x.com', phone: '619-555-0100', address: { city: 'San Diego', state: 'CA', zip: '92101' } }, pets: [{ _id: 'p1', name: 'Rex', animalType: 'Dog' }], memberships: [{ _id: 'ms1', plan: { name: '3-Month Membership' }, pets: [{ name: 'Rex' }], billingModel: 'monthly', startDate: '2026-12-01', endDate: '2027-03-01', status: 'active', effectiveStatus: 'active' }], payments: [{ _id: 'pay1', amountCents: 3999, status: 'succeeded', kind: 'initial', createdAt: '2026-12-01', stripeInvoiceId: 'in_1' }] };

  it('refuses to submit without a reason, then sends the change with its reason', async () => {
    const user = userEvent.setup(); signedIn(); adminApi.member.mockResolvedValue(detail); adminApi.updateMembership.mockResolvedValue({});
    go('/admin/members/m1');
    await user.click(await screen.findByRole('button', { name: 'Change status' }));
    const dialog = screen.getByRole('dialog', { name: 'Change membership status' });
    await user.click(within(dialog).getByRole('button', { name: 'Save change' }));
    expect(await within(dialog).findByText(/reason of at least 5/)).toBeInTheDocument();
    expect(adminApi.updateMembership).not.toHaveBeenCalled();
    expect(within(dialog).getByText(/cancels the customer.s monthly Stripe subscription/)).toBeInTheDocument(); // default is "cancelled" for an active monthly plan
    await user.type(within(dialog).getByLabelText('Reason'), 'Customer asked to cancel');
    await user.click(within(dialog).getByRole('button', { name: 'Save change' }));
    await waitFor(() => expect(adminApi.updateMembership).toHaveBeenCalledWith('ms1', { status: 'cancelled', reason: 'Customer asked to cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
  it('shows the server’s reason when a change is rejected and keeps the dialog open', async () => {
    const user = userEvent.setup(); signedIn(); adminApi.member.mockResolvedValue(detail);
    adminApi.updateMembership.mockRejectedValue({ response: { status: 502, data: { error: 'Could not cancel the Stripe subscription, so the membership was not changed.' } } });
    go('/admin/members/m1');
    await user.click(await screen.findByRole('button', { name: 'Change status' }));
    await user.type(screen.getByLabelText('Reason'), 'Customer asked to cancel');
    await user.click(screen.getByRole('button', { name: 'Save change' }));
    expect(await screen.findByText(/not changed/)).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
  it('closes the dialog with Escape', async () => {
    const user = userEvent.setup(); signedIn(); adminApi.member.mockResolvedValue(detail);
    go('/admin/members/m1');
    await user.click(await screen.findByRole('button', { name: 'Change status' }));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  it('saves edited owner details, sending only valid fields', async () => {
    const user = userEvent.setup(); signedIn(); adminApi.member.mockResolvedValue(detail); adminApi.updateMember.mockResolvedValue({});
    go('/admin/members/m1');
    const phone = await screen.findByLabelText('Phone'); await user.clear(phone); await user.type(phone, '858-555-0199');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(adminApi.updateMember).toHaveBeenCalledWith('m1', expect.objectContaining({ phone: '858-555-0199', address: expect.objectContaining({ city: 'San Diego' }) })));
  });
});

describe('pets', () => {
  it('shows the server’s explanation when a pet in a current membership can’t be deleted', async () => {
    const user = userEvent.setup(); signedIn();
    adminApi.pets.mockResolvedValue({ items: [{ id: 'p1', _id: 'p1', name: 'Rex', animalType: 'Dog', member: { _id: 'm1', fullName: 'Alice Active', memberId: 'SP-AAAAA-AAAAA' }, memberships: [{ id: 'ms1', status: 'active' }] }], total: 1, page: 1, pages: 1 });
    adminApi.deletePet.mockRejectedValue({ response: { status: 409, data: { error: 'This pet is part of a current membership and can’t be deleted.' } } });
    go('/admin/pets');
    await user.click(await screen.findByRole('button', { name: 'Delete Rex' }));
    await user.click(screen.getByRole('button', { name: 'Delete pet' }));
    expect(await screen.findByText(/part of a current membership/)).toBeInTheDocument();
  });
});

describe('payments', () => {
  it('shows ID, member, amount, date, method, Stripe reference and status', async () => {
    signedIn();
    adminApi.payments.mockResolvedValue({ items: [{ id: 'abcdef1234567890', member: { id: 'm1', fullName: 'Alice Active', memberId: 'SP-AAAAA-AAAAA' }, amountCents: 22794, refundedCents: 1000, status: 'partially_refunded', kind: 'initial', method: 'card', date: '2026-12-01', reference: 'pi_123' }], summary: { partially_refunded: { cents: 22794, count: 1 } }, total: 1, page: 1, pages: 1 });
    go('/admin/payments');
    const row = (await screen.findByText('pi_123')).closest('tr');
    expect(within(row).getByText('$227.94')).toBeInTheDocument(); expect(within(row).getByText('$10.00 refunded')).toBeInTheDocument();
    expect(within(row).getByText('partially refunded')).toBeInTheDocument(); expect(within(row).getByText('card')).toBeInTheDocument();
    expect(within(row).getByText('…34567890')).toBeInTheDocument();
  });
});

describe('discounts', () => {
  it('converts dollars to cents, blocks percentages over 100, and saves', async () => {
    const user = userEvent.setup(); signedIn();
    adminApi.discounts.mockResolvedValue([]); adminApi.appliedDiscounts.mockResolvedValue({ items: [], summary: { memberships: 0, discountPerMonthCents: 0 }, total: 0, page: 1, pages: 1 });
    adminApi.createDiscount.mockResolvedValue({});
    go('/admin/discounts');
    await user.click(await screen.findByRole('button', { name: /New discount/ }));
    const dlg = screen.getByRole('dialog');
    await user.type(within(dlg).getByLabelText('Percent off'), '150');
    await user.click(within(dlg).getByRole('button', { name: 'Save discount' }));
    expect(await within(dlg).findByText(/more than 100/)).toBeInTheDocument();
    expect(adminApi.createDiscount).not.toHaveBeenCalled();
    await user.selectOptions(within(dlg).getByLabelText('Type'), 'fixed');
    const val = within(dlg).getByLabelText('Dollars off per month'); await user.clear(val); await user.type(val, '4.50');
    await user.click(within(dlg).getByRole('checkbox'));
    await user.click(within(dlg).getByRole('button', { name: 'Save discount' }));
    await waitFor(() => expect(adminApi.createDiscount).toHaveBeenCalledWith(expect.objectContaining({ type: 'fixed', value: 450, enabled: true, minPets: 2 })));
  });
});

describe('settings', () => {
  const settings = { businessName: 'Saint Pets', businessDescription: '', businessAddress: 'San Diego', supportEmail: '', supportPhone: '', smsNumber: '', siteUrl: '', announcement: '', membershipTarget: 500, countMode: 'unique_owners', billingModel: null, liveCheckoutEnabled: false, reuseWaitDays: 30, assistancePercent: 95 };
  it('keeps registration closed until a billing model is chosen, then saves the full configuration', async () => {
    const user = userEvent.setup(); signedIn(); adminApi.settings.mockResolvedValue(settings); adminApi.updateSettings.mockResolvedValue(settings);
    go('/admin/settings');
    const open = await screen.findByRole('checkbox', { name: /Registration is open/ });
    expect(open).toBeDisabled();
    await user.click(screen.getByRole('radio', { name: /Monthly recurring/ }));
    expect(open).toBeEnabled(); await user.click(open);
    await user.type(screen.getByLabelText('Support phone'), '(619) 555-0100');
    await user.clear(screen.getByLabelText('Member goal')); await user.type(screen.getByLabelText('Member goal'), '750');
    await user.click(screen.getByRole('button', { name: 'Save settings' }));
    await waitFor(() => expect(adminApi.updateSettings).toHaveBeenCalledWith(expect.objectContaining({ billingModel: 'monthly', liveCheckoutEnabled: true, membershipTarget: 750, supportPhone: '(619) 555-0100', reuseWaitDays: 30, assistancePercent: 95 })));
  });
  it('validates the goal and percentage before sending', async () => {
    const user = userEvent.setup(); signedIn(); adminApi.settings.mockResolvedValue(settings);
    go('/admin/settings');
    const goal = await screen.findByLabelText('Member goal'); await user.clear(goal); await user.type(goal, '0');
    const pct = screen.getByLabelText(/Share of an eligible bill/); await user.clear(pct); await user.type(pct, '120');
    await user.click(screen.getByRole('button', { name: 'Save settings' }));
    expect(await screen.findByText(/whole number of 1 or more/)).toBeInTheDocument(); expect(screen.getByText(/from 0 to 100/)).toBeInTheDocument();
    expect(adminApi.updateSettings).not.toHaveBeenCalled();
  });
  it('edits plan prices in dollars and sends cents', async () => {
    const user = userEvent.setup(); signedIn(); adminApi.settings.mockResolvedValue(settings); adminApi.updatePlan.mockResolvedValue({});
    go('/admin/settings');
    const price = await screen.findByLabelText('Monthly price (USD)'); await user.clear(price); await user.type(price, '42.50');
    await user.click(screen.getByRole('button', { name: 'Save plan' }));
    await waitFor(() => expect(adminApi.updatePlan).toHaveBeenCalledWith('pl3', { monthlyPriceCents: 4250, features: ['A', 'B'], active: true }));
  });
  it('password form enforces length and matching before calling the API', async () => {
    const user = userEvent.setup(); signedIn(); adminApi.settings.mockResolvedValue(settings);
    go('/admin/settings');
    await user.type(await screen.findByLabelText('Current password'), 'old-password-123');
    await user.type(screen.getByLabelText('New password'), 'short');
    await user.click(screen.getByRole('button', { name: 'Change password' }));
    expect(await screen.findByText('Use at least 12 characters.')).toBeInTheDocument();
    await user.clear(screen.getByLabelText('New password')); await user.type(screen.getByLabelText('New password'), 'a-much-longer-password'); await user.type(screen.getByLabelText('Confirm new password'), 'different-password-1');
    await user.click(screen.getByRole('button', { name: 'Change password' }));
    expect(await screen.findByText(/don.t match/)).toBeInTheDocument();
    expect(adminApi.changePassword).not.toHaveBeenCalled();
  });
});

describe('QR code page', () => {
  it('warns when the code points at localhost and offers PNG and SVG downloads', async () => {
    const user = userEvent.setup(); signedIn();
    adminApi.qrInfo.mockResolvedValue({ url: 'http://localhost:5173/join?src=qr', warning: 'This QR code points to a local address. Set your real website address in Settings before printing it.' });
    adminApi.qrBlob.mockResolvedValue(new Blob(['x']));
    go('/admin/qr');
    expect(await screen.findByRole('alert')).toHaveTextContent(/local address/);
    expect(screen.getByTestId('qr-url')).toHaveTextContent('http://localhost:5173/join?src=qr');
    await user.click(screen.getByRole('button', { name: 'Download SVG' }));
    await waitFor(() => expect(saveBlob).toHaveBeenCalledWith(expect.any(Blob), 'saint-pets-qr.svg'));
    expect(adminApi.qrBlob).toHaveBeenCalledWith('svg', true);
    await user.click(screen.getByRole('button', { name: 'Download PNG' }));
    await waitFor(() => expect(saveBlob).toHaveBeenCalledWith(expect.any(Blob), 'saint-pets-qr.png'));
  });
  it('shows no warning once a real https address is set', async () => {
    signedIn(); adminApi.qrInfo.mockResolvedValue({ url: 'https://saintpets.example/join?src=qr', warning: null }); adminApi.qrBlob.mockResolvedValue(new Blob(['x']));
    go('/admin/qr');
    expect(await screen.findByTestId('qr-url')).toHaveTextContent('https://saintpets.example/join?src=qr');
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('memberships', () => {
  it('filters upcoming expirations and can sweep expired memberships', async () => {
    const user = userEvent.setup(); signedIn();
    adminApi.memberships.mockResolvedValue({ items: [{ id: 'ms1', member: { id: 'm1', fullName: 'Eve Monthly', memberId: 'SP-EEEEE-EEEEE' }, plan: '6-Month Membership', pets: ['Echo'], status: 'active', storedStatus: 'active', billingStatus: 'Subscription active', renewalStatus: 'none', startDate: '2026-07-01', endDate: '2027-01-08', daysLeft: 20, billingModel: 'monthly' }], total: 1, page: 1, pages: 1 });
    adminApi.expireOverdue.mockResolvedValue({ expired: 2 });
    go('/admin/memberships');
    expect(await screen.findByText('20 days left')).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Upcoming expirations'), '30');
    await waitFor(() => expect(adminApi.memberships).toHaveBeenLastCalledWith(expect.objectContaining({ expiringInDays: '30' })));
    await user.click(screen.getByRole('button', { name: /Update expired memberships/ }));
    expect(await screen.findByText('2 memberships marked expired')).toBeInTheDocument();
  });
});
