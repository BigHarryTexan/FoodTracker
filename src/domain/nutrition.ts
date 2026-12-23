/* Nutritional Scaling, Snapshot Building & Reporting Aggregation (FR-008, FR-009, FR-011, FR-014, FR-015) */

import { enumerateDateKeys } from './dates';
import { NUTRIENT_MAP, PRIMARY_NUTRIENT_IDS } from './nutrients';
import type {
  DailyLogStatusRecord,
  DailyStatusValue,
  DailySummary,
  EntryCompleteness,
  EntryNutrientSnapshotRecord,
  EntrySource,
  EntryWithSnapshots,
  FoodLogEntryRecord,
  FoodRecord,
  MealCategory,
  NutrientAggregate,
  PeriodAverageNutrient,
  PeriodSummary,
  PortionRecord,
} from './types';
import { resolveServingScale } from './units';

export const UNUSUAL_SERVING_MULTIPLIER = 5;
export const UNUSUAL_CALORIE_THRESHOLD = 2000;

export function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  // Fallback RFC 4122-ish UUID for non-HTTPS test environments
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export interface BuildEntryInput {
  entryId?: string;
  transactionId: string;
  food: FoodRecord;
  foodNutrients: Record<string, number>;
  portions: PortionRecord[];
  quantity: number;
  unit: string;
  portionId?: string | null;
  mealCategory: MealCategory;
  consumedAt: string;
  dateKey: string;
  rawInputText: string | null;
  source?: EntrySource;
  isSample?: boolean;
  nutrientOverrides?: Record<string, number | null>;
}

export function buildFoodLogEntry(input: BuildEntryInput): {
  entry: FoodLogEntryRecord;
  snapshots: EntryNutrientSnapshotRecord[];
} {
  const entryId = input.entryId ?? makeId();
  const scale = resolveServingScale(
    input.food,
    input.quantity,
    input.unit,
    input.portions,
    input.portionId
  );
  const nowIso = new Date().toISOString();
  const snapshots: EntryNutrientSnapshotRecord[] = [];
  const missingPrimary: string[] = [];

  if (scale.scaleFactor !== null) {
    const nutrientIds = new Set([
      ...Object.keys(input.foodNutrients),
      ...Object.keys(input.nutrientOverrides ?? {}),
    ]);
    for (const nutrientId of nutrientIds) {
      let amount: number | null | undefined;
      if (input.nutrientOverrides && nutrientId in input.nutrientOverrides) {
        amount = input.nutrientOverrides[nutrientId];
      } else {
        const base = input.foodNutrients[nutrientId];
        amount = base !== undefined ? base * scale.scaleFactor : null;
      }
      if (amount === null || amount === undefined || !Number.isFinite(amount)) {
        continue;
      }
      const def = NUTRIENT_MAP.get(nutrientId);
      snapshots.push({
        entryId,
        nutrientId,
        amount,
        unit: def?.unit ?? 'g',
        isEstimated:
          input.food.verificationStatus !== 'verified' ||
          scale.isApproximate ||
          scale.conversionStatus === 'custom',
      });
    }
  }

  const capturedIds = new Set(snapshots.map((s) => s.nutrientId));
  for (const primaryId of PRIMARY_NUTRIENT_IDS) {
    if (!capturedIds.has(primaryId)) {
      missingPrimary.push(primaryId);
    }
  }

  let completenessStatus: EntryCompleteness;
  if (scale.conversionStatus === 'unconverted') {
    completenessStatus = 'unconverted';
  } else if (snapshots.length === 0) {
    completenessStatus = 'missing_nutrition';
  } else if (missingPrimary.length > 0) {
    completenessStatus = 'partial';
  } else {
    completenessStatus = 'complete';
  }

  const entry: FoodLogEntryRecord = {
    id: entryId,
    transactionId: input.transactionId,
    foodId: input.food.id,
    foodNameSnapshot: input.food.name,
    brandSnapshot: input.food.brand,
    rawInputText: input.rawInputText,
    consumedQuantity: input.quantity,
    consumedUnit: input.unit,
    isApproximate: scale.isApproximate,
    normalizedAmount: scale.normalizedAmount,
    normalizedUnit: scale.normalizedUnit,
    conversionStatus: scale.conversionStatus,
    scaleFactor: scale.scaleFactor,
    dataSourceSnapshot: input.food.dataSource,
    verificationStatusSnapshot: input.food.verificationStatus,
    completenessStatus,
    missingNutrientIds: missingPrimary,
    mealCategory: input.mealCategory,
    consumedAt: input.consumedAt,
    dateKey: input.dateKey,
    isArchived: false,
    isSample: input.isSample || input.food.isSample ? true : undefined,
    editedAt: null,
    createdAt: nowIso,
  };

  return { entry, snapshots };
}

