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
}

export function ProductPicker({ selectedProduct, onSelect }: ProductPickerProps) {
  const [searchTerm, setSearchTerm] = useSearchParamState('q');
  const [resetKey, setResetKey] = useState(0);
  const { sql, parameters } = searchProductsQuery(searchTerm);
  const { data } = useQuery(sql, parameters);
  const products = data.map(mapProductRow);

  function handleSelect(product: Product) {
    onSelect(product);
    setSearchTerm('');
    setResetKey((key) => key + 1);
  }

  return (
    <div className="flex flex-col gap-2">
      <Text as="label" variant="label" htmlFor="product-picker-search">
        Producto
      </Text>
      <SearchField
        key={resetKey}
        id="product-picker-search"
        value={searchTerm}
        onSearch={setSearchTerm}
        placeholder="Buscar por nombre o código"
      />
      {searchTerm.trim().length > 0 && (
        <ul className="divide-y divide-slate-100 rounded-md border border-slate-200">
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
      )}
      {selectedProduct && (
        <Text as="p" variant="body">
          Seleccionado: <span className="font-medium">{selectedProduct.name}</span>
        </Text>
      )}
    </div>
  );
}
