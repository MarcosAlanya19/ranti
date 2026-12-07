// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useSearchParams } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as DatetimeModule from '@/shared/datetime';
import { StockView } from './StockView';

const mockUseQuery = vi.fn();
const mockAcknowledgeAlert = vi.fn().mockResolvedValue(undefined);

vi.mock('@powersync/react', () => ({
  useQuery: (sql: string, parameters: unknown[]) => mockUseQuery(sql, parameters),
}));

vi.mock('@/features/auth/hooks', () => ({
  useAuth: () => ({ profile: { uuid: 'user-1', branchUuid: 'branch-1', role: 'seller', fullName: 'Test' } }),
}));

vi.mock('@/features/alerts/hooks', () => ({
  acknowledgeAlert: (alertUuid: string) => mockAcknowledgeAlert(alertUuid),
}));

vi.mock('@/shared/datetime', async () => {
  const actual = await vi.importActual<typeof DatetimeModule>('@/shared/datetime');
  return { ...actual, startOfTodayIso: () => '2026-07-11T05:00:00.000Z' };
});

const DANGER_ROW = {
  batch_uuid: 'b1',
  product_name: 'Paracetamol',
  product_code: 'C1',
  base_unit: 'unidad',
  batch_number: 'L1',
  expiry_date: '2026-07-20',
  stock: 5,
  alert_uuid: 'a1',
  alert_acknowledged: 0,
};

const WARNING_ROW = {
  ...DANGER_ROW,
  batch_uuid: 'b2',
  product_name: 'Ibuprofeno',
  expiry_date: '2026-08-25',
  alert_uuid: 'a2',
  alert_acknowledged: 0,
};

const HEALTHY_ROW = {
  ...DANGER_ROW,
  batch_uuid: 'b3',
  product_name: 'Amoxicilina',
  expiry_date: '2026-11-29',
  alert_uuid: null,
  alert_acknowledged: null,
};

const ZERO_STOCK_ROW = {
  ...DANGER_ROW,
  batch_uuid: 'b4',
  product_name: 'Vitamina C',
  stock: 0,
};

const ACKNOWLEDGED_ROW = {
  ...DANGER_ROW,
  batch_uuid: 'b5',
  product_name: 'Loratadina',
  alert_uuid: 'a5',
  alert_acknowledged: 1,
};

function TestParams() {
  const [params] = useSearchParams();
  return <span data-testid="estado-param">{params.get('estado') ?? ''}</span>;
}

function renderView(initialEntry = '/stock') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <StockView />
      <TestParams />
    </MemoryRouter>,
  );
}

