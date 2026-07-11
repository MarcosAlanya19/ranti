// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Skeleton } from './Skeleton';

describe('Skeleton', () => {
  it('renders a single pulsing block by default', () => {
    render(<Skeleton />);
    expect(screen.getByRole('status', { name: 'Cargando' })).toHaveClass('animate-pulse');
  });

  it('renders "lines" independent blocks when greater than 1', () => {
    const { container } = render(<Skeleton lines={3} />);
    expect(container.querySelectorAll('.animate-pulse')).toHaveLength(3);
  });

  it('passes className through to the block', () => {
    render(<Skeleton className="h-8 w-2/3" />);
    expect(screen.getByRole('status', { name: 'Cargando' }).className).toContain('h-8 w-2/3');
  });
});
