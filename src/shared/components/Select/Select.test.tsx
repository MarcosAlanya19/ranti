// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Select } from './Select';

const OPTIONS = [
  { value: 'a', label: 'Sede A' },
  { value: 'b', label: 'Sede B' },
];

describe('Select', () => {
  it('renders all options and a disabled placeholder', () => {
    render(<Select aria-label="Sede" options={OPTIONS} placeholder="Elige una sede" />);
    expect(screen.getByRole('option', { name: 'Elige una sede' })).toBeDisabled();
    expect(screen.getAllByRole('option')).toHaveLength(3);
  });

  it('fires native onChange with the selected value', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Select aria-label="Sede" options={OPTIONS} onChange={onChange} defaultValue="a" />);
    await user.selectOptions(screen.getByRole('combobox'), 'b');
    expect(onChange).toHaveBeenCalledTimes(1);
    expect((screen.getByRole('combobox') as HTMLSelectElement).value).toBe('b');
  });

  it('merges custom className with base styling', () => {
    render(<Select aria-label="Sede" options={OPTIONS} className="w-full" />);
    const select = screen.getByRole('combobox');
    expect(select.className).toContain('w-full');
    expect(select.className).toContain('rounded-md');
  });
});