describe('StockView', () => {
  beforeEach(() => {
    mockUseQuery.mockReset();
    mockAcknowledgeAlert.mockClear();
  });

  it('shows the Spanish empty message when there are no batches', () => {
    mockUseQuery.mockReturnValue({ data: [], isLoading: false });

    renderView();

    expect(screen.getByText('No hay lotes en esta sede todavía.')).toBeInTheDocument();
  });

  it('shows a Skeleton while loading', () => {
    mockUseQuery.mockReturnValue({ data: [], isLoading: true });

    renderView();

    expect(screen.getByRole('status', { name: 'Cargando' })).toBeInTheDocument();
  });

  it('renders a severity badge per row based on days remaining until expiry', () => {
    mockUseQuery.mockReturnValue({ data: [DANGER_ROW, WARNING_ROW, HEALTHY_ROW], isLoading: false });

    renderView('/stock?estado=todos');

    expect(screen.getByText('9 días').className).toContain('text-danger');
    expect(screen.getByText('45 días').className).toContain('text-warning');
    expect(screen.getByText('141 días').className).toContain('text-text-2');
  });

  it('shows zero/negative stock distinctly', () => {
    mockUseQuery.mockReturnValue({ data: [ZERO_STOCK_ROW], isLoading: false });

    renderView('/stock?estado=todos');

    expect(screen.getByText('Sin stock')).toBeInTheDocument();
    expect(screen.getByText('0 unidades').className).toContain('text-danger');
  });

  it('shows a Pendiente badge in the Alerta column for a batch with an unacknowledged alert', () => {
    mockUseQuery.mockReturnValue({ data: [DANGER_ROW], isLoading: false });

    renderView();

    expect(screen.getByText('Pendiente')).toBeInTheDocument();
  });

  it('shows an Atendida badge in the Alerta column for a batch with an acknowledged alert', () => {
    mockUseQuery.mockReturnValue({ data: [ACKNOWLEDGED_ROW], isLoading: false });

    renderView();

    expect(screen.getByText('Atendida')).toBeInTheDocument();
  });

  it('shows a dash in the Alerta column for a batch that is far from expiring', () => {
    mockUseQuery.mockReturnValue({ data: [HEALTHY_ROW], isLoading: false });

    renderView('/stock?estado=todos');

    expect(screen.getByText('—')).toBeInTheDocument();
  });

  it('alerts a batch registered a moment ago, before the server has its alert', () => {
    const fresh = { alert_uuid: null, alert_acknowledged: null };
    const rows = [
      ['e0', '2026-07-10'],
      ['e30', '2026-08-10'],
      ['e60', '2026-09-09'],
      ['e90', '2026-10-09'],
      ['e91', '2026-10-10'],
    ].map(([id, expiry]) => ({ ...DANGER_ROW, ...fresh, batch_uuid: id, expiry_date: expiry }));
    mockUseQuery.mockReturnValue({ data: rows, isLoading: false });

    renderView();

    expect(screen.getAllByText('Pendiente')).toHaveLength(4);
    for (const label of ['Ya venció: retíralo', 'Faltan 30 días o menos', 'Faltan 60 días o menos', 'Faltan 90 días o menos']) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
    expect(screen.queryByRole('button', { name: /^Marcar atendida/ })).not.toBeInTheDocument();
  });

  it('says when an attended alert will open again', () => {
    mockUseQuery.mockReturnValue({
      data: [ACKNOWLEDGED_ROW, { ...ACKNOWLEDGED_ROW, batch_uuid: 'b6', expiry_date: '2026-08-25' }],
      isLoading: false,
    });

    renderView();

    expect(screen.getByText('Avisará otra vez al vencer')).toBeInTheDocument();
    expect(screen.getByText('Avisará otra vez a los 30 días')).toBeInTheDocument();
  });

  it('shows "Marcar atendida" only for a batch with a pending alert', () => {
    mockUseQuery.mockReturnValue({ data: [DANGER_ROW, ACKNOWLEDGED_ROW, HEALTHY_ROW], isLoading: false });

    renderView();

    expect(screen.getAllByRole('button', { name: /^Marcar atendida/ })).toHaveLength(1);
  });

  it('calls acknowledgeAlert when "Marcar atendida" is clicked', async () => {
    mockUseQuery.mockReturnValue({ data: [DANGER_ROW], isLoading: false });
    const user = userEvent.setup();

    renderView();
    await user.click(screen.getByRole('button', { name: 'Marcar atendida Paracetamol' }));

    expect(mockAcknowledgeAlert).toHaveBeenCalledWith('a1');
  });

  it('defaults to the "Por vencer" filter, showing only batches with an alert', () => {
    mockUseQuery.mockReturnValue({ data: [DANGER_ROW, HEALTHY_ROW], isLoading: false });

    renderView();

    expect(screen.getByText('Paracetamol')).toBeInTheDocument();
    expect(screen.queryByText('Amoxicilina')).not.toBeInTheDocument();
  });

  it('sets ?estado=todos in the URL and shows every batch when "Todos" is clicked', async () => {
    mockUseQuery.mockReturnValue({ data: [DANGER_ROW, HEALTHY_ROW], isLoading: false });
    const user = userEvent.setup();

    renderView();
    await user.click(screen.getByRole('button', { name: 'Todos' }));

    expect(screen.getByTestId('estado-param')).toHaveTextContent('todos');
    expect(screen.getByText('Amoxicilina')).toBeInTheDocument();
  });
});
