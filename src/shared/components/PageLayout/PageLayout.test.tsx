// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PageLayout } from './PageLayout';

describe('PageLayout', () => {
  it('renders the title as a heading', () => {
    render(<PageLayout title="Productos">contenido</PageLayout>);
    expect(screen.getByRole('heading', { name: 'Productos' })).toBeInTheDocument();
  });

  it('renders the description when given', () => {
    render(
      <PageLayout title="Stock" description="Lotes y vencimientos">
        contenido
      </PageLayout>,
    );
    expect(screen.getByText('Lotes y vencimientos')).toBeInTheDocument();
  });

  it('omits the description when not given', () => {
    render(<PageLayout title="Stock">contenido</PageLayout>);
    expect(screen.queryByText('Lotes y vencimientos')).not.toBeInTheDocument();
  });

  it('renders actions when given', () => {
    render(
      <PageLayout title="Productos" actions={<button type="button">Nuevo producto</button>}>
        contenido
      </PageLayout>,
    );
    expect(screen.getByRole('button', { name: 'Nuevo producto' })).toBeInTheDocument();
  });

  it('renders the footer when given', () => {
    render(
      <PageLayout title="Productos" footer={<div>Página 1 de 3</div>}>
        contenido
      </PageLayout>,
    );
    expect(screen.getByText('Página 1 de 3')).toBeInTheDocument();
  });

  it('wraps the footer in a sticky bottom bar', () => {
    render(
      <PageLayout title="Productos" footer={<div>Página 1 de 3</div>}>
        contenido
      </PageLayout>,
    );
    expect(screen.getByText('Página 1 de 3').parentElement).toHaveClass('sticky', 'bottom-0');
  });

  it('renders no sticky bar when footer is absent', () => {
    const { container } = render(<PageLayout title="Productos">contenido</PageLayout>);
    expect(container.querySelector('.sticky')).not.toBeInTheDocument();
  });

  it('renders children', () => {
    render(<PageLayout title="Productos">contenido del cuerpo</PageLayout>);
    expect(screen.getByText('contenido del cuerpo')).toBeInTheDocument();
  });

  it('adds a bottom divider under the header row to separate it from the body', () => {
    render(<PageLayout title="Productos">contenido</PageLayout>);
    const heading = screen.getByRole('heading', { name: 'Productos' });
    const headerRow = heading.parentElement?.parentElement;
    expect(headerRow).toHaveClass('border-b', 'border-border');
  });
});
