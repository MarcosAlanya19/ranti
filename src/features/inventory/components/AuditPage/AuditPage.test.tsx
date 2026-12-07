// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AuditPage } from './AuditPage';

const mockUseAudits = vi.fn();

vi.mock('@/features/inventory/hooks', () => ({ useAudits: () => mockUseAudits() }));
vi.mock('../PhysicalCountView', () => ({
  PhysicalCountView: ({ onSaved }: { onSaved: () => void }) => (
    <button onClick={onSaved}>mock-save</button>
  ),
}));

function renderPage() {
  return render(
    <MemoryRouter>
      <AuditPage />
    </MemoryRouter>,
  );
}

describe('AuditPage', () => {
  it('shows the Spanish empty state when there are no audits', () => {
    mockUseAudits.mockReturnValue({ audits: [], isLoading: false });

    renderPage();

    expect(screen.getByText('Aún no se registraron auditorías.')).toBeInTheDocument();
  });

  it('lists audits with their precision metrics and a resolve-in-Ajustes link', () => {
    mockUseAudits.mockReturnValue({
      audits: [
        {
          uuid: 'audit-1',
          branchUuid: 'branch-1',
          userUuid: 'user-1',
          countedBatches: 12,
  eligibleBatches: 20,
          lineAccuracy: 91.67,
          quantityAccuracy: 88.5,
          differences: 3,
          createdAt: '2026-07-11T10:00:00.000Z',
        },
      ],
      isLoading: false,
    });

    renderPage();

    expect(screen.getByText('12 de 20')).toBeInTheDocument();
    expect(screen.getByText('91.67%')).toBeInTheDocument();
    expect(screen.getByText('88.5%')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Resolver en Ajustes' })).toBeInTheDocument();
  });

  it('opens the counting modal on "Nueva auditoría" and closes it when the count flow reports saved', async () => {
    mockUseAudits.mockReturnValue({ audits: [], isLoading: false });
    const user = userEvent.setup();

    renderPage();
    await user.click(screen.getByRole('button', { name: 'Nueva auditoría' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'mock-save' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
