// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Logo } from './Logo';

describe('Logo', () => {
  it('renders an svg with an accessible title', () => {
    render(<Logo />);
    expect(screen.getByRole('img', { name: 'Ranti' })).toBeInTheDocument();
  });

  it('defaults to a 24px size', () => {
    render(<Logo />);
    const svg = screen.getByRole('img', { name: 'Ranti' });
    expect(svg).toHaveAttribute('width', '24');
    expect(svg).toHaveAttribute('height', '24');
  });

  it('applies a custom size', () => {
    render(<Logo size={32} />);
    const svg = screen.getByRole('img', { name: 'Ranti' });
    expect(svg).toHaveAttribute('width', '32');
    expect(svg).toHaveAttribute('height', '32');
  });

  it('applies the given className', () => {
    render(<Logo className="text-primary-700" />);
    expect(screen.getByRole('img', { name: 'Ranti' })).toHaveClass('text-primary-700');
  });
});
