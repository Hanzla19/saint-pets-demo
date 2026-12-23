import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../admin/adminApi', () => {
  const names = ['login', 'logout', 'me', 'changePassword', 'stats', 'members', 'member', 'updateMember', 'pets', 'updatePet', 'deletePet', 'memberships', 'updateMembership', 'expireOverdue', 'payments', 'discounts', 'createDiscount', 'updateDiscount', 'appliedDiscounts', 'settings', 'updateSettings', 'plans', 'updatePlan', 'qrInfo', 'qrBlob', 'audit', 'exportMembers', 'requests', 'request', 'setRequestStatus', 'addRequestNote', 'updateRequest', 'documentBlob', 'renewalLink'];
  return { adminApi: Object.fromEntries(names.map((n) => [n, vi.fn()])), saveBlob: vi.fn() };
});
import { adminApi, saveBlob } from '../admin/adminApi';
import AdminApp from '../admin/AdminApp';

const go = (route) => render(<MemoryRouter initialEntries={[route]}><AdminApp /></MemoryRouter>);
const detail = {
  id: 'r1', requestNumber: 'SR-AB23CD', status: 'new', createdAt: '2026-12-18T10:00:00Z', member: { _id: 'm1', fullName: 'Alice Active', memberId: 'SP-AAAAA-AAAAA', email: 'a@x.com', phone: '619-555-0100' }, pet: { name: 'Rex', animalType: 'Dog', breed: 'Lab' },
  clinic: { name: 'Happy Paws Vet', address: '12 Main St, San Diego', phone: '619-555-0123' }, billAmountCents: 12550, description: 'Cut on paw',
  membership: { id: 'ms1', plan: '3-Month Membership', status: 'active', endDate: '2027-02-01' }, reuse: { eligible: true, eligibleOn: null },
  documents: [{ id: 'd1', name: 'bill.png', mimeType: 'image/png', sizeBytes: 2048, kind: 'bill' }, { id: 'd2', name: 'scan.pdf', mimeType: 'application/pdf', sizeBytes: 90000, kind: 'bill' }],
  notes: [{ id: 'n1', text: 'Called clinic once', by: 'owner@saintpets.test', at: '2026-12-18T11:00:00Z' }], history: [{ status: 'new', note: 'Submitted by member', at: '2026-12-18T10:00:00Z' }], otherRequests: [],
};
beforeEach(() => {
  vi.clearAllMocks();
  adminApi.me.mockResolvedValue({ admin: { id: 'a', email: 'owner@saintpets.test' } });
  adminApi.request.mockResolvedValue(detail); adminApi.documentBlob.mockResolvedValue(new Blob(['x']));
  URL.createObjectURL = vi.fn(() => 'blob:doc'); URL.revokeObjectURL = vi.fn();
});

describe('requests queue', () => {
  const list = { items: [{ id: 'r1', requestNumber: 'SR-AB23CD', member: { id: 'm1', fullName: 'Alice Active', memberId: 'SP-AAAAA-AAAAA' }, pet: 'Rex', clinicName: 'Happy Paws Vet', billAmountCents: 12550, status: 'new', createdAt: '2026-12-18', files: 2 }], counts: { new: 1, under_review: 0, contacting_clinic: 0, approved: 2, completed: 3, rejected: 0 }, total: 1, page: 1, pages: 1 };
  it('shows every request with its status counts, and filters by tab and search', async () => {
    const user = userEvent.setup(); adminApi.requests.mockResolvedValue(list); go('/admin/requests');
    const row = (await screen.findByText('SR-AB23CD')).closest('tr');
    for (const t of ['Rex', 'Happy Paws Vet', '$125.50', '2']) expect(within(row).getByText(t)).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /All\s*6/ })).toBeInTheDocument(); expect(screen.getByRole('tab', { name: /Approved\s*2/ })).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: /Approved/ }));
    await waitFor(() => expect(adminApi.requests).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'approved', page: 1 })));
    await user.type(screen.getByLabelText('Search requests'), 'paws');
    await waitFor(() => expect(adminApi.requests).toHaveBeenLastCalledWith(expect.objectContaining({ q: 'paws' })));
  });
  it('the dashboard link shows only open requests', async () => {
    adminApi.requests.mockResolvedValue(list); go('/admin/requests?open=1');
    await screen.findByText('SR-AB23CD');
    expect(adminApi.requests).toHaveBeenCalledWith(expect.objectContaining({ open: true }));
  });
  it('has a helpful empty state', async () => {
    adminApi.requests.mockResolvedValue({ items: [], counts: {}, total: 0, page: 1, pages: 1 }); go('/admin/requests');
    expect(await screen.findByText('No requests here')).toBeInTheDocument();
  });
  it('the dashboard counts open requests', async () => {
    adminApi.stats.mockResolvedValue({ totals: { members: 1, activeMemberships: 1, expiredMemberships: 0, pendingMemberships: 0, pets: 1, successfulPayments: 1, revenueCents: 100, refundedCents: 0, openRequests: 4 }, target: { confirmed: 1, target: 500, remaining: 499, percent: 0.2, countMode: 'unique_owners' }, recentRegistrations: [], recentPayments: [] });
    go('/admin');
    expect(await screen.findByTestId('stat-Open requests')).toHaveTextContent('4');
  });
});

