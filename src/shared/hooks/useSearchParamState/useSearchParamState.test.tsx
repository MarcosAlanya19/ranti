// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation, useNavigationType } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { useSearchParamState } from './useSearchParamState';

function LocationDisplay() {
  const location = useLocation();
  const navigationType = useNavigationType();
  return (
    <span data-testid="location" data-navigation-type={navigationType}>
      {location.pathname + location.search}
    </span>
  );
}

function Harness({ paramKey, defaultValue }: { paramKey: string; defaultValue?: string }) {
  const [value, setValue] = useSearchParamState(paramKey, defaultValue);
  return (
    <div>
      <span data-testid="value">{value}</span>
      <button onClick={() => setValue('kardex')}>set-kardex</button>
      <button onClick={() => setValue(defaultValue ?? '')}>reset</button>
      <LocationDisplay />
    </div>
  );
}

function renderHarness(initialEntry: string, props: { paramKey: string; defaultValue?: string }) {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Harness {...props} />
    </MemoryRouter>,
  );
}

describe('useSearchParamState', () => {
  it('reads the initial value from the URL', () => {
    renderHarness('/inventory?tab=kardex', { paramKey: 'tab' });
    expect(screen.getByTestId('value')).toHaveTextContent('kardex');
  });

  it('falls back to the default value when the param is absent', () => {
    renderHarness('/inventory', { paramKey: 'tab', defaultValue: 'purchase-entry' });
    expect(screen.getByTestId('value')).toHaveTextContent('purchase-entry');
  });

  it('sets the param in the URL when the value changes', async () => {
    const user = userEvent.setup();
    renderHarness('/inventory', { paramKey: 'tab' });

    await user.click(screen.getByRole('button', { name: 'set-kardex' }));

    expect(screen.getByTestId('value')).toHaveTextContent('kardex');
    expect(screen.getByTestId('location')).toHaveTextContent('/inventory?tab=kardex');
  });

  it('removes the param from the URL when set back to the default/empty value', async () => {
    const user = userEvent.setup();
    renderHarness('/inventory?tab=kardex', { paramKey: 'tab', defaultValue: '' });

    await user.click(screen.getByRole('button', { name: 'reset' }));

    expect(screen.getByTestId('value')).toHaveTextContent('');
    expect(screen.getByTestId('location')).toHaveTextContent('/inventory');
    expect(screen.getByTestId('location')).not.toHaveTextContent('?');
  });

  it('replaces history entries instead of pushing new ones', async () => {
    const user = userEvent.setup();
    renderHarness('/inventory', { paramKey: 'tab' });

    await user.click(screen.getByRole('button', { name: 'set-kardex' }));

    expect(screen.getByTestId('location')).toHaveAttribute('data-navigation-type', 'REPLACE');
  });
});
