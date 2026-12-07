import { useQuery } from '@powersync/react';
import { useMemo } from 'react';
import { useAuth } from '@/features/auth/hooks';
import { todayIsoDate } from '@/shared/datetime';
import { useAsyncAction, useSearchParamState } from '@/shared/hooks';
import { notify } from '@/shared/services/toast';
import type { ProductFormValues, ProductStatus } from '../domain';
import {
  branchOverridesQuery,
  createProduct as createProductInRepository,
  mapBranchOverrideRow,
  mapProductRow,
  mapProductsCountRow,
  mapProductStockRow,
  productsCountQuery,
  productsPageQuery,
  productStockByBranchQuery,
  setProductStatus as setProductStatusInRepository,
  softDeleteProduct as softDeleteProductInRepository,
  updateProduct as updateProductInRepository,
} from '../repository';
import type { PackagingUpsertRow, Product } from '../repository';

// A catalog product as the current branch sees it. unitPrice and minStock stay the
// general values, which are what the product form edits.
export interface ProductWithStock extends Product {
  stock: number;
  expiredStock: number;
  // False until the branch buys it for the first time: it is in the catalog, not here.
  isHandled: boolean;
  branchUnitPrice: number | null;
  branchMinStock: number | null;
}

const PAGE_SIZE = 10;
const DEFAULT_PAGE = '1';
const STOCK_PARAM = 'stock';
const LOW_STOCK_PARAM = 'bajo';
// Opens Productos with the "Stock bajo" filter on.
export const LOW_STOCK_SEARCH = `?${STOCK_PARAM}=${LOW_STOCK_PARAM}`;

function parsePage(value: string): number {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
}

export function useProducts() {
  const { profile } = useAuth();
  const [search, setSearchParam] = useSearchParamState('q', '');
  const [categoryUuid, setCategoryParam] = useSearchParamState('cat', '');
  const [pageParam, setPageParam] = useSearchParamState('page', DEFAULT_PAGE);
  const [stockParam, setStockParam] = useSearchParamState(STOCK_PARAM, '');
  const page = parsePage(pageParam);
  const branchUuid = profile?.branchUuid ?? '';
  const lowStockOnly = stockParam === LOW_STOCK_PARAM;
  const stockScope = { branchUuid, today: todayIsoDate() };
  const filters = { search, categoryUuid, lowStock: lowStockOnly ? stockScope : undefined };

  function setSearch(term: string) {
    setSearchParam(term);
    setPageParam(DEFAULT_PAGE);
  }

  function setCategoryFilter(uuid: string) {
    setCategoryParam(uuid);
    setPageParam(DEFAULT_PAGE);
  }

  function setLowStockOnly(enabled: boolean) {
    setStockParam(enabled ? LOW_STOCK_PARAM : '');
    setPageParam(DEFAULT_PAGE);
  }

  function setPage(nextPage: number) {
    setPageParam(String(nextPage));
  }

  const { sql, parameters } = productsPageQuery({ ...filters, page, pageSize: PAGE_SIZE });
  const { sql: countSql, parameters: countParameters } = productsCountQuery(filters);
  const { data, isLoading } = useQuery(sql, parameters);
  const { data: countData } = useQuery(countSql, countParameters);

  const { sql: stockSql, parameters: stockParameters } = productStockByBranchQuery(stockScope);
  const { data: stockData } = useQuery(stockSql, stockParameters);
  const { sql: overridesSql, parameters: overridesParameters } = branchOverridesQuery(branchUuid);
  const { data: overridesData } = useQuery(overridesSql, overridesParameters);

  const products: ProductWithStock[] = useMemo(() => {
    const stockByProduct = new Map(
      stockData.map(mapProductStockRow).map((row) => [row.productUuid, row]),
    );
    const overrides = new Map(overridesData.map(mapBranchOverrideRow).map((row) => [row.productUuid, row]));
    return data.map(mapProductRow).map((product) => ({
      ...product,
      stock: stockByProduct.get(product.uuid)?.stock ?? 0,
      expiredStock: stockByProduct.get(product.uuid)?.expiredStock ?? 0,
      isHandled: stockByProduct.has(product.uuid),
      branchUnitPrice: overrides.get(product.uuid)?.unitPrice ?? null,
      branchMinStock: overrides.get(product.uuid)?.minStock ?? null,
    }));
  }, [data, overridesData, stockData]);
  const totalCount = countData[0] ? mapProductsCountRow(countData[0]) : 0;
  const pageCount = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  // packagings comes from ProductForm's own draft editor
  // (usePackagingDraftEditor) — empty for most products, which is why it
  // defaults to [] rather than being a required argument at every call site.
  async function create(values: ProductFormValues, packagings: PackagingUpsertRow[] = []) {
    await createProductInRepository(values, packagings);
    notify.success('Producto creado correctamente.');
  }

  // packagings/removedIds are the SAME draft editor's output, resolved for an
  // UPDATE instead of an INSERT-only product — updateProduct now folds both
  // into the ONE writeTransaction alongside the product row itself.
  async function update(
    uuid: string,
    values: ProductFormValues,
    packagings: PackagingUpsertRow[] = [],
    removedIds: string[] = [],
  ) {
    await updateProductInRepository(uuid, values, packagings, removedIds);
    notify.success('Producto actualizado correctamente.');
  }

  async function toggleStatus(uuid: string, status: ProductStatus) {
    await setProductStatusInRepository(uuid, status);
    notify.success('Estado del producto actualizado.');
  }

  async function remove(uuid: string) {
    await softDeleteProductInRepository(uuid);
    notify.success('Producto eliminado correctamente.');
  }

  const { execute: createProduct, isLoading: isCreating } = useAsyncAction(create);
  const { execute: updateProduct, isLoading: isUpdating } = useAsyncAction(update);
  const { execute: setProductStatus, isLoading: isTogglingStatus } = useAsyncAction(toggleStatus);
  const { execute: deleteProduct, isLoading: isDeleting } = useAsyncAction(remove);

  return {
    products,
    isLoading,
    search,
    setSearch,
    categoryUuid,
    setCategoryFilter,
    lowStockOnly,
    setLowStockOnly,
    page,
    setPage,
    pageCount,
    totalCount,
    createProduct,
    updateProduct,
    setProductStatus,
    deleteProduct,
    isCreating,
    isUpdating,
    isTogglingStatus,
    isDeleting,
  };
}
