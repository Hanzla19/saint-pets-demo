import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { count, plansData, settings } from './mocks';

vi.mock('../services/api', () => ({
  getSettings: vi.fn(), getPlans: vi.fn(), getMemberCount: vi.fn(), getQuote: vi.fn(), registerMember: vi.fn(), getRegistrationStatus: vi.fn(),
  submitAssistance: vi.fn(), getRenewal: vi.fn(), startRenewal: vi.fn(),
  apiError: (e) => ({ message: e?.message || 'Something went wrong', fields: e?.fields || {} }),
}));
import * as api from '../services/api';
import { SiteProvider } from '../context/SiteContext';
import Assistance, { checkFiles, validate } from '../pages/Assistance';
import Renew from '../pages/Renew';
import RegistrationSuccess from '../pages/RegistrationSuccess';

const wrap = (ui, route = '/') => render(<MemoryRouter initialEntries={[route]}><SiteProvider>{ui}</SiteProvider></MemoryRouter>);
const file = (name, bytes = 1000, type = 'image/jpeg') => new File([new Uint8Array(bytes)], name, { type });

beforeEach(() => {
  vi.clearAllMocks();
  api.getSettings.mockResolvedValue(settings); api.getPlans.mockResolvedValue(plansData); api.getMemberCount.mockResolvedValue(count);
});

describe('file checks (client-side, instant feedback)', () => {
  it('accepts images and PDFs, rejects other types and oversize files, and enforces the count', () => {
    const r = checkFiles([], [file('a.jpg'), file('b.PDF', 10, 'application/pdf'), file('c.heic'), file('virus.exe'), file('notes.txt'), file('huge.png', 9 * 1024 * 1024)], 6);
    expect(r.accepted.map((f) => f.name)).toEqual(['a.jpg', 'b.PDF', 'c.heic']);
    expect(r.problems).toHaveLength(3);
    expect(r.problems.join(' ')).toMatch(/virus\.exe/); expect(r.problems.join(' ')).toMatch(/8 MB/);
    const full = checkFiles([file('1.jpg'), file('2.jpg')], [file('3.jpg')], 2);
    expect(full.accepted).toHaveLength(2); expect(full.problems[0]).toMatch(/up to 2 files/);
  });
  it('validates every required field of the request', () => {
    const e = validate({ memberId: 'bad', ownerName: '', petName: '', clinicName: '', clinicAddress: '', clinicPhone: '1', billAmount: 'abc', description: '' }, []);
    expect(Object.keys(e).sort()).toEqual(['billAmount', 'bills', 'clinicAddress', 'clinicName', 'clinicPhone', 'memberId', 'ownerName', 'petName']);
    expect(validate({ memberId: 'SP-ABCDE-23456', ownerName: 'A', petName: 'B', clinicName: 'C', clinicAddress: 'D', clinicPhone: '619-555-0123', billAmount: '$1,250.50', description: '' }, [file('x.jpg')])).toEqual({});
  });
});