describe('request detail', () => {
  it('shows the bill, clinic (with a call link), member, eligibility, notes and the safety banner', async () => {
    go('/admin/requests/r1');
    expect(await screen.findByRole('heading', { name: 'Request SR-AB23CD' })).toBeInTheDocument();
    expect(screen.getByText('$125.50')).toBeInTheDocument(); expect(screen.getByText('Happy Paws Vet')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /619-555-0123/ })).toHaveAttribute('href', 'tel:6195550123');
    expect(screen.getByText(/Nothing has been paid to the clinic/)).toBeInTheDocument();
    expect(screen.getByText('Eligible to use their membership.')).toBeInTheDocument(); expect(screen.getByText('Called clinic once')).toBeInTheDocument();
  });
  it('loads photos through the signed-in session and offers open/save for every file', async () => {
    const user = userEvent.setup(); go('/admin/requests/r1');
    expect(await screen.findByAltText(/bill.png/)).toHaveAttribute('src', 'blob:doc');
    expect(adminApi.documentBlob).toHaveBeenCalledWith('d1'); expect(screen.getByText('PDF')).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: /Save/ })[1]);
    await waitFor(() => expect(saveBlob).toHaveBeenCalledWith(expect.any(Blob), 'scan.pdf')); expect(adminApi.documentBlob).toHaveBeenCalledWith('d2', true);
  });
  it('requires a reason to reject, then sends the decision with the optional message to the member', async () => {
    const user = userEvent.setup(); adminApi.setRequestStatus.mockResolvedValue({}); go('/admin/requests/r1');
    await screen.findByRole('heading', { name: 'Request SR-AB23CD' });
    await user.selectOptions(screen.getByLabelText('Move this request to'), 'rejected');
    await user.click(screen.getByRole('button', { name: 'Update status' }));
    expect(await screen.findByText('Add a note explaining the decision.')).toBeInTheDocument(); expect(adminApi.setRequestStatus).not.toHaveBeenCalled();
    await user.type(screen.getByLabelText(/Reason for your records/), 'Duplicate of SR-ZZ99AA');
    await user.type(screen.getByLabelText(/Message to the member/), 'Sorry, this bill was already submitted.');
    await user.click(screen.getByRole('button', { name: 'Update status' }));
    await waitFor(() => expect(adminApi.setRequestStatus).toHaveBeenCalledWith('r1', { status: 'rejected', note: 'Duplicate of SR-ZZ99AA', memberMessage: 'Sorry, this bill was already submitted.' }));
    expect(await screen.findByText(/member has been emailed/)).toBeInTheDocument();
  });
  it('warns that approving starts the reuse wait, and does not need a note to move forward', async () => {
    const user = userEvent.setup(); adminApi.setRequestStatus.mockResolvedValue({}); go('/admin/requests/r1');
    await user.selectOptions(await screen.findByLabelText('Move this request to'), 'approved');
    expect(screen.getByText(/starts the member.s wait/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Update status' }));
    await waitFor(() => expect(adminApi.setRequestStatus).toHaveBeenCalledWith('r1', { status: 'approved' }));
  });
  it('shows the server error if a status change is refused', async () => {
    const user = userEvent.setup(); adminApi.setRequestStatus.mockRejectedValue({ response: { status: 409, data: { error: 'This request is already "approved".' } } }); go('/admin/requests/r1');
    await user.selectOptions(await screen.findByLabelText('Move this request to'), 'approved'); await user.click(screen.getByRole('button', { name: 'Update status' }));
    expect(await screen.findByText(/already "approved"/)).toBeInTheDocument();
  });
  it('adds an internal note and refuses an empty one', async () => {
    const user = userEvent.setup(); adminApi.addRequestNote.mockResolvedValue({}); go('/admin/requests/r1');
    await screen.findByRole('heading', { name: 'Request SR-AB23CD' });
    await user.click(screen.getByRole('button', { name: 'Save note' })); expect(await screen.findByText('Write a note first.')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Add a note'), 'Dr. Lee confirmed the total');
    await user.click(screen.getByRole('button', { name: 'Save note' }));
    await waitFor(() => expect(adminApi.addRequestNote).toHaveBeenCalledWith('r1', 'Dr. Lee confirmed the total'));
  });
});

describe('payment links', () => {
  const memberDetail = { member: { _id: 'm1', fullName: 'Alice Active', memberId: 'SP-AAAAA-AAAAA', status: 'active', createdAt: '2026-12-01', email: 'a@x.com', phone: '619-555-0100', address: { city: 'San Diego', state: 'CA', zip: '92101' } }, pets: [], memberships: [{ _id: 'ms1', plan: { name: '3-Month Membership' }, pets: [], billingModel: 'upfront', startDate: '2026-12-01', endDate: '2027-03-01', status: 'active', effectiveStatus: 'active' }], payments: [] };
  it('creates a link, shows it to copy, and can email it to the customer', async () => {
    const user = userEvent.setup(); adminApi.member.mockResolvedValue(memberDetail);
    adminApi.renewalLink.mockResolvedValueOnce({ url: 'https://saintpets.example/renew/abc.def.ghi', expiresInDays: 30, emailed: false }).mockResolvedValueOnce({ url: 'https://saintpets.example/renew/abc.def.ghi', expiresInDays: 30, emailed: true });
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: vi.fn().mockResolvedValue() }, configurable: true });
    go('/admin/members/m1');
    await user.click(await screen.findByRole('button', { name: 'Payment link' }));
    const dlg = screen.getByRole('dialog', { name: 'Payment link' });
    await user.click(within(dlg).getByRole('button', { name: 'Create link' }));
    expect(await within(dlg).findByLabelText('Link')).toHaveValue('https://saintpets.example/renew/abc.def.ghi');
    expect(adminApi.renewalLink).toHaveBeenCalledWith('ms1', false);
    await user.click(within(dlg).getByRole('button', { name: 'Copy link' }));
    await waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalledWith('https://saintpets.example/renew/abc.def.ghi'));
    await user.click(within(dlg).getByRole('button', { name: 'Email to customer' }));
    await waitFor(() => expect(adminApi.renewalLink).toHaveBeenLastCalledWith('ms1', true));
    expect(await within(dlg).findByRole('button', { name: 'Email again' })).toBeInTheDocument();
  });
});

