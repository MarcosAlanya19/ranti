// @vitest-environment jsdom
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuditSnapshot } from '@/features/inventory/domain';
import type * as RepositoryModule from '@/features/inventory/repository';
import { PhysicalCountView } from './PhysicalCountView';

const createAudit = vi.fn<(audit: AuditSnapshot) => Promise<void>>();

function batch(batchUuid: string, productName: string, calculatedStock: number) {
  return { batchUuid, productUuid: batchUuid, productName, batchNumber: 'L1', expiryDate: '2099-12-31', calculatedStock };
}

vi.mock('@/lib/powersync', () => ({ getPowerSync: vi.fn() }));
vi.mock('@/features/inventory/repository', async (importOriginal) => ({
  ...(await importOriginal<typeof RepositoryModule>()),
  getAllStockByBatch: () =>
    Promise.resolve([batch('a', 'Paracetamol', 10), batch('b', 'Ibuprofeno', 5), batch('c', 'Gasa', 0)]),
  createAudit: (audit: AuditSnapshot) => createAudit(audit),
}));
vi.mock('@/features/auth/hooks', () => {
  const profile = { uuid: 'user-1', branchUuid: 'branch-1' };
  return { useAuth: () => ({ profile }) };
});
vi.mock('@/shared/services/toast', () => ({ notify: { success: vi.fn(), error: vi.fn() } }));

const field = (name: string) => screen.getByLabelText(`Cantidad contada de ${name} (L1)`);

async function startCount(onSaved = vi.fn()) {
  const user = userEvent.setup();
  render(<PhysicalCountView onSaved={onSaved} />);
  await user.click(screen.getByRole('button', { name: 'Empezar conteo' }));
  await screen.findByText('Paracetamol');
  return user;
}

describe('PhysicalCountView', () => {
  beforeEach(() => {
    createAudit.mockReset().mockResolvedValue(undefined);
  });

  it('is a blind count: empty fields and no system figures until comparing', async () => {
    await startCount();

    expect(field('Paracetamol')).toHaveValue(null);
    expect(screen.queryByText('10')).not.toBeInTheDocument();
    expect(screen.queryByText('% de líneas exactas')).not.toBeInTheDocument();
    expect(screen.getByText('Contados 0 de 2 lotes')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Comparar con el sistema' })).toBeDisabled();
  });

  it('measures only the counted batches and saves the coverage', async () => {
    const onSaved = vi.fn();
    const user = await startCount(onSaved);

    await user.type(field('Paracetamol'), '8');
    await user.click(screen.getByRole('button', { name: 'Comparar con el sistema' }));

    expect(screen.getByText('0%')).toBeInTheDocument();
    expect(screen.getByText('80%')).toBeInTheDocument();
    expect(screen.getByText('-2')).toBeInTheDocument();
    expect(screen.getByText(/Contados 1 de 2 lotes\. El resultado solo representa/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Guardar auditoría' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(createAudit).toHaveBeenCalledWith(
      expect.objectContaining({ countedBatches: 1, eligibleBatches: 2, lineAccuracy: 0, quantityAccuracy: 80 }),
    );
  });

  it('keeps what was typed when going back to count more, and forgets a cleared field', async () => {
    const user = await startCount();
    await user.type(field('Paracetamol'), '10');
    await user.click(screen.getByRole('button', { name: 'Comparar con el sistema' }));
    await user.click(screen.getByRole('button', { name: 'Seguir contando' }));

    expect(field('Paracetamol')).toHaveValue(10);
    await user.clear(field('Paracetamol'));
    expect(screen.getByText('Contados 0 de 2 lotes')).toBeInTheDocument();
  });

  it('rejects an invalid quantity', async () => {
    const user = await startCount();
    await user.type(field('Paracetamol'), '-3');

    expect(screen.getByText('La cantidad contada no puede ser negativa')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Comparar con el sistema' })).toBeDisabled();
  });

  it('lets units found in a sold-out batch be recorded', async () => {
    const user = await startCount();
    expect(screen.queryByText('Gasa')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Encontré un lote agotado (1)' }));
    await user.type(field('Gasa'), '3');

    expect(screen.getByText('Contados 1 de 3 lotes')).toBeInTheDocument();
  });

  it('shows the reason and stays open when saving fails', async () => {
    createAudit.mockRejectedValue(new Error('No se pudo guardar'));
    const onSaved = vi.fn();
    const user = await startCount(onSaved);
    await user.type(field('Paracetamol'), '10');
    await user.click(screen.getByRole('button', { name: 'Comparar con el sistema' }));
    await user.click(screen.getByRole('button', { name: 'Guardar auditoría' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo guardar');
    expect(onSaved).not.toHaveBeenCalled();
  });
});