describe('Assistance request form', () => {
  const fill = async (user) => {
    await user.type(screen.getByLabelText('Member ID'), 'sp-abcde-23456');
    await user.type(screen.getByLabelText('Owner name'), 'Alice Active'); await user.type(screen.getByLabelText('Pet name'), 'Rex');
    await user.type(screen.getByLabelText('Clinic name'), 'Happy Paws'); await user.type(screen.getByLabelText('Clinic phone'), '619-555-0123');
    await user.type(screen.getByLabelText('Clinic address or location'), '12 Main St'); await user.type(screen.getByLabelText('Bill amount (USD)'), '125.50');
  };

  it('blocks an empty submission and explains what is missing', async () => {
    const user = userEvent.setup(); wrap(<Assistance />);
    await user.click(screen.getByRole('button', { name: 'Send request' }));
    expect(await screen.findByText(/Enter your Member ID/)).toBeInTheDocument();
    expect(screen.getByText(/Attach at least one photo/)).toBeInTheDocument();
    expect(api.submitAssistance).not.toHaveBeenCalled();
  });

  it('uploads bills as multipart form data and shows the request number without claiming payment', async () => {
    const user = userEvent.setup(); api.submitAssistance.mockResolvedValue({ requestNumber: 'SR-AB23CD' });
    wrap(<Assistance />); await fill(user);
    await user.upload(screen.getByLabelText(/Photos or PDFs of the veterinary bill/), [file('bill1.jpg'), file('bill2.pdf', 500, 'application/pdf')]);
    await user.upload(screen.getByLabelText(/Other supporting documents/), file('records.pdf', 500, 'application/pdf'));
    expect(screen.getByText('bill1.jpg')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Send request' }));
    expect(await screen.findByTestId('request-number')).toHaveTextContent('SR-AB23CD');
    const fd = api.submitAssistance.mock.calls[0][0];
    expect(fd.get('memberId')).toBe('SP-ABCDE-23456'); expect(fd.get('billAmount')).toBe('125.50');
    expect(fd.getAll('bills').map((f) => f.name)).toEqual(['bill1.jpg', 'bill2.pdf']); expect(fd.getAll('documents').map((f) => f.name)).toEqual(['records.pdf']);
    expect(screen.getByText(/doesn.t mean the bill has been approved or paid/)).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/has been paid|we.ve paid/i);
  });

  it('lets people remove a file and rejects bad files with a clear message', async () => {
    const user = userEvent.setup(); wrap(<Assistance />);
    const input = screen.getByLabelText(/Photos or PDFs of the veterinary bill/);
    await user.upload(input, [file('keep.jpg'), file('drop.png')]);
    await user.click(screen.getByRole('button', { name: 'Remove drop.png' }));
    expect(screen.queryByText('drop.png')).toBeNull(); expect(screen.getByText('keep.jpg')).toBeInTheDocument();
    await userEvent.setup({ applyAccept: false }).upload(input, file('setup.exe', 10, 'application/x-msdownload'));
    expect(await screen.findByText(/setup\.exe: use a JPG/)).toBeInTheDocument();
  });

  it('shows the server’s reason (e.g. membership recently used) and keeps what the person typed', async () => {
    const user = userEvent.setup(); api.submitAssistance.mockRejectedValue({ message: 'This membership can be used again on January 20, 2027.' });
    wrap(<Assistance />); await fill(user);
    await user.upload(screen.getByLabelText(/Photos or PDFs of the veterinary bill/), file('b.jpg'));
    await user.click(screen.getByRole('button', { name: 'Send request' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/used again on January 20, 2027/);
    expect(screen.getByLabelText('Clinic name')).toHaveValue('Happy Paws'); expect(screen.getByRole('button', { name: 'Send request' })).toBeEnabled();
  });
});

describe('Renewal page', () => {
  const info = { firstName: 'Alice', current: { plan: '3-Month Membership', durationMonths: 3, endDate: '2027-01-10T00:00:00Z', status: 'active' }, pets: [{ id: 'p1', name: 'Rex', animalType: 'Dog' }, { id: 'p2', name: 'Mia', animalType: 'Cat' }], defaultPlanKey: '3-month', plans: plansData.plans.map((p) => ({ key: p.key, name: p.name, durationMonths: p.durationMonths, monthlyPriceCents: p.monthlyPriceCents })), discount: null, billingModel: 'upfront', checkoutOpen: true };
  const go = () => wrap(<Routes><Route path="/renew/:token" element={<Renew />} /></Routes>, '/renew/tok123');
  beforeEach(() => api.getQuote.mockResolvedValue({ quote: { subtotalMonthlyCents: 7998, discountMonthlyCents: 0, fullTermTotalCents: 23994 }, amountDueNowCents: 23994 }));

  it('shows the current term, prices the choice, and hands off to Stripe with the chosen plan and pets', async () => {
    const user = userEvent.setup(); api.getRenewal.mockResolvedValue(info); api.startRenewal.mockResolvedValue({ checkoutUrl: 'https://checkout.stripe.test/r' });
    const assign = vi.fn(); Object.defineProperty(window, 'location', { value: { ...window.location, assign }, writable: true });
    go();
    expect(await screen.findByText(/Hi Alice/)).toBeInTheDocument(); expect(screen.getByText(/new term begins right when this one ends/)).toBeInTheDocument();
    expect(await screen.findByText('$239.94')).toBeInTheDocument(); expect(api.getQuote).toHaveBeenLastCalledWith('3-month', 2);
    await user.click(screen.getByLabelText(/6 months/)); expect(api.getQuote).toHaveBeenLastCalledWith('6-month', 2);
    await user.click(screen.getByLabelText(/Mia/)); await waitFor(() => expect(api.getQuote).toHaveBeenLastCalledWith('6-month', 1));
    await user.click(screen.getByRole('button', { name: 'Renew securely' }));
    await waitFor(() => expect(assign).toHaveBeenCalledWith('https://checkout.stripe.test/r'));
    expect(api.startRenewal).toHaveBeenCalledWith('tok123', { planKey: '6-month', petIds: ['p1'] });
  });
  it('cannot be submitted with no pets selected', async () => {
    const user = userEvent.setup(); api.getRenewal.mockResolvedValue(info); go();
    await user.click(await screen.findByLabelText(/Rex/)); await user.click(screen.getByLabelText(/Mia/));
    expect(screen.getByRole('button', { name: 'Renew securely' })).toBeDisabled();
  });
  it('explains an expired or invalid link plainly', async () => {
    api.getRenewal.mockRejectedValue({ message: 'This renewal link has expired. Please contact support for a new one.' }); go();
    expect(await screen.findByRole('alert')).toHaveTextContent(/has expired/); expect(screen.queryByRole('button', { name: 'Renew securely' })).toBeNull();
  });
  it('says renewals are not open when checkout is closed', async () => {
    api.getRenewal.mockResolvedValue({ ...info, checkoutOpen: false }); go();
    expect(await screen.findByText(/Renewals aren.t open yet/)).toBeInTheDocument(); expect(screen.getByRole('button', { name: 'Renew securely' })).toBeDisabled();
  });
  it('confirmation page words a renewal differently from a first sign-up', async () => {
    api.getRegistrationStatus.mockResolvedValue({ status: 'confirmed', renewal: true, memberId: 'SP-AAAAA-AAAAA', planName: '3-Month Membership', startDate: '2027-01-10', endDate: '2027-04-10' });
    wrap(<RegistrationSuccess />, '/registration/success?session_id=cs_test_abcdefghijk');
    expect(await screen.findByRole('heading', { name: 'Your membership is renewed!' })).toBeInTheDocument();
  });
});