export function buildUnknownFoodEntry(params: {
  transactionId: string;
  name: string;
  brand?: string;
  quantity: number;
  unit: string;
  mealCategory: MealCategory;
  consumedAt: string;
  dateKey: string;
  rawInputText: string | null;
  manualNutrients?: Record<string, number | null>;
}): { entry: FoodLogEntryRecord; snapshots: EntryNutrientSnapshotRecord[] } {
  const entryId = makeId();
  const nowIso = new Date().toISOString();
  const snapshots: EntryNutrientSnapshotRecord[] = [];
  if (params.manualNutrients) {
    for (const [nutrientId, amount] of Object.entries(params.manualNutrients)) {
      if (amount === null || amount === undefined || !Number.isFinite(amount)) continue;
      const def = NUTRIENT_MAP.get(nutrientId);
      snapshots.push({
        entryId,
        nutrientId,
        amount,
        unit: def?.unit ?? 'g',
        isEstimated: true,
      });
    }
  }
  const capturedIds = new Set(snapshots.map((s) => s.nutrientId));
  const missingPrimary = PRIMARY_NUTRIENT_IDS.filter((id) => !capturedIds.has(id));
  const completenessStatus: EntryCompleteness =
    snapshots.length === 0
      ? 'missing_nutrition'
      : missingPrimary.length > 0
        ? 'partial'
        : 'complete';

  return {
    entry: {
      id: entryId,
      transactionId: params.transactionId,
      foodId: null,
      foodNameSnapshot: params.name.trim(),
      brandSnapshot: (params.brand ?? '').trim(),
      rawInputText: params.rawInputText,
      consumedQuantity: params.quantity,
      consumedUnit: params.unit,
      isApproximate: false,
      normalizedAmount: null,
      normalizedUnit: null,
      conversionStatus: 'unconverted',
      scaleFactor: null,
      dataSourceSnapshot: 'manual',
      verificationStatusSnapshot: 'unverified',
      completenessStatus,
      missingNutrientIds: [...missingPrimary],
      mealCategory: params.mealCategory,
      consumedAt: params.consumedAt,
      dateKey: params.dateKey,
      isArchived: false,
      editedAt: null,
      createdAt: nowIso,
    },
    snapshots,
  };
}

export function isUnusualQuantity(
  scaleFactor: number | null,
  snapshots: EntryNutrientSnapshotRecord[]
): string | null {
  if (scaleFactor !== null && scaleFactor >= UNUSUAL_SERVING_MULTIPLIER) {
    return `Quantity is ${Math.round(scaleFactor * 10) / 10}× the food's defined serving size.`;
  }
  const cal = snapshots.find((s) => s.nutrientId === 'calories');
  if (cal && cal.amount >= UNUSUAL_CALORIE_THRESHOLD) {
    return `Single entry is ${Math.round(cal.amount).toLocaleString()} kcal (≥ ${UNUSUAL_CALORIE_THRESHOLD.toLocaleString()} kcal).`;
  }
  return null;
}

export function aggregateEntries(entries: EntryWithSnapshots[]): {
  nutrients: Record<string, NutrientAggregate>;
  hasIncompleteEntries: boolean;
} {
  const nutrientIds = new Set<string>(PRIMARY_NUTRIENT_IDS);
  for (const item of entries) {
    for (const id of Object.keys(item.nutrients)) {
      nutrientIds.add(id);
    }
  }

  const totalEntryCount = entries.length;
  const nutrients: Record<string, NutrientAggregate> = {};
  let hasIncompleteEntries = false;

  for (const nutrientId of nutrientIds) {
    let sum = 0;
    let knownEntryCount = 0;
    let missingEntryCount = 0;

    for (const item of entries) {
      const snap = item.nutrients[nutrientId];
      if (snap && Number.isFinite(snap.amount)) {
        sum += snap.amount;
        knownEntryCount += 1;
      } else {
        missingEntryCount += 1;
      }
    }

    const isComplete = missingEntryCount === 0;
    if (totalEntryCount > 0 && missingEntryCount > 0 && (PRIMARY_NUTRIENT_IDS as readonly string[]).includes(nutrientId)) {
      hasIncompleteEntries = true;
    }

    nutrients[nutrientId] = {
      nutrientId,
      sum: knownEntryCount > 0 ? sum : null,
      knownEntryCount,
      missingEntryCount,
      totalEntryCount,
      isComplete,
    };
  }

  for (const item of entries) {
    if (item.entry.completenessStatus !== 'complete') {
      hasIncompleteEntries = true;
      break;
    }
  }

  return { nutrients, hasIncompleteEntries };
}

