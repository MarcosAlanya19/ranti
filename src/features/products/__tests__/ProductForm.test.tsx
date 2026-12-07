// @vitest-environment jsdom
import { zodResolver } from '@hookform/resolvers/zod';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import type { DefaultValues } from 'react-hook-form';
import { useForm } from 'react-hook-form';
import { describe, expect, it, vi } from 'vitest';
import { ProductForm } from '@/features/products/components/ProductForm';
import { PRODUCT_STATUS, productSchema } from '@/features/products/domain';
import type { PackagingDraftRow, ProductFormValues } from '@/features/products/domain';
import { PRODUCT_TYPES } from '@/shared/constants';
import { BASE_UNITS } from '@/shared/units';

function existingRow(overrides: Partial<PackagingDraftRow> = {}): PackagingDraftRow {
  return {
    id: crypto.randomUUID(),
    isNew: false,
    removed: false,
    packagingType: 'caja',
    factorInput: 100,
    composedFrom: 'direct',
    forPurchase: true,
    forSale: true,
    unitPrice: null,
    label: '',
    ...overrides,
  };
}

// ProductForm renders its own Drawer + <form> (it takes a react-hook-form
// `form` instance as a prop, unlike testUtils.renderWithForm's wrapping
// components), so the harness here just supplies that instance instead of
// double-wrapping. The submit/cancel buttons live in the Drawer's footer,
// OUTSIDE the <form> element the body renders — see ProductForm.tsx's own
// comment on why that's an onClick, not a "submit" DOM event.
function renderProductForm(
  overrides: Partial<ComponentProps<typeof ProductForm>> = {},
  defaultValues?: DefaultValues<ProductFormValues>,
) {
  function Harness() {
    const form = useForm<ProductFormValues>({
      resolver: zodResolver(productSchema),
      mode: 'onTouched',
      defaultValues: defaultValues ?? {
        code: 'C1',
        name: 'Paracetamol',
        description: '',
        unitPrice: 10,
        categoryUuid: '',
        status: PRODUCT_STATUS.Active,
        baseUnit: BASE_UNITS.Unidad,
        productType: PRODUCT_TYPES.Good,
        saleAdvisory: '',
        brandUuid: '',
        minStock: '',
      },
    });
    return (
      <ProductForm
        open
        onClose={vi.fn()}
        title="Editar producto"
        isEditing
        form={form}
        categoryOptions={[]}
        packagingTypeOptions={[]}
        saleAdvisoryOptions={[]}
        brandOptions={[]}
        initialPackagingRows={[]}
        onSubmit={vi.fn()}
        isLoading={false}
        {...overrides}
      />
    );
  }
  return render(<Harness />);
}

async function submit(user: ReturnType<typeof userEvent.setup>, label: string) {
  await user.click(screen.getByRole('button', { name: label }));
}

