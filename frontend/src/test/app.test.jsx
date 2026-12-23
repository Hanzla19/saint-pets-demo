import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { count as countFx, plansData, settings } from './mocks';

vi.mock('../services/api', () => ({
  getSettings: vi.fn(), getPlans: vi.fn(), getMemberCount: vi.fn(), getQuote: vi.fn(),
  registerMember: vi.fn(), getRegistrationStatus: vi.fn(),
  apiError: (e) => ({ message: e?.message || 'error', fields: e?.fields || {} }),
}));
vi.mock('../components/three/HeroScene', () => ({ default: () => <div data-testid="scene" /> }));

import * as api from '../services/api';
import { SiteProvider } from '../context/SiteContext';
import Home from '../pages/Home';
import Join, { validate } from '../pages/Join';
import RegistrationSuccess from '../pages/RegistrationSuccess';
import { formatCents } from '../utils/format';

const wrap = (ui, route = '/') => render(<MemoryRouter initialEntries={[route]}><SiteProvider>{ui}</SiteProvider></MemoryRouter>);

beforeEach(() => {
  vi.clearAllMocks();
  api.getSettings.mockResolvedValue(settings);
  api.getPlans.mockResolvedValue(plansData);
  api.getMemberCount.mockResolvedValue(countFx);
});

describe('format', () => {
  it('formats cents as USD', () => { expect(formatCents(3999)).toBe('$39.99'); expect(formatCents(47988)).toBe('$479.88'); });
});

describe('Home', () => {
  it('renders the hero, 7 steps, 3 plans with real prices and the live counter', async () => {
    wrap(<Home />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Because Every Pet Deserves the Best Care.');
    expect(screen.getAllByRole('link', { name: 'Join Saint Pets' }).length).toBeGreaterThan(0);

    const steps = screen.getByRole('heading', { name: 'HOW IT WORKS' }).closest('section').querySelectorAll('ol > li');
    expect(steps).toHaveLength(7);

    await screen.findAllByText(/Full-term total \$119\.97/);
    expect(screen.getAllByText(/Full-term total/)).toHaveLength(3);
    expect(screen.getAllByText(/Full-term total \$239\.94/)).toHaveLength(1);
    expect(screen.getAllByText(/Full-term total \$479\.88/)).toHaveLength(1);
    expect(screen.getAllByRole('link', { name: /Select plan/ })).toHaveLength(3);

    await waitFor(() => expect(screen.getByText('373 MEMBERS LEFT')).toBeInTheDocument());
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '127');
  });

  it('uses the configured target in the counter heading and shows success when reached', async () => {
    api.getMemberCount.mockResolvedValue({ confirmed: 750, target: 750, remaining: 0, percent: 100, reached: true });
    wrap(<Home />);
    expect(await screen.findByText(/FIRST 750 MEMBERS/)).toBeInTheDocument();
    expect(await screen.findByText(/We did it!/)).toBeInTheDocument();
  });

  it('does not fake phone numbers: contact buttons are disabled until supplied', async () => {
    wrap(<Home />);
    await screen.findAllByText(/Full-term total/);
    const call = screen.getAllByRole('link', { name: /Call us/ })[0];
    expect(call).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getAllByText('Number coming soon').length).toBeGreaterThan(0);
  });

  it('wires real numbers into tel: and sms: links when configured', async () => {
    api.getSettings.mockResolvedValue({ ...settings, supportPhone: '(619) 555-0100', smsNumber: '(619) 555-0101' });
    wrap(<Home />);
    await waitFor(() => expect(screen.getAllByRole('link', { name: /Call us/ })[0]).toHaveAttribute('href', 'tel:6195550100'));
    expect(screen.getAllByRole('link', { name: /Text us/ })[0]).toHaveAttribute('href', 'sms:6195550101');
  });

  it('shows an honest error state, not invented data, when the API is down', async () => {
    api.getSettings.mockRejectedValue(new Error('down')); api.getPlans.mockRejectedValue(new Error('down')); api.getMemberCount.mockRejectedValue(new Error('down'));
    wrap(<Home />);
    expect(await screen.findByText(/Plans are unavailable/)).toBeInTheDocument();
    expect(screen.getByText(/member count is unavailable/)).toBeInTheDocument();
  });

  it('FAQ accordion opens one answer at a time with correct aria state', async () => {
    const user = userEvent.setup();
    wrap(<Home />);
    const q = screen.getByRole('button', { name: /Can I visit any veterinarian/ });
    expect(q).toHaveAttribute('aria-expanded', 'false');
    await user.click(q);
    expect(q).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: /What is Saint Pets/ })).toHaveAttribute('aria-expanded', 'false');
    expect(within(screen.getByRole('region', { name: /Can I visit any veterinarian/ })).getByText(/any veterinarian of your choice/)).toBeInTheDocument();
  });

  it('keeps the 95% claim conditional, never unconditional', async () => {
    wrap(<Home />);
    const text = document.body.textContent;
    expect(text).toMatch(/up to 95%/i);
    expect(text).toMatch(/subject to the membership terms/i);
  });
});

