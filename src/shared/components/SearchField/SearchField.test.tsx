// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { SearchField } from './SearchField';

describe('SearchField', () => {
  it('debounces keystrokes and calls onSearch once, after the delay, with the last value', async () => {
    const onSearch = vi.fn();
    const user = userEvent.setup();
    render(<SearchField onSearch={onSearch} placeholder="Buscar" delay={50} />);

    await user.type(screen.getByPlaceholderText('Buscar'), 'para');
    expect(onSearch).not.toHaveBeenCalled();

    await new Promise((resolve) => setTimeout(resolve, 150));

    expect(onSearch).toHaveBeenCalledTimes(1);
    expect(onSearch).toHaveBeenCalledWith('para');
  });

  it('seeds the input from an initial value', () => {
    render(<SearchField value="ibu" onSearch={vi.fn()} />);
    expect(screen.getByDisplayValue('ibu')).toBeInTheDocument();
  });

  it('renders the optional icon slot', () => {
    render(<SearchField onSearch={vi.fn()} icon={<span data-testid="magnifier" />} />);
    expect(screen.getByTestId('magnifier')).toBeInTheDocument();
  });
});
