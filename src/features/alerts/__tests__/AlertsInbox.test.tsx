// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useSearchParams } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AlertsInbox } from '../components/AlertsInbox';
import type * as RepositoryModule from '../repository';

const mockUseQuery = vi.fn();
const mockAcknowledgeAlert = vi.fn().mockResolvedValue(undefined);

vi.mock('@powersync/react', () => ({
  useQuery: (sql: string, parameters: unknown[]) => mockUseQuery(sql, parameters),
}));

vi.mock('@/features/auth/hooks', () => ({
  useAuth: () => ({ profile: { uuid: 'user-1', branchUuid: 'branch-1', role: 'seller', fullName: 'Test' } }),
}));

vi.mock('@/features/alerts/repository', async () => {
  const actual = await vi.importActual<typeof RepositoryModule>('../repository');
  return { ...actual, acknowledgeAlert: (alertUuid: string) => mockAcknowledgeAlert(alertUuid) };
});

const PENDING_ALERT_ROW = {
  uuid: 'a1',
  batch_uuid: 'b1',
  batch_number: 'L1',
  expiry_date: '2026-07-20',
  product_name: 'Paracetamol',
  product_code: 'C1',
  days_remaining: 20,
  acknowledged: 0,
  generated_at: '2026-07-11T10:00:00.000Z',
};

const WARNING_ALERT_ROW = {
  ...PENDING_ALERT_ROW,
  uuid: 'a2',
  product_name: 'Ibuprofeno',
  days_remaining: 45,
};

const EXPIRED_ALERT_ROW = {
  ...PENDING_ALERT_ROW,
  uuid: 'a3',
  product_name: 'Amoxicilina',
  days_remaining: -5,
};

const ACKNOWLEDGED_ALERT_ROW = {
  ...PENDING_ALERT_ROW,
  uuid: 'a4',
  product_name: 'Vitamina C',
  acknowledged: 1,
};

function TestParams() {
  const [params] = useSearchParams();
  return <span data-testid="filter-param">{params.get('filter') ?? ''}</span>;
}

function renderInbox(initialEntry = '/alerts') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <AlertsInbox />
      <TestParams />
    </MemoryRouter>,
  );
}

describe('AlertsInbox', () => {
  beforeEach(() => {
    mockUseQuery.mockReset();
    mockAcknowledgeAlert.mockClear();
  });

  it('shows the Spanish empty message when there are no pending alerts', () => {
    mockUseQuery.mockReturnValue({ data: [], isLoading: false });

    renderInbox();

    expect(screen.getByText('No hay alertas pendientes. Todo al día.')).toBeInTheDocument();
  });

  it('shows a Skeleton while loading', () => {
    mockUseQuery.mockReturnValue({ data: [], isLoading: true });

    renderInbox();

    expect(screen.getByRole('status', { name: 'Cargando' })).toBeInTheDocument();
  });

  it('renders a severity badge per row based on daysRemaining', () => {
    mockUseQuery.mockReturnValue({
      data: [PENDING_ALERT_ROW, WARNING_ALERT_ROW, EXPIRED_ALERT_ROW],
      isLoading: false,
    });

    renderInbox();

    expect(screen.getByText('20 días').className).toContain('text-danger');
    expect(screen.getByText('45 días').className).toContain('text-warning');
    expect(screen.getByText('Vencido hace 5 días').className).toContain('text-danger');
  });

  it('hides the "Marcar atendida" action for an already-acknowledged alert', () => {
    mockUseQuery.mockReturnValue({ data: [ACKNOWLEDGED_ALERT_ROW], isLoading: false });

    renderInbox();

    expect(screen.getByText('Atendida')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Marcar atendida' })).not.toBeInTheDocument();
  });

  it('calls the repository acknowledgeAlert when "Marcar atendida" is clicked', async () => {
    mockUseQuery.mockReturnValue({ data: [PENDING_ALERT_ROW], isLoading: false });
    const user = userEvent.setup();

    renderInbox();
    await user.click(screen.getByRole('button', { name: 'Marcar atendida' }));

    expect(mockAcknowledgeAlert).toHaveBeenCalledWith('a1');
  });

  it('toggles ?filter=all in the URL when "Todas" is clicked', async () => {
    mockUseQuery.mockReturnValue({ data: [], isLoading: false });
    const user = userEvent.setup();

    renderInbox();
    await user.click(screen.getByRole('button', { name: 'Todas' }));

    expect(screen.getByTestId('filter-param')).toHaveTextContent('all');
  });

  it('drops ?filter= from the URL when switching back to the default (Pendientes)', async () => {
    mockUseQuery.mockReturnValue({ data: [], isLoading: false });
    const user = userEvent.setup();

    renderInbox('/alerts?filter=all');
    await user.click(screen.getByRole('button', { name: 'Pendientes' }));

    expect(screen.getByTestId('filter-param')).toHaveTextContent('');
  });
});
