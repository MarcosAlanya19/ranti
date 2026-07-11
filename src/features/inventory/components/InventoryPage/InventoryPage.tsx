import { INVENTORY_TAB } from '@/features/inventory/hooks';
import type { InventoryTab } from '@/features/inventory/hooks';
import { Button, Text } from '@/shared/components/ui';
import { useSearchParamState } from '@/shared/hooks';
import { AdjustmentForm } from '../AdjustmentForm';
import { KardexView } from '../KardexView';
import { PhysicalCountView } from '../PhysicalCountView';
import { PurchaseEntryForm } from '../PurchaseEntryForm';

const TAB_LABEL: Record<InventoryTab, string> = {
  [INVENTORY_TAB.PurchaseEntry]: 'Entradas',
  [INVENTORY_TAB.Adjustment]: 'Ajustes',
  [INVENTORY_TAB.Kardex]: 'Kardex',
  [INVENTORY_TAB.PhysicalCount]: 'Conteo físico',
};

const TAB_ORDER: InventoryTab[] = [
  INVENTORY_TAB.PurchaseEntry,
  INVENTORY_TAB.Adjustment,
  INVENTORY_TAB.Kardex,
  INVENTORY_TAB.PhysicalCount,
];

const DEFAULT_TAB: InventoryTab = INVENTORY_TAB.PurchaseEntry;
const VALID_TABS: string[] = Object.values(INVENTORY_TAB);

function isInventoryTab(value: string): value is InventoryTab {
  return VALID_TABS.includes(value);
}

export function InventoryPage() {
  const [tabParam, setTabParam] = useSearchParamState('tab', DEFAULT_TAB);
  const activeTab = isInventoryTab(tabParam) ? tabParam : DEFAULT_TAB;

  return (
    <div className="flex min-h-screen flex-col gap-6 bg-slate-50 p-6">
      <Text as="h1" variant="heading">
        Inventario
      </Text>

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        {TAB_ORDER.map((tab) => (
          <Button
            key={tab}
            size="sm"
            variant={activeTab === tab ? 'primary' : 'secondary'}
            onClick={() => setTabParam(tab)}
          >
            {TAB_LABEL[tab]}
          </Button>
        ))}
      </div>

      <div className="max-w-2xl">
        {activeTab === INVENTORY_TAB.PurchaseEntry && <PurchaseEntryForm />}
        {activeTab === INVENTORY_TAB.Adjustment && <AdjustmentForm />}
        {activeTab === INVENTORY_TAB.Kardex && <KardexView />}
        {activeTab === INVENTORY_TAB.PhysicalCount && <PhysicalCountView />}
      </div>
    </div>
  );
}
