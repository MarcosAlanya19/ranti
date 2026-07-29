// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { EmptyState } from './EmptyState';

describe('EmptyState', () => {
  it('renders the title', () => {
    render(<EmptyState title="Aún no hay categorías" />);
    expect(screen.getByRole('heading', { name: 'Aún no hay categorías' })).toBeInTheDocument();
  });

  it('renders the description when given', () => {
    render(<EmptyState title="Sin datos" description="Creá tu primer registro." />);
    expect(screen.getByText('Creá tu primer registro.')).toBeInTheDocument();
  });

  it('omits the description when not given', () => {
    render(<EmptyState title="Sin datos" />);
    expect(screen.queryByText('Creá tu primer registro.')).not.toBeInTheDocument();
  });

  it('renders the icon when given', () => {
    render(<EmptyState title="Sin datos" icon={<svg data-testid="empty-icon" />} />);
    expect(screen.getByTestId('empty-icon')).toBeInTheDocument();
  });

  it('renders the action when given', () => {
    render(<EmptyState title="Sin datos" action={<button type="button">Nueva categoría</button>} />);
    expect(screen.getByRole('button', { name: 'Nueva categoría' })).toBeInTheDocument();
  });
});
