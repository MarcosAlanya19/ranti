// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Text } from './Text';

describe('Text', () => {
  it('renders the default element for the "heading" variant', () => {
    render(<Text variant="heading">Título</Text>);
    expect(screen.getByRole('heading', { level: 1, name: 'Título' })).toBeInTheDocument();
  });

  it('renders the default element for the "body" variant', () => {
    render(<Text variant="body">Contenido</Text>);
    expect(screen.getByText('Contenido').tagName).toBe('P');
  });

  it('renders the "as" element when explicitly provided', () => {
    render(
      <Text as="label" htmlFor="email" variant="label">
        Correo
      </Text>,
    );
    expect(screen.getByText('Correo').tagName).toBe('LABEL');
  });

  it('applies the variant classes', () => {
    render(<Text variant="error">Error</Text>);
    expect(screen.getByText('Error').className).toContain('text-danger');
  });
});
