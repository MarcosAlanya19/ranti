import type { UseFormReturn } from 'react-hook-form';
import type { PackagingDraftRow, ProductFormValues } from '@/features/products/domain';
import { usePackagingDraftEditor } from '@/features/products/hooks';
import type {
  BrandOption,
  CategoryOption,
  PackagingTypeOption,
  PackagingUpsertRow,
  SaleAdvisoryOption,
} from '@/features/products/repository';
import { Drawer } from '@/shared/components/Drawer';
import { Form, SelectField, TextField } from '@/shared/components/form';
import { Button, Text } from '@/shared/components/ui';
import { LOW_STOCK_THRESHOLD, PRODUCT_TYPE_LABELS, PRODUCT_TYPES } from '@/shared/constants';
import { BASE_UNIT_OPTIONS, BASE_UNITS, unitLabel } from '@/shared/units';
import { PackagingRow } from './PackagingRow';

const PRODUCT_TYPE_OPTIONS = Object.entries(PRODUCT_TYPE_LABELS).map(([value, label]) => ({
  value,
  label,
}));

// "Bien o servicio" (not "Tipo"): a bare "Tipo" reads as ambiguous on a screen
// that also has packaging TYPES — two different things both called "Tipo" is
// exactly the confusion this rename removes.
const PRODUCT_TYPE_FIELD_LABEL = '¿Bien o servicio?';

// The select this replaces asked "Unidad de medida" next to a product named
// "Jarabe X 150 ml" — which invites the intuitive but wrong answer (ml), and
// FREEZES the moment the first presentation exists, so that mistake becomes
// permanent. Asking "¿Cómo cuentas este producto?" instead asks what you count
// STOCK in (frascos, cajas, pastillas = Por unidad), never what the product
// measures. The two answers carry their own explanation, so there is no
// paragraph to write — a field that needs one is the field that's wrong.
const FRACTIONAL_BASE_UNIT_OPTIONS = BASE_UNIT_OPTIONS.filter(
  (option) => option.value !== BASE_UNITS.Unidad,
);

// Shared by both freezes below — same shortening, same reason: a product
// with live presentations can't silently change what a saved conversion
// factor is expressed in.
const FREEZE_NOTE = 'Se fija al agregar la primera presentación';

interface ProductFormProps {
  open: boolean;
  onClose: () => void;
  title: string;
  isEditing: boolean;
  form: UseFormReturn<ProductFormValues>;
  categoryOptions: CategoryOption[];
  packagingTypeOptions: PackagingTypeOption[];
  saleAdvisoryOptions: SaleAdvisoryOption[];
  brandOptions: BrandOption[];
  // Seeded ONCE by the caller (ProductPanel): [] when creating, the product's
  // existing rows (mapped through toDraftRow) when editing. This component is
  // remounted (via `key`) every time the panel targets a different product,
  // which is what makes "seeded once" true — see usePackagingDraftEditor.
  initialPackagingRows: PackagingDraftRow[];
  // packagings/removedIds are always [] together when the type doesn't accept
  // presentations (see acceptsPackagings below) — createProduct/updateProduct
  // each fold them into their own single writeTransaction (repository.ts).
  onSubmit: (
    values: ProductFormValues,
    packagings: PackagingUpsertRow[],
    removedIds: string[],
  ) => void;
  isLoading: boolean;
}

