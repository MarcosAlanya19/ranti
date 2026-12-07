import { roundMoney } from '@/shared/money';

// What one branch changes about a product. packagingUuid null is the base unit.
export interface BranchSetting {
  uuid: string;
  branchUuid: string;
  packagingUuid: string | null;
  unitPrice: number | null;
  minStock: number | null;
}

// The raw text of the inputs. Empty means "use the general value".
export interface BranchSettingDraft {
  branchUuid: string;
  packagingUuid: string | null;
  unitPrice: string;
  minStock: string;
}

export type BranchSettingDrafts = Record<string, BranchSettingDraft>;

export interface BranchSettingWrites {
  inserts: Omit<BranchSetting, 'uuid'>[];
  updates: BranchSetting[];
}

export function settingKey(branchUuid: string, packagingUuid: string | null): string {
  return `${branchUuid}:${packagingUuid ?? ''}`;
}

function toText(value: number | null): string {
  return value === null ? '' : String(value);
}

export function createBranchSettingDrafts(
  settings: BranchSetting[],
  branchUuids: string[],
  packagingUuids: string[],
): BranchSettingDrafts {
  const drafts: BranchSettingDrafts = {};
  for (const branchUuid of branchUuids) {
    for (const packagingUuid of [null, ...packagingUuids]) {
      const saved = settings.find((s) => s.branchUuid === branchUuid && s.packagingUuid === packagingUuid);
      drafts[settingKey(branchUuid, packagingUuid)] = {
        branchUuid,
        packagingUuid,
        unitPrice: toText(saved?.unitPrice ?? null),
        minStock: toText(saved?.minStock ?? null),
      };
    }
  }
  return drafts;
}

// Accepts the decimal comma: these are text inputs.
export function isValidPriceText(text: string): boolean {
  return /^(\d{1,7}([.,]\d{1,4})?)?$/.test(text.trim());
}

export function isValidMinStockText(text: string): boolean {
  return /^\d{0,6}$/.test(text.trim());
}

export function parsePriceText(text: string): number | null {
  const trimmed = text.trim();
  return trimmed === '' || !isValidPriceText(trimmed) ? null : Number(trimmed.replace(',', '.'));
}

export function hasInvalidDraft(drafts: BranchSettingDrafts): boolean {
  return Object.values(drafts).some(
    (draft) => !isValidPriceText(draft.unitPrice) || !isValidMinStockText(draft.minStock),
  );
}

// Only what changed. Clearing a field keeps the row with a NULL: rows are never deleted,
// so a device that was offline can still update the one it knows.
export function resolveBranchSettingWrites(
  settings: BranchSetting[],
  drafts: BranchSettingDrafts,
): BranchSettingWrites {
  const writes: BranchSettingWrites = { inserts: [], updates: [] };
  for (const draft of Object.values(drafts)) {
    const { branchUuid, packagingUuid } = draft;
    const next = {
      branchUuid,
      packagingUuid,
      unitPrice: parsePriceText(draft.unitPrice),
      minStock: draft.minStock.trim() === '' ? null : Number(draft.minStock),
    };
    const saved = settings.find((s) => s.branchUuid === branchUuid && s.packagingUuid === packagingUuid);
    if (!saved) {
      if (next.unitPrice !== null || next.minStock !== null) writes.inserts.push(next);
    } else if (saved.unitPrice !== next.unitPrice || saved.minStock !== next.minStock) {
      writes.updates.push({ uuid: saved.uuid, ...next });
    }
  }
  return writes;
}

// What a presentation costs in a branch that sets no price for it — the order the point
// of sale uses (features/sales/repository.ts).
export function fallbackPackagingPrice(
  packaging: { unitPrice: number | null; conversionFactor: number },
  branchUnitPrice: number | null,
  generalUnitPrice: number,
): number {
  return packaging.unitPrice ?? roundMoney((branchUnitPrice ?? generalUnitPrice) * packaging.conversionFactor);
}
