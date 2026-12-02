// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { PhysicalCountView } from './PhysicalCountView';

const mockUsePhysicalCount = vi.fn();

vi.mock('@/features/inventory/hooks', () => ({
  PHYSICAL_COUNT_STATUS: { Idle: 'idle', Loading: 'loading', Ready: 'ready', Error: 'error' },
  usePhysicalCount: () => mockUsePhysicalCount(),
}));

const PHYSICAL_COUNT_STATUS = {
  Idle: 'idle',
  Loading: 'loading',
  Ready: 'ready',
  Error: 'error',
} as const;

function baseHook(overrides: Partial<ReturnType<typeof mockUsePhysicalCount>> = {}) {
  return {
    status: PHYSICAL_COUNT_STATUS.Idle,
    batches: [],
    accuracy: { lines: [], totalLines: 0, accurateLines: 0, lineAccuracyPercent: 100, quantityPrecisionPercent: 100 },
    loadBatches: vi.fn(),
    setCounted: vi.fn(),
    saveAudit: vi.fn(),
    isSaving: false,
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
      }),
    );

    render(<PhysicalCountView onSaved={vi.fn()} />);

    expect(screen.getByText('50%')).toBeInTheDocument();
    expect(screen.getByText('86.67%')).toBeInTheDocument();
    expect(screen.getByText('1 de 2 lotes')).toBeInTheDocument();
  });

  it('saves the audit snapshot and notifies onSaved on success', async () => {
    const saveAudit = vi.fn().mockResolvedValue({ ok: true, value: undefined });
    const onSaved = vi.fn();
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
        saveAudit,
      }),
    );
    const user = userEvent.setup();

    render(<PhysicalCountView onSaved={onSaved} />);
    await user.click(screen.getByRole('button', { name: 'Guardar auditoría' }));

    expect(saveAudit).toHaveBeenCalledTimes(1);
    expect(onSaved).toHaveBeenCalledTimes(1);
  });

  it('does not call onSaved when saveAudit fails (returns { ok: false })', async () => {
    const saveAudit = vi.fn().mockResolvedValue({ ok: false, error: new Error('save failed') });
    const onSaved = vi.fn();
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
        saveAudit,
      }),
    );
    const user = userEvent.setup();

    render(<PhysicalCountView onSaved={onSaved} />);
    await user.click(screen.getByRole('button', { name: 'Guardar auditoría' }));

    expect(saveAudit).toHaveBeenCalledTimes(1);
    expect(onSaved).not.toHaveBeenCalled();
  });
});