// One wide side sheet, one draft editor, one submit, for both create and
// edit. The action bar lives in the Drawer's `footer` slot so it stays
// pinned while the fields above scroll — the submit button sits OUTSIDE the
// <form> element the body renders, so it can't rely on a "submit" DOM event;
// it calls form.handleSubmit(...) imperatively instead, which runs the exact
// same validation/submit pipeline. Pressing Enter inside a field still works
// through the <form>'s own onSubmit, unaffected.
export function ProductForm({
  open,
  onClose,
  title,
  isEditing,
  form,
  categoryOptions,
  packagingTypeOptions,
  saleAdvisoryOptions,
  brandOptions,
  initialPackagingRows,
  onSubmit,
  isLoading,
}: ProductFormProps) {
  const { formState } = form;

  const categorySelectOptions = [
    { value: '', label: 'Sin categoría' },
    ...categoryOptions.map((category) => ({ value: category.uuid, label: category.name })),
  ];
  const brandSelectOptions = [
    { value: '', label: 'Sin marca' },
    ...brandOptions.map((brand) => ({ value: brand.uuid, label: brand.name })),
  ];
  const advisorySelectOptions = [
    { value: '', label: 'Sin advertencia' },
    ...saleAdvisoryOptions.map((advisory) => ({ value: advisory.code, label: advisory.label })),
  ];
  // The price is meaningless without its denominator: S/ 8.50 per unit and
  // per kg are different products. The label follows the selected unit.
  const baseUnit = form.watch('baseUnit');
  const productType = form.watch('productType');
  // A service has no stock, so its unit of measure — and its presentations —
  // are not a question worth asking (SUNAT declares services as ZZ regardless).
  const isService = productType === PRODUCT_TYPES.Service;

  // "¿Cómo cuentas este producto?" collapses to one of two answers; only the
  // second one needs a further choice (which fractional unit), asked by a
  // second, nested select that stays hidden until then.
  const isByUnit = baseUnit === BASE_UNITS.Unidad;

  function handleChooseByUnit() {
    form.setValue('baseUnit', BASE_UNITS.Unidad, {
      shouldValidate: true,
      shouldDirty: true,
      shouldTouch: true,
    });
  }

  function handleChooseByWeightOrVolume() {
    form.setValue('baseUnit', BASE_UNITS.Gram, {
      shouldValidate: true,
      shouldDirty: true,
      shouldTouch: true,
    });
  }

  const watchedUnitPrice = form.watch('unitPrice');
  const draftUnitPrice = Number.isFinite(watchedUnitPrice) ? watchedUnitPrice : 0;
  const packagingEditor = usePackagingDraftEditor(initialPackagingRows, draftUnitPrice);

  // Drafts are kept in state rather than cleared when switching to a service:
  // toggling productType back and forth must not silently lose input. Gated on
  // acceptsPackagings (not isEditing) — the same guard now protects BOTH the
  // section's visibility and the base_unit/productType freezes below.
  const acceptsPackagings = !isService;

  // Every conversion_factor is expressed in base_unit (014_catalog_cleanup.sql)
  // — switching the unit after entering "caja = 100" would silently redefine
  // that 100 with nothing on screen to say so. A product whose productType
  // flips from Bien to Servicio would likewise leave packagings no screen
  // shows but that still exist in the database (services own no stock for
  // them to group).
  // ONE condition now backs both freezes, in both create and edit: any
  // visible row in the SAME live draft this submit will send — saved,
  // freshly added, or edited — freezes; removing every row unfreezes.
  const hasPackagingsDraft = acceptsPackagings && packagingEditor.rows.length > 0;

  function handleFormSubmit(values: ProductFormValues) {
    onSubmit(
      values,
      acceptsPackagings ? packagingEditor.toUpsertRows() : [],
      acceptsPackagings ? packagingEditor.removedIds : [],
    );
  }

  // Gated on acceptsPackagings, not just !isService: a stale draft error left
  // behind by switching to a service would otherwise disable submit over a
  // message no longer on screen.
  const isSubmitDisabled =
    !formState.isValid || (acceptsPackagings && packagingEditor.hasBlockingErrors);

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={title}
      size="lg"
      footer={
        <div className="flex gap-2">
          <Button
            type="button"
            onClick={() => void form.handleSubmit(handleFormSubmit)()}
            disabled={isSubmitDisabled}
            isLoading={isLoading}
          >
            {isEditing ? 'Guardar cambios' : 'Crear producto'}
          </Button>
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
        </div>
      }
    >
      <Form form={form} onSubmit={handleFormSubmit} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <TextField name="name" label="Nombre" />
        <TextField name="code" label="Código" />
        <SelectField name="categoryUuid" label="Categoría" options={categorySelectOptions} />
        {hasPackagingsDraft ? (
          <Text as="p" variant="label" className="text-text-2">
            {`Bien o servicio: ${PRODUCT_TYPE_LABELS[productType]} · ${FREEZE_NOTE}`}
          </Text>
        ) : (
          <SelectField name="productType" label={PRODUCT_TYPE_FIELD_LABEL} options={PRODUCT_TYPE_OPTIONS} />
        )}
        {!isService &&
          (hasPackagingsDraft ? (
            <Text as="p" variant="label" className="text-text-2 sm:col-span-2">
              {`Cómo cuentas este producto: ${
                isByUnit ? 'Por unidad' : `Por peso o volumen (${unitLabel(baseUnit)})`
              } · ${FREEZE_NOTE}`}
            </Text>
          ) : (
            <fieldset className="flex flex-col gap-2 sm:col-span-2">
              <legend className="text-sm font-medium text-text-2">¿Cómo cuentas este producto?</legend>
              <label className="flex items-start gap-2">
                <input
                  type="radio"
                  name="baseUnitMode"
                  className="mt-1"
                  checked={isByUnit}
                  onChange={handleChooseByUnit}
                />
                <span>
                  <Text as="span" variant="body">
                    Por unidad
                  </Text>{' '}
                  <Text as="span" variant="label" className="text-text-3">
                    Frascos, cajas, pastillas. Cuentas cosas enteras.
                  </Text>
                </span>
              </label>
              <label className="flex items-start gap-2">
                <input
                  type="radio"
                  name="baseUnitMode"
                  className="mt-1"
                  checked={!isByUnit}
                  onChange={handleChooseByWeightOrVolume}
                />
                <span>
                  <Text as="span" variant="body">
                    Por peso o volumen
                  </Text>{' '}
                  <Text as="span" variant="label" className="text-text-3">
                    Lo fraccionas al vender: sale en gramos o mililitros.
                  </Text>
                </span>
              </label>
              {!isByUnit && (
                <SelectField name="baseUnit" label="Unidad" options={FRACTIONAL_BASE_UNIT_OPTIONS} />
              )}
            </fieldset>
          ))}
        <TextField
          name="unitPrice"
          label={isService ? 'Precio (S/)' : `Precio de venta (S/ por ${unitLabel(baseUnit)})`}
          type="number"
          rules={{ valueAsNumber: true }}
        />
        {!isService && (
          <TextField
            name="minStock"
            label="Stock mínimo (opcional)"
            helperText={`Avisa cuando quede esta cantidad o menos. Vacío: ${LOW_STOCK_THRESHOLD}.`}
          />
        )}
        {brandOptions.length > 0 && <SelectField name="brandUuid" label="Marca" options={brandSelectOptions} />}
        {/* A closed list, never free text. Absent when the catalog has no rows. */}
        {saleAdvisoryOptions.length > 0 && (
          <SelectField
            name="saleAdvisory"
            label="Advertencia al vender"
            options={advisorySelectOptions}
            helperText="Se muestra en el punto de venta. No impide vender."
          />
        )}
        <div className="sm:col-span-2">
          <TextField name="description" label="Descripción (opcional)" />
        </div>
        {!isEditing && (
          <Text as="p" variant="label" className="text-text-2 sm:col-span-2">
            Aquí solo se define el catálogo: el stock se registra después desde Entradas, por lote y
            con su costo.
          </Text>
        )}

        {acceptsPackagings && (
          <div className="flex flex-col gap-3 sm:col-span-2">
            <div className="flex items-center justify-between gap-3">
              <Text as="p" variant="label">
                Presentaciones (opcional)
              </Text>
              <Button type="button" variant="secondary" onClick={packagingEditor.addRow}>
                Agregar presentación
              </Button>
            </div>

            {packagingEditor.rows.length === 0 ? (
              <Text as="p" variant="label" className="text-text-3">
                La mayoría de los productos no necesita presentaciones adicionales. Agrega una solo
                si este producto también se vende o compra en cajas, blísteres u otras agrupaciones.
              </Text>
            ) : (
              <div className="flex flex-col gap-3">
                {packagingEditor.rows.map((row) => (
                  <PackagingRow
                    key={row.id}
                    row={row}
                    rows={packagingEditor.rows}
                    baseUnit={baseUnit}
                    packagingTypeOptions={packagingTypeOptions}
                    resolvedFactor={packagingEditor.resolvedFactor(row)}
                    displayPrice={packagingEditor.displayPrice(row)}
                    error={packagingEditor.errors[row.id]}
                    onChangePackagingType={(value) =>
                      packagingEditor.updateRow(row.id, { packagingType: value })
                    }
                    onChangeComposedFrom={(value) =>
                      packagingEditor.updateRow(row.id, { composedFrom: value })
                    }
                    onChangeFactor={(rawValue) =>
                      packagingEditor.handleFactorChange(row.id, rawValue)
                    }
                    onChangePrice={(rawValue) => packagingEditor.handlePriceChange(row.id, rawValue)}
                    onChangeLabel={(value) => packagingEditor.updateRow(row.id, { label: value })}
                    onChangeForPurchase={(value) =>
                      packagingEditor.updateRow(row.id, { forPurchase: value })
                    }
                    onChangeForSale={(value) => packagingEditor.updateRow(row.id, { forSale: value })}
                    onRemove={() => packagingEditor.removeRow(row.id)}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </Form>
    </Drawer>
  );
}
