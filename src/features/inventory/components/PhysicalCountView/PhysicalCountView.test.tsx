// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { PhysicalCountView } from './PhysicalCountView';

const mockUsePhysicalCount = vi.fn();

vi.mock('@/features/inventory/hooks', () => ({
  PHYSICAL_COUNT_STATUS: { Idle: 'idle', Loading: 'loading', Ready: 'ready', Saving: 'saving', Error: 'error' },
  usePhysicalCount: () => mockUsePhysicalCount(),
}));

const PHYSICAL_COUNT_STATUS = {
  Idle: 'idle',
  Loading: 'loading',
  Ready: 'ready',
  Saving: 'saving',
  Error: 'error',
} as const;

function baseHook(overrides: Partial<ReturnType<typeof mockUsePhysicalCount>> = {}) {
  return {
    status: PHYSICAL_COUNT_STATUS.Idle,
    batches: [],
    accuracy: { lines: [], totalLines: 0, accurateLines: 0, lineAccuracyPercent: 100, quantityPrecisionPercent: 100 },
    hasDiscrepancies: false,
    loadBatches: vi.fn(),
    setCounted: vi.fn(),
    registerAdjustments: vi.fn(),
    ...overrides,
  };
}

describe('PhysicalCountView', () => {
  it('renders both OE.1 accuracy metrics from the hook', () => {
    mockUsePhysicalCount.mockReturnValue(
      baseHook({
        status: PHYSICAL_COUNT_STATUS.Ready,
        batches: [
          { batchUuid: 'b1', productUuid: 'p1', productName: 'Paracetamol', batchNumber: 'L1', expiryDate: '2026-12-31', calculatedStock: 10 },
          { batchUuid: 'b2', productUuid: 'p2', productName: 'Ibuprofeno', batchNumber: 'L2', expiryDate: '2026-12-31', calculatedStock: 5 },
        ],
        accuracy: {
          lines: [
            { batchUuid: 'b1', calculatedStock: 10, countedStock: 8, difference: -2, isAccurate: false },
            { batchUuid: 'b2', calculatedStock: 5, countedStock: 5, difference: 0, isAccurate: true },
          ],
          totalLines: 2,
          accurateLines: 1,
          lineAccuracyPercent: 50,
          quantityPrecisionPercent: 86.67,
        },
        hasDiscrepancies: true,
      }),
    );

    render(<PhysicalCountView />);

    expect(screen.getByText('50%')).toBeInTheDocument();
    expect(screen.getByText('86.67%')).toBeInTheDocument();
    expect(screen.getByText('1 de 2 lotes')).toBeInTheDocument();
  });

  it('disables "Registrar ajustes" when every line already matches', () => {
    mockUsePhysicalCount.mockReturnValue(
      baseHook({
        status: PHYSICAL_COUNT_STATUS.Ready,
        batches: [
          { batchUuid: 'b1', productUuid: 'p1', productName: 'Paracetamol', batchNumber: 'L1', expiryDate: '2026-12-31', calculatedStock: 10 },
        ],
        accuracy: {
          lines: [{ batchUuid: 'b1', calculatedStock: 10, countedStock: 10, difference: 0, isAccurate: true }],
          totalLines: 1,
          accurateLines: 1,
          lineAccuracyPercent: 100,
          quantityPrecisionPercent: 100,
        },
        hasDiscrepancies: false,
      }),
    );

    render(<PhysicalCountView />);

    expect(screen.getByRole('button', { name: 'Registrar ajustes' })).toBeDisabled();
  });

  it('asks for confirmation before calling registerAdjustments', async () => {
    const registerAdjustments = vi.fn();
    mockUsePhysicalCount.mockReturnValue(
      baseHook({
        status: PHYSICAL_COUNT_STATUS.Ready,
        batches: [
          { batchUuid: 'b1', productUuid: 'p1', productName: 'Paracetamol', batchNumber: 'L1', expiryDate: '2026-12-31', calculatedStock: 10 },
        ],
        accuracy: {
          lines: [{ batchUuid: 'b1', calculatedStock: 10, countedStock: 8, difference: -2, isAccurate: false }],
          totalLines: 1,
          accurateLines: 0,
          lineAccuracyPercent: 0,
          quantityPrecisionPercent: 80,
        },
        hasDiscrepancies: true,
        registerAdjustments,
      }),
    );
    const user = userEvent.setup();

    render(<PhysicalCountView />);
    await user.click(screen.getByRole('button', { name: 'Registrar ajustes' }));

    expect(registerAdjustments).not.toHaveBeenCalled();
    expect(screen.getByText(/no se puede deshacer/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Confirmar' }));
    expect(registerAdjustments).toHaveBeenCalledTimes(1);
  });
});
