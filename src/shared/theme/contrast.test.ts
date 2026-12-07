import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Reads the real tokens of index.css, so a color that hides a text, a field or a card in
// one of the two themes fails here instead of being found on the screen.
const css = readFileSync(new URL('../../index.css', import.meta.url), 'utf8');

function tokensOf(block: string): Record<string, string> {
  return Object.fromEntries([...block.matchAll(/--color-([\w-]+):\s*(#[0-9a-f]{6})/g)].map(([, name, hex]) => [name, hex]));
}
const light = tokensOf(css.slice(css.indexOf('@theme'), css.indexOf('@keyframes')));
const dark = { ...light, ...tokensOf(css.slice(css.lastIndexOf("[data-theme='dark']"))) };

function rgb(hex: string): number[] {
  return [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16));
}

function luminance(color: number[]): number {
  const [r, g, b] = color.map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: number[], b: number[]): number {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}

// `color/10` over a background, as Tailwind's opacity modifier paints it.
function tint(color: number[], percent: number, background: number[]): number[] {
  return color.map((channel, index) => (channel * percent + background[index] * (100 - percent)) / 100);
}

describe.each([
  ['light', light],
  ['dark', dark],
])('%s theme', (_name, tokens) => {
  const color = (name: string) => rgb(tokens[name]);

  it.each(
    ['text', 'text-2', 'text-3', 'danger', 'warning-strong', 'success-strong'].flatMap((text) =>
      ['page', 'surface', 'surface-2', 'field'].map((background) => [text, background]),
    ),
  )('%s is readable on %s', (text, background) => {
    expect(contrast(color(text), color(background))).toBeGreaterThanOrEqual(4.5);
  });

  it.each([
    ['on-primary', 'primary'],
    ['on-primary', 'primary-hover'],
    ['on-danger', 'danger'],
    ['primary', 'primary-tint'],
    ['text-2', 'primary-tint'],
    ['nav-text', 'nav'],
    ['nav-text', 'nav-active'],
    ['nav-text-2', 'nav'],
    ['nav-text-2', 'nav-2'],
  ])('%s is readable on %s', (text, background) => {
    expect(contrast(color(text), color(background))).toBeGreaterThanOrEqual(4.5);
  });

  it.each([
    ['danger', 'danger'],
    ['warning-strong', 'warning'],
    ['success-strong', 'success'],
  ])('a %s badge is readable on its own tint', (text, base) => {
    expect(contrast(color(text), tint(color(base), 10, color('surface')))).toBeGreaterThanOrEqual(4.5);
  });

  it.each(['nav-danger', 'nav-warning', 'nav-success'])('a %s badge is readable in the bell', (name) => {
    expect(contrast(color(name), tint(color(name), 15, color('nav-2')))).toBeGreaterThanOrEqual(4.5);
  });

  it.each(['surface', 'page', 'field'])('the border of a field stands out on %s', (background) => {
    expect(contrast(color('field-border'), color(background))).toBeGreaterThanOrEqual(3);
  });

  it('tells the page, a card and a table header apart', () => {
    expect(contrast(color('surface'), color('page'))).toBeGreaterThanOrEqual(1.1);
    expect(contrast(color('surface-2'), color('surface'))).toBeGreaterThanOrEqual(1.2);
    expect(contrast(color('border'), color('surface'))).toBeGreaterThanOrEqual(1.4);
  });
});

describe('browser-drawn controls', () => {
  it('follow the theme: open lists, date pickers and scrollbars', () => {
    expect(css).toMatch(/:root \{\s*color-scheme: light;/);
    expect(css).toMatch(/\[data-theme='dark'\] \{\s*color-scheme: dark;/);
  });
});
