import { describe, expect, it } from 'vitest';
import { buildCsv } from '../domain/csv';

describe('buildCsv', () => {
  it('prepends a UTF-8 BOM', () => {
    const csv = buildCsv(['a'], [['x']]);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
  });

  it('builds the header row followed by each data row, CRLF-terminated', () => {
    const csv = buildCsv(['h1', 'h2'], [['r1c1', 'r1c2']]);
    expect(csv.slice(1).split('\r\n')).toEqual(['h1,h2', 'r1c1,r1c2', '']);
  });

  it('quotes a field containing a comma', () => {
    const csv = buildCsv(['a', 'b'], [['x,y', 'z']]);
    expect(csv).toContain('"x,y",z');
  });

  it('doubles embedded double quotes and wraps the field in quotes', () => {
    const csv = buildCsv(['a'], [['She said "hi"']]);
    expect(csv).toContain('"She said ""hi"""');
  });

  it('quotes a field containing a newline', () => {
    const csv = buildCsv(['a'], [['line1\nline2']]);
    expect(csv).toContain('"line1\nline2"');
  });

  it('quotes a field containing a carriage return', () => {
    const csv = buildCsv(['a'], [['line1\rline2']]);
    expect(csv).toContain('"line1\rline2"');
  });

  it('converts null to an empty field', () => {
    const csv = buildCsv(['a', 'b'], [[null, 1]]);
    expect(csv.slice(1).split('\r\n')[1]).toBe(',1');
  });

  it('coerces numbers to plain unquoted strings', () => {
    const csv = buildCsv(['a', 'b'], [['x', 42]]);
    expect(csv).toContain('x,42');
    expect(csv).not.toContain('"42"');
  });

  it('quotes a field combining comma, quote, and newline', () => {
    const csv = buildCsv(['a'], [['x, "y"\nz']]);
    expect(csv).toContain('"x, ""y""\nz"');
  });

  it('leaves plain fields with no special characters unquoted', () => {
    const csv = buildCsv(['a'], [['Paracetamol']]);
    expect(csv).toContain('Paracetamol');
    expect(csv).not.toContain('"Paracetamol"');
  });
});