export function resolveDailyStatus(
  entryCount: number,
  statusRecord?: DailyLogStatusRecord | null
): DailyStatusValue {
  if (entryCount === 0) return 'unlogged';
  if (statusRecord?.status === 'complete') return 'complete';
  return 'partial';
}

export function buildDailySummary(
  dateKey: string,
  entries: EntryWithSnapshots[],
  statusRecord?: DailyLogStatusRecord | null
): DailySummary {
  const activeEntries = entries.filter((e) => !e.entry.isArchived);
  const sorted = [...activeEntries].sort((a, b) =>
    a.entry.consumedAt.localeCompare(b.entry.consumedAt)
  );
  const status = resolveDailyStatus(sorted.length, statusRecord);
  const { nutrients, hasIncompleteEntries } = aggregateEntries(sorted);

  return {
    dateKey,
    status,
    entries: sorted,
    nutrients,
    hasIncompleteEntries,
  };
}

/**
 * Computes weekly or monthly summaries strictly per FR-011, FR-015 & AT-007/AT-012.
 * Unlogged days are never included in averages.
 * Complete days missing a specific nutrient are excluded from THAT nutrient's average,
 * with explicit `completeDaysWithNutrient` of `totalCompleteDays` counts preserved.
 */
export function buildPeriodSummary(
  startDateKey: string,
  endDateKey: string,
  label: string,
  entriesByDay: Map<string, EntryWithSnapshots[]>,
  statusesByDay: Map<string, DailyLogStatusRecord>
): PeriodSummary {
  const dateKeys = enumerateDateKeys(startDateKey, endDateKey);
  const days = dateKeys.map((dk) =>
    buildDailySummary(dk, entriesByDay.get(dk) ?? [], statusesByDay.get(dk) ?? null)
  );

  const completeDays = days.filter((d) => d.status === 'complete');
  const partialDays = days.filter((d) => d.status === 'partial');
  const unloggedDays = days.filter((d) => d.status === 'unlogged');

  const nutrientIds = new Set<string>(PRIMARY_NUTRIENT_IDS);
  for (const d of days) {
    for (const id of Object.keys(d.nutrients)) {
      nutrientIds.add(id);
    }
  }

  const nutrients: Record<string, PeriodAverageNutrient> = {};

  for (const nutrientId of nutrientIds) {
    let totalKnownSum = 0;
    let anyKnown = false;
    let completeSum = 0;
    let completeDaysWithNutrient = 0;
    let partialSum = 0;
    let partialDaysWithNutrient = 0;
    let hasMissingData = false;

    for (const d of days) {
      const agg = d.nutrients[nutrientId];
      if (!agg) continue;
      if (agg.sum !== null) {
        totalKnownSum += agg.sum;
        anyKnown = true;
      }
      if (d.status === 'complete') {
        if (agg.isComplete && agg.sum !== null) {
          completeSum += agg.sum;
          completeDaysWithNutrient += 1;
        } else {
          hasMissingData = true;
        }
      } else if (d.status === 'partial') {
        if (agg.isComplete && agg.sum !== null) {
          partialSum += agg.sum;
          partialDaysWithNutrient += 1;
        } else {
          hasMissingData = true;
        }
      }
    }

    nutrients[nutrientId] = {
      nutrientId,
      totalKnownSum: anyKnown ? totalKnownSum : null,
      avgCompleteDays:
        completeDaysWithNutrient > 0 ? completeSum / completeDaysWithNutrient : null,
      completeDaysWithNutrient,
      totalCompleteDays: completeDays.length,
      avgPartialDays:
        partialDaysWithNutrient > 0 ? partialSum / partialDaysWithNutrient : null,
      partialDaysWithNutrient,
      totalPartialDays: partialDays.length,
      hasMissingData,
    };
  }

  return {
    startDateKey,
    endDateKey,
    label,
    totalDaysInRange: days.length,
    loggedDayCount: completeDays.length + partialDays.length,
    completeDayCount: completeDays.length,
    partialDayCount: partialDays.length,
    unloggedDayCount: unloggedDays.length,
    days,
    nutrients,
  };
}