describe('ProductForm', () => {
  it('renders inside a dialog whose accessible name is the given title', () => {
    renderProductForm({ title: 'Nuevo producto', isEditing: false });
    expect(screen.getByRole('dialog', { name: 'Nuevo producto' })).toBeInTheDocument();
  });

  it('calls onClose when Cancelar is clicked (footer, outside the <form>)', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    renderProductForm({ onClose });

    await submit(user, 'Cancelar');

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('shows the "how do you count this" question when the product has no draft presentations', () => {
    renderProductForm({ initialPackagingRows: [] });
    expect(screen.getByText('¿Cómo cuentas este producto?')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Por unidad/ })).toBeChecked();
  });

  it('shows the ¿Bien o servicio? select when the product has no draft presentations', () => {
    renderProductForm({ initialPackagingRows: [] });
    expect(screen.getByLabelText('¿Bien o servicio?')).toBeInTheDocument();
  });

  describe('presentations freeze both the unit and productType, in both modes', () => {
    it('freezes unit + productType (edit) when seeded with an existing presentation', () => {
      renderProductForm({ isEditing: true, initialPackagingRows: [existingRow()] });

      expect(screen.queryByText('¿Cómo cuentas este producto?')).not.toBeInTheDocument();
      expect(
        screen.getByText('Cómo cuentas este producto: Por unidad · Se fija al agregar la primera presentación'),
      ).toBeInTheDocument();

      expect(screen.queryByLabelText('¿Bien o servicio?')).not.toBeInTheDocument();
      expect(
        screen.getByText('Bien o servicio: Bien · Se fija al agregar la primera presentación'),
      ).toBeInTheDocument();
    });

    it('freezes unit + productType the moment a draft row is added while creating, and unfreezes when it is removed', async () => {
      const user = userEvent.setup();
      renderProductForm({
        isEditing: false,
        initialPackagingRows: [],
        packagingTypeOptions: [{ code: 'caja', label: 'Caja' }],
      });

      expect(screen.getByText('¿Cómo cuentas este producto?')).toBeInTheDocument();
      expect(screen.getByLabelText('¿Bien o servicio?')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Agregar presentación' }));

      expect(screen.queryByText('¿Cómo cuentas este producto?')).not.toBeInTheDocument();
      expect(screen.queryByLabelText('¿Bien o servicio?')).not.toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Quitar presentación' }));

      expect(screen.getByText('¿Cómo cuentas este producto?')).toBeInTheDocument();
      expect(screen.getByLabelText('¿Bien o servicio?')).toBeInTheDocument();
    });

    it('unfreezes both once the last EXISTING presentation is removed (edit mode)', async () => {
      const user = userEvent.setup();
      renderProductForm({ isEditing: true, initialPackagingRows: [existingRow()] });

      expect(screen.queryByText('¿Cómo cuentas este producto?')).not.toBeInTheDocument();
      expect(screen.queryByLabelText('¿Bien o servicio?')).not.toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Quitar presentación' }));

      expect(screen.getByText('¿Cómo cuentas este producto?')).toBeInTheDocument();
      expect(screen.getByLabelText('¿Bien o servicio?')).toBeInTheDocument();
    });
  });

  describe('services get no presentations section', () => {
    it('offers no presentations for a service, whose base units are not a stock it owns', () => {
      renderProductForm(
        { isEditing: false },
        {
          code: 'S1',
          name: 'Aplicación de inyectable',
          description: '',
          unitPrice: 5,
          categoryUuid: '',
          status: PRODUCT_STATUS.Active,
          baseUnit: BASE_UNITS.Unidad,
          productType: PRODUCT_TYPES.Service,
          saleAdvisory: '',
          brandUuid: '',
          minStock: '',
        },
      );

      expect(screen.queryByText('Presentaciones (opcional)')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Agregar presentación' })).not.toBeInTheDocument();
      // A service still shows ¿Bien o servicio? as an editable select — nothing to freeze.
      expect(screen.getByLabelText('¿Bien o servicio?')).toBeInTheDocument();
    });

    // Reproduces the exact bug the WHY section describes: a product that is
    // ALREADY a service but still carries a leftover packaging row (e.g. one
    // that existed from before this fix, back when productType could still be
    // switched away with presentations in place). The freeze (below) makes
    // reaching this state through today's UI impossible going forward — but a
    // row like this can already be sitting in the database, so the
    // stale-draft guard must still hold for whatever usePackagingDraftEditor
    // was seeded with, regardless of how it got there.
    it('neither blocks submit nor submits a stale packaging row on a product that is already a service', async () => {
      const onSubmit = vi.fn();
      const user = userEvent.setup();
      renderProductForm(
        {
          isEditing: true,
          onSubmit,
          initialPackagingRows: [existingRow()],
        },
        {
          code: 'S1',
          name: 'Aplicación de inyectable',
          description: '',
          unitPrice: 5,
          categoryUuid: '',
          status: PRODUCT_STATUS.Active,
          baseUnit: BASE_UNITS.Unidad,
          productType: PRODUCT_TYPES.Service,
          saleAdvisory: '',
          brandUuid: '',
          minStock: '',
        },
      );

      expect(screen.queryByText('Presentaciones (opcional)')).not.toBeInTheDocument();
      // ¿Bien o servicio? stays a normal, editable select — a service is
      // never frozen by its own (hidden) leftover rows.
      expect(screen.getByLabelText('¿Bien o servicio?')).toBeInTheDocument();

      await submit(user, 'Guardar cambios');

      expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ name: 'Aplicación de inyectable' }), [], []);
    });
  });

  describe('duplicate draft rows block submit, in both create and edit mode', () => {
    it('disables submit while two NEW draft rows share the same packaging type and factor (create)', async () => {
      const user = userEvent.setup();
      renderProductForm({
        isEditing: false,
        packagingTypeOptions: [{ code: 'caja', label: 'Caja' }],
      });

      await user.click(screen.getByRole('button', { name: 'Agregar presentación' }));
      await user.click(screen.getByRole('button', { name: 'Agregar presentación' }));

      const typeSelects = screen.getAllByLabelText('Presentación');
      await user.selectOptions(typeSelects[0], 'caja');
      await user.selectOptions(typeSelects[1], 'caja');

      expect(
        screen.getAllByText('Ya existe una presentación con el mismo tipo y ese factor.'),
      ).toHaveLength(2);
      expect(screen.getByRole('button', { name: 'Crear producto' })).toBeDisabled();
    });

    it('disables submit when a newly-added draft row duplicates an EXISTING seeded row (edit)', async () => {
      const user = userEvent.setup();
      renderProductForm({
        isEditing: true,
        initialPackagingRows: [existingRow({ id: 'existing-1', packagingType: 'caja', factorInput: 100 })],
        packagingTypeOptions: [{ code: 'caja', label: 'Caja' }],
      });

      await user.click(screen.getByRole('button', { name: 'Agregar presentación' }));
      const typeSelects = screen.getAllByLabelText('Presentación');
      // typeSelects[0] is the seeded existing row, already 'caja' @ 100 — match
      // both the type AND the factor on the new row to actually collide.
      await user.selectOptions(typeSelects[1], 'caja');
      const factorInputs = screen.getAllByLabelText('Cantidad');
      await user.clear(factorInputs[1]);
      await user.type(factorInputs[1], '100');

      expect(
        screen.getAllByText('Ya existe una presentación con el mismo tipo y ese factor.'),
      ).toHaveLength(2);
      expect(screen.getByRole('button', { name: 'Guardar cambios' })).toBeDisabled();
    });

    // The invariant this proves: forPurchase/forSale, own price and the
    // custom name now live behind "más opciones" — but a duplicate depends
    // only on packaging type + resolved factor, both ALWAYS visible, so its
    // error must never be hidden by a collapsed row (the exact dead end —
    // submit blocked over a message nobody can see — that already happened
    // once on this screen).
    it("keeps a duplicate row's blocking error visible even though neither row was ever expanded", async () => {
      const user = userEvent.setup();
      renderProductForm({
        isEditing: false,
        packagingTypeOptions: [{ code: 'caja', label: 'Caja' }],
      });

      await user.click(screen.getByRole('button', { name: 'Agregar presentación' }));
      await user.click(screen.getByRole('button', { name: 'Agregar presentación' }));
      const typeSelects = screen.getAllByLabelText('Presentación');
      await user.selectOptions(typeSelects[0], 'caja');
      await user.selectOptions(typeSelects[1], 'caja');

      // Proof neither row was ever expanded: the "más opciones" fields
      // (which the duplicate does NOT depend on) are still absent.
      expect(screen.queryAllByLabelText('Nombre de la presentación')).toHaveLength(0);
      expect(screen.queryAllByLabelText('Precio propio')).toHaveLength(0);
      expect(screen.getAllByRole('button', { name: 'Más opciones' })).toHaveLength(2);

      // ...yet the error is on screen anyway, and submit stays blocked.
      expect(
        screen.getAllByText('Ya existe una presentación con el mismo tipo y ese factor.'),
      ).toHaveLength(2);
      expect(screen.getByRole('button', { name: 'Crear producto' })).toBeDisabled();
    });
  });

  describe('submit resolves the draft into packagings + removedIds', () => {
    it('submits empty arrays when nothing changed (create, unchanged flow)', async () => {
      const onSubmit = vi.fn();
      const user = userEvent.setup();
      renderProductForm({ isEditing: false, onSubmit });

      await submit(user, 'Crear producto');

      expect(onSubmit).toHaveBeenCalledTimes(1);
      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({ code: 'C1', name: 'Paracetamol' }),
        [],
        [],
      );
    });

    it('resolves a new direct draft row into the packagings array on submit (create)', async () => {
      const onSubmit = vi.fn();
      const user = userEvent.setup();
      renderProductForm({
        isEditing: false,
        onSubmit,
        packagingTypeOptions: [{ code: 'caja', label: 'Caja' }],
      });

      await user.click(screen.getByRole('button', { name: 'Agregar presentación' }));
      await user.selectOptions(screen.getByLabelText('Presentación'), 'caja');
      await submit(user, 'Crear producto');

      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({ code: 'C1' }),
        [
          expect.objectContaining({
            packagingType: 'caja',
            conversionFactor: 1,
            forPurchase: true,
            forSale: true,
            sortOrder: 0,
          }),
        ],
        [],
      );
    });

    it('resolves an edit that adds one, edits another and removes a third into packagings + removedIds', async () => {
      const onSubmit = vi.fn();
      const user = userEvent.setup();
      const keep = existingRow({ id: 'keep-1', packagingType: 'caja', factorInput: 100 });
      const edit = existingRow({ id: 'edit-1', packagingType: 'blister', factorInput: 10 });
      const remove = existingRow({ id: 'remove-1', packagingType: 'saquito', factorInput: 5 });
      renderProductForm({
        isEditing: true,
        onSubmit,
        initialPackagingRows: [keep, edit, remove],
        packagingTypeOptions: [
          { code: 'caja', label: 'Caja' },
          { code: 'blister', label: 'Blíster' },
          { code: 'saquito', label: 'Saquito' },
          { code: 'display', label: 'Display' },
        ],
      });

      // Add a new row.
      await user.click(screen.getByRole('button', { name: 'Agregar presentación' }));
      const typeSelects = screen.getAllByLabelText('Presentación');
      await user.selectOptions(typeSelects[3], 'display');

      // Edit the second existing row's factor.
      const factorInputs = screen.getAllByLabelText('Cantidad');
      await user.clear(factorInputs[1]);
      await user.type(factorInputs[1], '20');

      // Remove the third existing row.
      const removeButtons = screen.getAllByRole('button', { name: 'Quitar presentación' });
      await user.click(removeButtons[2]);

      await submit(user, 'Guardar cambios');

      expect(onSubmit).toHaveBeenCalledTimes(1);
      const [, packagings, removedIds] = onSubmit.mock.calls[0];
      expect(removedIds).toEqual(['remove-1']);
      expect(packagings).toEqual([
        expect.objectContaining({ id: 'keep-1', isNew: false, packagingType: 'caja', conversionFactor: 100 }),
        expect.objectContaining({ id: 'edit-1', isNew: false, packagingType: 'blister', conversionFactor: 20 }),
        expect.objectContaining({ isNew: true, packagingType: 'display' }),
      ]);
    });
  });

  describe('inline editor seeded from existing packagings (edit mode)', () => {
    it('renders one editable row per seeded presentation instead of a read-only summary', () => {
      renderProductForm({
        isEditing: true,
        packagingTypeOptions: [{ code: 'caja', label: 'Caja' }],
        initialPackagingRows: [existingRow({ id: 'pp1' })],
      });

      expect(screen.getAllByLabelText('Presentación')).toHaveLength(1);
      expect(screen.queryByRole('button', { name: 'Ver presentaciones' })).not.toBeInTheDocument();
    });

    it('shows the optional-empty message when there are no seeded presentations', () => {
      renderProductForm({ isEditing: true, initialPackagingRows: [] });
      expect(screen.getByText('Presentaciones (opcional)')).toBeInTheDocument();
      expect(screen.queryByLabelText('Presentación')).not.toBeInTheDocument();
    });
  });

  describe('packaging label (product_packagings.label)', () => {
    it('round-trips a typed label into the submitted packagings array (create)', async () => {
      const onSubmit = vi.fn();
      const user = userEvent.setup();
      renderProductForm({
        isEditing: false,
        onSubmit,
        packagingTypeOptions: [{ code: 'caja', label: 'Caja' }],
      });

      await user.click(screen.getByRole('button', { name: 'Agregar presentación' }));
      await user.selectOptions(screen.getByLabelText('Presentación'), 'caja');
      // The name lives behind "más opciones" — collapsed by default on a
      // freshly-added row.
      await user.click(screen.getByRole('button', { name: 'Más opciones' }));
      await user.type(screen.getByLabelText('Nombre de la presentación'), 'Sixpack');
      await submit(user, 'Crear producto');

      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({ code: 'C1' }),
        [expect.objectContaining({ packagingType: 'caja', label: 'Sixpack' })],
        [],
      );
    });

    it('resolves a blank label to null on submit, not an empty string', async () => {
      const onSubmit = vi.fn();
      const user = userEvent.setup();
      renderProductForm({
        isEditing: false,
        onSubmit,
        packagingTypeOptions: [{ code: 'caja', label: 'Caja' }],
      });

      await user.click(screen.getByRole('button', { name: 'Agregar presentación' }));
      await user.selectOptions(screen.getByLabelText('Presentación'), 'caja');
      await submit(user, 'Crear producto');

      expect(onSubmit).toHaveBeenCalledWith(
        expect.anything(),
        [expect.objectContaining({ label: null })],
        [],
      );
    });

    it('seeds the label input from an existing row and round-trips an edit to it (edit mode)', async () => {
      const onSubmit = vi.fn();
      const user = userEvent.setup();
      renderProductForm({
        isEditing: true,
        onSubmit,
        initialPackagingRows: [
          existingRow({ id: 'pp1', packagingType: 'caja', factorInput: 100, label: 'Sixpack' }),
        ],
        packagingTypeOptions: [{ code: 'caja', label: 'Caja' }],
      });

      // A seeded row that already carries a custom name starts expanded —
      // nothing the owner set is hidden behind the toggle.
      const labelInput = screen.getByLabelText('Nombre de la presentación');
      expect(labelInput).toHaveValue('Sixpack');

      await user.clear(labelInput);
      await user.type(labelInput, 'Caja chica');
      await submit(user, 'Guardar cambios');

      expect(onSubmit).toHaveBeenCalledWith(
        expect.anything(),
        [expect.objectContaining({ id: 'pp1', isNew: false, label: 'Caja chica' })],
        [],
      );
    });

    it('shows a label derived from the type and the resolved factor when no human label is set', async () => {
      const user = userEvent.setup();
      renderProductForm({
        isEditing: true,
        initialPackagingRows: [
          existingRow({ id: 'pp1', packagingType: 'caja', factorInput: 100, label: '' }),
        ],
        packagingTypeOptions: [{ code: 'caja', label: 'Caja' }],
      });

      // No advanced option is set, so this row starts collapsed.
      await user.click(screen.getByRole('button', { name: 'Más opciones' }));

      expect(screen.getByLabelText('Nombre de la presentación')).toHaveAttribute(
        'placeholder',
        'Caja × 100 unidades',
      );
      // Derived-only: no redundant secondary line when there's no human label.
      expect(screen.queryByText('Caja × 100 unidades')).not.toBeInTheDocument();
    });

    it('keeps the derived form visible as secondary context once a human label is set', () => {
      renderProductForm({
        isEditing: true,
        initialPackagingRows: [
          existingRow({ id: 'pp1', packagingType: 'caja', factorInput: 100, label: 'Sixpack' }),
        ],
        packagingTypeOptions: [{ code: 'caja', label: 'Caja' }],
      });

      expect(screen.getByLabelText('Nombre de la presentación')).toHaveValue('Sixpack');
      expect(screen.getByText('Caja × 100 unidades')).toBeInTheDocument();
    });
  });

  describe('the packaging row reads as a sentence', () => {
    it('ends in the pluralized base-unit noun for a direct row, agreeing with the typed quantity', async () => {
      const user = userEvent.setup();
      renderProductForm({
        isEditing: false,
        packagingTypeOptions: [{ code: 'blister', label: 'Blíster' }],
      });

      await user.click(screen.getByRole('button', { name: 'Agregar presentación' }));
      await user.selectOptions(screen.getByLabelText('Presentación'), 'blister');

      expect(screen.getByText('trae')).toBeInTheDocument();
      // Default quantity is 1 — singular.
      expect(screen.getByText('unidad')).toBeInTheDocument();

      const cantidad = screen.getByLabelText('Cantidad');
      await user.clear(cantidad);
      await user.type(cantidad, '10');

      expect(screen.getByText('unidades')).toBeInTheDocument();
    });

    it('shows the derived absolute as quiet secondary text once a row is composed from another direct row', async () => {
      const user = userEvent.setup();
      renderProductForm({
        isEditing: true,
        initialPackagingRows: [existingRow({ id: 'blister-1', packagingType: 'blister', factorInput: 10 })],
        packagingTypeOptions: [
          { code: 'blister', label: 'Blíster' },
          { code: 'caja', label: 'Caja' },
        ],
      });

      await user.click(screen.getByRole('button', { name: 'Agregar presentación' }));
      const typeSelects = screen.getAllByLabelText('Presentación');
      await user.selectOptions(typeSelects[1], 'caja');

      // Only reachable once another direct row exists to compose from — both
      // rows qualify as each other's source, so the caja row (added second)
      // is the second match.
      const composedFromSelect = screen.getAllByLabelText('Se cuenta en')[1];
      await user.selectOptions(composedFromSelect, 'blister-1');

      const cantidad = screen.getAllByLabelText('Cantidad')[1];
      await user.clear(cantidad);
      await user.type(cantidad, '10');

      // 10 cajas x 10 unidades/blíster = 100 unidades, absolute.
      expect(screen.getByText('= 100 unidades')).toBeInTheDocument();
    });

    it('reads the base unit as plain text (no dropdown) when there is no other row to compose from', () => {
      renderProductForm({
        isEditing: true,
        initialPackagingRows: [existingRow({ id: 'pp1', packagingType: 'caja', factorInput: 5 })],
        packagingTypeOptions: [{ code: 'caja', label: 'Caja' }],
      });

      expect(screen.queryByLabelText('Se cuenta en')).not.toBeInTheDocument();
      expect(screen.getByText('unidades')).toBeInTheDocument();
    });
  });

  describe('the packaging row hides rarely-used fields behind "más opciones"', () => {
    it('hides price, the usability flags and the name by default on a freshly-added row', async () => {
      const user = userEvent.setup();
      renderProductForm({
        isEditing: false,
        packagingTypeOptions: [{ code: 'caja', label: 'Caja' }],
      });

      await user.click(screen.getByRole('button', { name: 'Agregar presentación' }));

      expect(screen.queryByLabelText('Nombre de la presentación')).not.toBeInTheDocument();
      expect(screen.queryByLabelText('Precio propio')).not.toBeInTheDocument();
      expect(screen.queryByText('Para compra')).not.toBeInTheDocument();
      expect(screen.queryByText('Para venta')).not.toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Más opciones' }));

      expect(screen.getByLabelText('Nombre de la presentación')).toBeInTheDocument();
      expect(screen.getByLabelText('Precio propio')).toBeInTheDocument();
      expect(screen.getByText('Para compra')).toBeInTheDocument();
      expect(screen.getByText('Para venta')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Menos opciones' })).toBeInTheDocument();
    });

    it('starts expanded when the seeded row already carries its own price', () => {
      renderProductForm({
        isEditing: true,
        initialPackagingRows: [
          existingRow({ id: 'priced', packagingType: 'caja', factorInput: 100, unitPrice: 25 }),
        ],
        packagingTypeOptions: [{ code: 'caja', label: 'Caja' }],
      });

      expect(screen.getByLabelText('Precio propio')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Menos opciones' })).toBeInTheDocument();
    });

    it('starts expanded when the seeded row already carries a custom name', () => {
      renderProductForm({
        isEditing: true,
        initialPackagingRows: [
          existingRow({ id: 'named', packagingType: 'caja', factorInput: 100, label: 'Sixpack' }),
        ],
        packagingTypeOptions: [{ code: 'caja', label: 'Caja' }],
      });

      expect(screen.getByRole('button', { name: 'Menos opciones' })).toBeInTheDocument();
    });

    it('starts expanded when the seeded row is not usable for both purchase and sale', () => {
      renderProductForm({
        isEditing: true,
        initialPackagingRows: [
          existingRow({ id: 'sale-only', packagingType: 'caja', factorInput: 100, forPurchase: false }),
        ],
        packagingTypeOptions: [{ code: 'caja', label: 'Caja' }],
      });

      expect(screen.getByRole('button', { name: 'Menos opciones' })).toBeInTheDocument();
    });
  });

  describe('¿Cómo cuentas este producto? — the base unit question', () => {
    it('defaults to "Por unidad" and keeps the fractional select hidden', () => {
      renderProductForm({ initialPackagingRows: [] });

      expect(screen.getByRole('radio', { name: /Por unidad/ })).toBeChecked();
      expect(screen.queryByLabelText('Unidad')).not.toBeInTheDocument();
    });

    it('reveals the fractional unit select only after choosing "Por peso o volumen"', async () => {
      const onSubmit = vi.fn();
      const user = userEvent.setup();
      renderProductForm({ isEditing: false, onSubmit });

      await user.click(screen.getByRole('radio', { name: /Por peso o volumen/ }));

      expect(screen.getByLabelText('Unidad')).toBeInTheDocument();

      await submit(user, 'Crear producto');
      expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ baseUnit: BASE_UNITS.Gram }), [], []);
    });

    it('hides the fractional select and resets to "unidad" when "Por unidad" is chosen again', async () => {
      const onSubmit = vi.fn();
      const user = userEvent.setup();
      renderProductForm({ isEditing: false, onSubmit });

      await user.click(screen.getByRole('radio', { name: /Por peso o volumen/ }));
      expect(screen.getByLabelText('Unidad')).toBeInTheDocument();

      await user.click(screen.getByRole('radio', { name: /Por unidad/ }));
      expect(screen.queryByLabelText('Unidad')).not.toBeInTheDocument();

      await submit(user, 'Crear producto');
      expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ baseUnit: BASE_UNITS.Unidad }), [], []);
    });
  });

  describe('every inline sentence control is reachable by role and accessible name', () => {
    it('exposes the type, quantity, composition-source and remove controls without relying on visible prose', async () => {
      const user = userEvent.setup();
      renderProductForm({
        isEditing: false,
        packagingTypeOptions: [
          { code: 'blister', label: 'Blíster' },
          { code: 'caja', label: 'Caja' },
        ],
      });

      await user.click(screen.getByRole('button', { name: 'Agregar presentación' }));
      await user.selectOptions(screen.getByLabelText('Presentación'), 'blister');
      await user.click(screen.getByRole('button', { name: 'Agregar presentación' }));
      const typeSelects = screen.getAllByLabelText('Presentación');
      await user.selectOptions(typeSelects[1], 'caja');

      expect(screen.getAllByRole('combobox', { name: 'Presentación' })).toHaveLength(2);
      expect(screen.getAllByRole('spinbutton', { name: 'Cantidad' })).toHaveLength(2);
      // Both rows are, by default, direct — each qualifies as a composition
      // source for the other, so each gets its own "Se cuenta en" control.
      expect(screen.getAllByRole('combobox', { name: 'Se cuenta en' })).toHaveLength(2);
      expect(screen.getAllByRole('button', { name: 'Quitar presentación' })).toHaveLength(2);
    });
  });

  describe('sale advisory', () => {
    const ADVISORIES = [{ code: 'receta_medica', label: 'Requiere receta médica' }];

    it('offers the catalog as a closed list and submits the chosen code', async () => {
      const onSubmit = vi.fn();
      const user = userEvent.setup();
      renderProductForm({ onSubmit, saleAdvisoryOptions: ADVISORIES });

      await user.selectOptions(screen.getByLabelText('Advertencia al vender'), 'receta_medica');
      await submit(user, 'Guardar cambios');

      expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ saleAdvisory: 'receta_medica' }), [], []);
    });

    it('does not ask when the catalog has no advisories', () => {
      renderProductForm({ saleAdvisoryOptions: [] });

      expect(screen.queryByLabelText('Advertencia al vender')).not.toBeInTheDocument();
    });
  });
});