describe('settings: reminders and alerts', () => {
  it('saves the reminder window and alert email, and validates the window', async () => {
    const user = userEvent.setup();
    adminApi.settings.mockResolvedValue({ businessName: 'Saint Pets', businessDescription: '', businessAddress: '', supportEmail: '', supportPhone: '', smsNumber: '', siteUrl: '', announcement: '', notifyEmail: '', membershipTarget: 500, countMode: 'unique_owners', billingModel: 'upfront', liveCheckoutEnabled: true, reuseWaitDays: 30, expiryReminderDays: 14, assistancePercent: 95 });
    adminApi.plans.mockResolvedValue([]); adminApi.updateSettings.mockResolvedValue({});
    go('/admin/settings');
    const rem = await screen.findByLabelText(/Send renewal reminders/); await user.clear(rem); await user.type(rem, '120');
    await user.click(screen.getByRole('button', { name: 'Save settings' }));
    expect(await screen.findByText(/0 to 90 days/)).toBeInTheDocument(); expect(adminApi.updateSettings).not.toHaveBeenCalled();
    await user.clear(rem); await user.type(rem, '21'); await user.type(screen.getByLabelText('Send new-request alerts to'), 'alerts@saintpets.test');
    await user.click(screen.getByRole('button', { name: 'Save settings' }));
    await waitFor(() => expect(adminApi.updateSettings).toHaveBeenCalledWith(expect.objectContaining({ expiryReminderDays: 21, notifyEmail: 'alerts@saintpets.test' })));
  });
});