describe('Join validation (pure)', () => {
  const owner = { fullName: 'A', email: 'a@b.co', phone: '619-555-0100', city: 'SD', state: 'CA', zip: '92101' };
  it('flags every required field', () => {
    const e = validate(3, { planKey: '', owner: { fullName: '', email: 'x', phone: '1', city: '', state: '', zip: 'abc' }, pets: [{ name: '', animalType: '' }], accepted: false });
    expect(Object.keys(e)).toEqual(expect.arrayContaining(['planKey', 'owner.fullName', 'owner.email', 'owner.phone', 'owner.address.city', 'owner.address.state', 'owner.address.zip', 'pets.0.name', 'pets.0.animalType', 'acceptTerms']));
  });
  it('passes with valid data', () => {
    expect(validate(3, { planKey: '3-month', owner, pets: [{ name: 'Rex', animalType: 'Dog' }], accepted: true })).toEqual({});
  });
});

describe('Join flow', () => {
  it('walks all four steps, shows the server quote, and hands off to Stripe Checkout', async () => {
    const user = userEvent.setup();
    api.getQuote.mockResolvedValue({ quote: { subtotalMonthlyCents: 7998, discountMonthlyCents: 400, fullTermTotalCents: 22794 }, billingModel: 'upfront', amountDueNowCents: 22794 });
    api.registerMember.mockResolvedValue({ checkoutUrl: 'https://checkout.stripe.test/abc' });
    const assign = vi.fn(); Object.defineProperty(window, 'location', { value: { ...window.location, assign }, writable: true });

    wrap(<Join />, '/join?plan=3-month');
    await screen.findByText('3-Month Membership', { exact: false }).catch(() => {});
    await user.click(await screen.findByRole('button', { name: 'Continue' })); // plan preselected from ?plan=

    await user.click(screen.getByRole('button', { name: 'Continue' })); // empty step 2 must block
    expect(await screen.findAllByRole('alert')).not.toHaveLength(0);
    expect(screen.getByText('Enter your full name.')).toBeInTheDocument();

    await user.type(screen.getByLabelText('Full name'), 'Jane Doe');
    await user.type(screen.getByLabelText('Email address'), 'jane@example.com');
    await user.type(screen.getByLabelText('Phone number'), '619-555-0100');
    await user.type(screen.getByLabelText('City'), 'San Diego');
    await user.type(screen.getByLabelText('State'), 'CA');
    await user.type(screen.getByLabelText('ZIP code'), '92101');
    await user.click(screen.getByRole('button', { name: 'Continue' }));

    await user.type(screen.getByLabelText('Pet name'), 'Rex');
    await user.type(screen.getByLabelText('Kind of animal'), 'Dog');
    await user.click(screen.getByRole('button', { name: /Add another pet/ }));
    const names = screen.getAllByLabelText('Pet name'); await user.type(names[1], 'Mia');
    const kinds = screen.getAllByLabelText('Kind of animal'); await user.type(kinds[1], 'Cat');
    await user.click(screen.getByRole('button', { name: 'Continue' }));

    expect(await screen.findByText('$227.94')).toBeInTheDocument();
    expect(screen.getByText(/Multiple-pet discount/)).toBeInTheDocument();
    expect(api.getQuote).toHaveBeenLastCalledWith('3-month', 2);

    await user.click(screen.getByRole('button', { name: /Pay securely/ }));
    expect(await screen.findByText('Please accept the terms to continue.')).toBeInTheDocument();
    expect(api.registerMember).not.toHaveBeenCalled();

    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: /Pay securely/ }));
    await waitFor(() => expect(assign).toHaveBeenCalledWith('https://checkout.stripe.test/abc'));
    const sent = api.registerMember.mock.calls[0][0];
    expect(sent.pets).toHaveLength(2);
    expect(sent.acceptTerms).toBe(true);
    expect(JSON.stringify(sent)).not.toMatch(/amount|price|total/i); // the client never sends a price
  });

  it('disables payment while checkout is closed', async () => {
    api.getSettings.mockResolvedValue({ ...settings, checkoutOpen: false });
    wrap(<Join />);
    expect(await screen.findByText(/Registration isn.t open yet/)).toBeInTheDocument();
  });
});

describe('RegistrationSuccess', () => {
  it('shows the Member ID only once the server says confirmed', async () => {
    api.getRegistrationStatus.mockResolvedValue({ status: 'confirmed', memberId: 'SP-K7M2Q-9XWBD', planName: '3-Month Membership', startDate: '2026-12-19T00:00:00Z', endDate: '2027-03-19T00:00:00Z' });
    wrap(<RegistrationSuccess />, '/registration/success?session_id=cs_test_abcdefghijk');
    expect(await screen.findByTestId('member-id')).toHaveTextContent('SP-K7M2Q-9XWBD');
  });
  it('shows pending without any Member ID', async () => {
    api.getRegistrationStatus.mockResolvedValue({ status: 'pending' });
    wrap(<RegistrationSuccess />, '/registration/success?session_id=cs_test_abcdefghijk');
    expect(await screen.findByText(/Confirming your payment/)).toBeInTheDocument();
    expect(screen.queryByTestId('member-id')).toBeNull();
  });
  it('handles failure and a missing session', async () => {
    api.getRegistrationStatus.mockResolvedValue({ status: 'canceled' });
    const { unmount } = wrap(<RegistrationSuccess />, '/registration/success?session_id=cs_test_abcdefghijk');
    expect(await screen.findByText(/couldn.t complete your membership/)).toBeInTheDocument();
    unmount();
    wrap(<RegistrationSuccess />, '/registration/success');
    expect(await screen.findByText(/couldn.t find that registration/)).toBeInTheDocument();
  });
});
