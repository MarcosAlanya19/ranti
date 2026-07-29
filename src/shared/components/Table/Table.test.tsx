// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Table } from './Table';

interface Row {
  id: string;
  name: string;
  qty: number;
}

const ROWS: Row[] = [
  { id: '1', name: 'Paracetamol', qty: 10 },
  { id: '2', name: 'Ibuprofeno', qty: 5 },
];

describe('Table', () => {
  it('renders a column header per column', () => {
    render(
      <Table<Row>
        columns={[
          { key: 'name', header: 'Producto' },
          { key: 'qty', header: 'Cantidad', align: 'right' },
        ]}
        rows={ROWS}
        getRowKey={(row) => row.id}
        emptyMessage="Sin datos"
      />,
    );

    expect(screen.getByRole('columnheader', { name: 'Producto' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Cantidad' })).toBeInTheDocument();
  });

  it('renders each row, using a column render function when provided', () => {
    render(
      <Table<Row>
        columns={[
          { key: 'name', header: 'Producto' },
          { key: 'qty', header: 'Cantidad', render: (row) => `${row.qty} u.` },
        ]}
        rows={ROWS}
        getRowKey={(row) => row.id}
        emptyMessage="Sin datos"
      />,
    );

    expect(screen.getByText('Paracetamol')).toBeInTheDocument();
    expect(screen.getByText('Ibuprofeno')).toBeInTheDocument();
    expect(screen.getByText('10 u.')).toBeInTheDocument();
    expect(screen.getByText('5 u.')).toBeInTheDocument();
  });

  it('shows the consumer-supplied empty message instead of a table when there are no rows', () => {
    render(
      <Table<Row>
        columns={[{ key: 'name', header: 'Producto' }]}
        rows={[]}
        getRowKey={(row) => row.id}
        emptyMessage="Sin productos"
      />,
    );

    expect(screen.getByText('Sin productos')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('fires onRowClick with the row when a row is clicked', async () => {
    const user = userEvent.setup();
    const onRowClick = vi.fn();
    render(
      <Table<Row>
        columns={[{ key: 'name', header: 'Producto' }]}
        rows={ROWS}
        getRowKey={(row) => row.id}
        emptyMessage="Sin datos"
        onRowClick={onRowClick}
      />,
    );

    await user.click(screen.getByText('Paracetamol'));

    expect(onRowClick).toHaveBeenCalledExactlyOnceWith(ROWS[0]);
  });

  it('makes clickable rows keyboard-activatable (Enter triggers onRowClick)', async () => {
    const user = userEvent.setup();
    const onRowClick = vi.fn();
    render(
      <Table<Row>
        columns={[{ key: 'name', header: 'Producto' }]}
        rows={ROWS}
        getRowKey={(row) => row.id}
        emptyMessage="Sin datos"
        onRowClick={onRowClick}
      />,
    );

    const firstRow = screen.getAllByRole('button')[0];
    expect(firstRow).toHaveAttribute('tabIndex', '0');
    firstRow.focus();
    await user.keyboard('{Enter}');

    expect(onRowClick).toHaveBeenCalledExactlyOnceWith(ROWS[0]);
  });

  it('does not mark rows as buttons when onRowClick is not provided', () => {
    render(
      <Table<Row>
        columns={[{ key: 'name', header: 'Producto' }]}
        rows={ROWS}
        getRowKey={(row) => row.id}
        emptyMessage="Sin datos"
      />,
    );

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('applies a per-row class function alongside the base row styling', () => {
    render(
      <Table<Row>
        columns={[{ key: 'name', header: 'Producto' }]}
        rows={ROWS}
        getRowKey={(row) => row.id}
        emptyMessage="Sin datos"
        rowClassName={(row) => (row.qty > 5 ? 'bg-warning/10' : '')}
      />,
    );

    const [firstRow, secondRow] = screen.getAllByRole('row').slice(1);
    expect(firstRow).toHaveClass('bg-warning/10');
    expect(firstRow).toHaveClass('border-b'); // base styling still applied
    expect(secondRow).not.toHaveClass('bg-warning/10');
  });

  it('merges headClassName and per-column header/cell classes with the base styling', () => {
    render(
      <Table<Row>
        columns={[
          { key: 'name', header: 'Producto', headerClassName: 'uppercase', cellClassName: 'font-mono' },
        ]}
        rows={ROWS}
        getRowKey={(row) => row.id}
        emptyMessage="Sin datos"
        headClassName="custom-head-class"
      />,
    );

    expect(screen.getByRole('columnheader', { name: 'Producto' })).toHaveClass('uppercase', 'px-4');
    expect(screen.getByRole('columnheader', { name: 'Producto' }).closest('tr')).toHaveClass(
      'custom-head-class',
      'border-b',
    );
    expect(screen.getByText('Paracetamol').closest('td')).toHaveClass('font-mono', 'px-4');
  });

  it('wraps the table in a bordered panel and borders every row but the last', () => {
    render(
      <Table<Row>
        columns={[{ key: 'name', header: 'Producto' }]}
        rows={ROWS}
        getRowKey={(row) => row.id}
        emptyMessage="Sin datos"
      />,
    );

    expect(screen.getByRole('table').closest('div.overflow-x-auto')?.parentElement).toHaveClass(
      'rounded-xl',
      'border',
    );
    const [firstRow, lastRow] = screen.getAllByRole('row').slice(1);
    expect(firstRow).toHaveClass('border-b');
    expect(lastRow).not.toHaveClass('border-b');
  });

  it('marks right-aligned cells as tabular-nums so numbers line up', () => {
    render(
      <Table<Row>
        columns={[{ key: 'qty', header: 'Cantidad', align: 'right' }]}
        rows={ROWS}
        getRowKey={(row) => row.id}
        emptyMessage="Sin datos"
      />,
    );

    expect(screen.getByText('10').closest('td')).toHaveClass('tabular-nums');
  });
});
