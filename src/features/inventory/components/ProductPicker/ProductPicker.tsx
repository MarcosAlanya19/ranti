import { useQuery } from '@powersync/react';
import { useState } from 'react';
import { mapProductRow, searchProductsQuery } from '@/features/inventory/repository';
import type { Product } from '@/features/inventory/repository';
import { SearchField } from '@/shared/components/SearchField';
import { Button, Text } from '@/shared/components/ui';
import { useSearchParamState } from '@/shared/hooks';

interface ProductPickerProps {
  selectedProduct: Product | null;
  onSelect: (product: Product) => void;
  onClear: () => void;
}

// Shows either the search or the chosen product, never both: a name typed in the search
// looked like a choice. "Cambiar" clears the choice in the parent, so a form can never
// be submitted for a product that is no longer on screen.
export function ProductPicker({ selectedProduct, onSelect, onClear }: ProductPickerProps) {
  const [searchTerm, setSearchTerm] = useSearchParamState('q');
  // The focused control disappears on each swap; focus follows only after a user action,
  // so a product restored from the URL does not steal it.
  const [hasInteracted, setHasInteracted] = useState(false);
  const { sql, parameters } = searchProductsQuery(searchTerm);
  const { data, isLoading } = useQuery(sql, parameters);
  const products = data.map(mapProductRow);
  const isSearching = searchTerm.trim().length > 0;

  function handleSelect(product: Product) {
    setHasInteracted(true);
    onSelect(product);
    setSearchTerm('');
  }

  function handleClear() {
    setHasInteracted(true);
    onClear();
  }

  if (selectedProduct) {
    return (
      <div className="flex flex-col gap-2">
        <Text as="p" variant="label">
          Producto
        </Text>
        <div className="flex items-center justify-between gap-2 rounded-md border border-primary bg-primary-tint px-3 py-2">
          <div className="min-w-0">
            <Text as="p" variant="body" className="font-medium text-text">
              {selectedProduct.name}
            </Text>
            <Text as="p" variant="label" className="font-normal">
              {selectedProduct.code}
            </Text>
          </div>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={handleClear}
            autoFocus={hasInteracted}
            aria-label={`Cambiar producto: ${selectedProduct.name}`}
          >
            Cambiar
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <Text as="label" variant="label" htmlFor="product-picker-search">
        Producto
      </Text>
      <SearchField
        id="product-picker-search"
        value={searchTerm}
        onSearch={setSearchTerm}
        placeholder="Buscar por nombre o código"
        autoFocus={hasInteracted}
      />
      {isSearching && products.length > 0 && (
        <>
          <Text as="p" variant="label" role="status">
            Haz clic en el producto para elegirlo.
          </Text>
          <ul className="divide-y divide-border rounded-md border border-border-strong">
            {products.map((product) => (
              <li key={product.uuid}>
                <Button
                  type="button"
                  variant="ghost"
                  fullWidth
                  onClick={() => handleSelect(product)}
                  className="justify-start text-left"
                >
                  {product.name}
                </Button>
              </li>
            ))}
          </ul>
        </>
      )}
      {isSearching && !isLoading && products.length === 0 && (
        <Text as="p" variant="label" role="status">
          No hay productos con ese nombre o código.
        </Text>
      )}
    </div>
  );
}
