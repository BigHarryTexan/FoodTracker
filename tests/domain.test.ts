import { describe, expect, it } from 'vitest';
import { CSV_HEADERS, escapeCsvCell, generateEntriesCsv } from '../src/domain/csv';
import { getWeekBounds } from '../src/domain/dates';
import {
  buildDailySummary,
  buildFoodLogEntry,
  buildPeriodSummary,
  buildUnknownFoodEntry,
  isUnusualQuantity,
} from '../src/domain/nutrition';
import { parseFoodEntryText } from '../src/domain/parser';
import { searchLocalLibrary } from '../src/domain/search';
import type {
  DailyLogStatusRecord,
  EntryWithSnapshots,
  FoodRecord,
  FoodWithDetails,
  PortionRecord,
} from '../src/domain/types';
import { convertVolume, convertWeight, resolveServingScale } from '../src/domain/units';

function makeFood(overrides: Partial<FoodRecord> = {}): FoodRecord {
  const name = overrides.name ?? 'Test Food';
  const brand = overrides.brand ?? '';
  return {
    id: overrides.id ?? 'food-1',
    name,
    nameLower: name.toLowerCase(),
    brand,
    brandLower: brand.toLowerCase(),
    description: '',
    aliases: overrides.aliases ?? [],
    servingSize: overrides.servingSize ?? 1,
    servingUnit: overrides.servingUnit ?? 'serving',
    servingWeightGrams: overrides.servingWeightGrams ?? null,
    servingVolumeMl: overrides.servingVolumeMl ?? null,
    dataSource: overrides.dataSource ?? 'label',
    verificationStatus: overrides.verificationStatus ?? 'verified',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  };
}

function toEntryWithSnapshots(built: ReturnType<typeof buildFoodLogEntry>): EntryWithSnapshots {
  return {
    entry: built.entry,
    nutrients: Object.fromEntries(built.snapshots.map((s) => [s.nutrientId, s])),
  };
}

describe('AT-001: Deterministic Food Entry Parsing', () => {
  const tortilla = makeFood({
    id: 'f-tortilla',
    name: '12-inch Flour Tortilla',
    brand: 'La Banderita',
    aliases: ['tortilla'],
    servingSize: 1,
    servingUnit: 'tortilla',
    servingWeightGrams: 80,
  });
  const mortadella = makeFood({
    id: 'f-mort',
    name: 'Mortadella',
    servingSize: 1,
    servingUnit: 'oz',
    servingWeightGrams: 28.349523125,
  });
  const lettuce = makeFood({
    id: 'f-lettuce',
    name: 'Red Butter Lettuce',
    servingSize: 3,
    servingUnit: 'oz',
    servingWeightGrams: 85.048569375,
  });

  const library: FoodWithDetails[] = [
    { food: tortilla, nutrients: { calories: 210, protein: 6, carbs: 35, fat: 5, fiber: 2, sodium: 470 }, portions: [], favorite: null },
    { food: mortadella, nutrients: { calories: 88, protein: 4.6, carbs: 0.9, fat: 7.2, fiber: 0, sodium: 350 }, portions: [], favorite: null },
    { food: lettuce, nutrients: { calories: 11, protein: 1.2, carbs: 1.9, fat: 0.2, fiber: 0.9, sodium: 10 }, portions: [], favorite: null },
  ];

  it('parses multiline meal header with 3 known foods and preserves raw text', () => {
    const raw = 'Lunch:\n1 La Banderita 12-inch flour tortilla\n0.5 oz mortadella\n3 oz red butter lettuce';
    const result = parseFoodEntryText(raw, library);

    expect(result.rawText).toBe(raw);
    expect(result.headerMealCategory).toBe('lunch');
    expect(result.lines).toHaveLength(3);

    expect(result.lines[0].quantity).toBe(1);
    expect(result.lines[0].matchedFood?.food.id).toBe('f-tortilla');
    expect(result.lines[0].mealCategory).toBe('lunch');

    expect(result.lines[1].quantity).toBe(0.5);
    expect(result.lines[1].unit).toBe('oz');
    expect(result.lines[1].matchedFood?.food.id).toBe('f-mort');

    expect(result.lines[2].quantity).toBe(3);
    expect(result.lines[2].unit).toBe('oz');
    expect(result.lines[2].matchedFood?.food.id).toBe('f-lettuce');
  });

  it('handles fractions, mixed numbers, unicode fractions, and everyday phrases', () => {
    expect(parseFoodEntryText('1 1/2 cups rice', []).lines[0].quantity).toBe(1.5);
    expect(parseFoodEntryText('½ oz mortadella', library).lines[0].quantity).toBe(0.5);
    expect(parseFoodEntryText('half a package crackers', []).lines[0]).toMatchObject({
      quantity: 0.5,
      unit: 'package',
      foodQuery: 'crackers',
    });
    expect(parseFoodEntryText('two slices cheese', []).lines[0]).toMatchObject({
      quantity: 2,
      unit: 'slice',
      foodQuery: 'cheese',
    });
  });
});

describe('AT-002: Unknown Food', () => {
  it('never invents nutritional values when a food is not found', () => {
    const parsed = parseFoodEntryText('2 pieces mystery bread', []);
    expect(parsed.lines[0].matchedFood).toBeNull();
    expect(parsed.lines[0].matchConfidence).toBe('none');

    const unknown = buildUnknownFoodEntry({
      transactionId: 'tx-1',
      name: 'mystery bread',
      quantity: 2,
      unit: 'piece',
      mealCategory: 'snack',
      consumedAt: '2026-12-18T12:00:00.000Z',
      dateKey: '2026-12-18',
      rawInputText: '2 pieces mystery bread',
    });

    expect(unknown.snapshots).toHaveLength(0);
    expect(unknown.entry.completenessStatus).toBe('missing_nutrition');
    expect(unknown.entry.missingNutrientIds).toContain('calories');
  });
});

describe('AT-003: Portion Conversion & Strict Density Rules', () => {
  it('scales per-100g food accurately when logging 50g', () => {
    const chicken = makeFood({
      id: 'f-chicken',
      name: 'Chicken Breast',
      servingSize: 100,
      servingUnit: 'g',
      servingWeightGrams: 100,
    });
    const built = buildFoodLogEntry({
      transactionId: 'tx-conv',
      food: chicken,
      foodNutrients: { calories: 165, protein: 31, carbs: 0, fat: 3.6, fiber: 0, sodium: 74 },
      portions: [],
      quantity: 50,
      unit: 'g',
      mealCategory: 'lunch',
      consumedAt: '2026-12-18T12:00:00.000Z',
      dateKey: '2026-12-18',
      rawInputText: '50 g chicken breast',
    });

    expect(built.entry.scaleFactor).toBeCloseTo(0.5, 6);
    expect(built.entry.consumedUnit).toBe('g');
    const cal = built.snapshots.find((s) => s.nutrientId === 'calories')!;
    const pro = built.snapshots.find((s) => s.nutrientId === 'protein')!;
    expect(cal.amount).toBeCloseTo(82.5, 4);
    expect(pro.amount).toBeCloseTo(15.5, 4);
  });

  it('converts compatible weight and volume units accurately', () => {
    expect(convertWeight(1, 'oz', 'g')).toBeCloseTo(28.349523, 5);
    expect(convertVolume(1, 'tbsp', 'tsp')).toBeCloseTo(3, 5);
    expect(convertVolume(1, 'cup', 'ml')).toBeCloseTo(236.588237, 4);
  });

  it('uses custom portion when defined and refuses invented cross-density conversions', () => {
    const almonds = makeFood({
      id: 'f-almonds',
      name: 'Almonds',
      servingSize: 1,
      servingUnit: 'oz',
      servingWeightGrams: 28.349523125,
    });
    const customPortion: PortionRecord = {
      id: 'p-handful',
      foodId: 'f-almonds',
      label: 'My handful',
      quantity: 1,
      unit: 'handful',
      equivalentAmount: 1,
      equivalentUnit: 'oz',
      source: 'user_defined',
      isApproximate: true,
      createdAt: '2026-12-01T00:00:00.000Z',
    };

    const withCustom = resolveServingScale(almonds, 2, 'handful', [customPortion]);
    expect(withCustom.conversionStatus).toBe('custom');
    expect(withCustom.scaleFactor).toBeCloseTo(2, 5);
    expect(withCustom.isApproximate).toBe(true);

    // No servingVolumeMl on almonds -> logging "1 cup" must NOT invent density!
    const unconverted = resolveServingScale(almonds, 1, 'cup', [customPortion]);
    expect(unconverted.conversionStatus).toBe('unconverted');
    expect(unconverted.scaleFactor).toBeNull();
  });

  it('flags unusual quantities (>= 5x serving or >= 2000 kcal)', () => {
    expect(isUnusualQuantity(5, [])).toContain('5×');
    expect(isUnusualQuantity(1, [{ entryId: 'e', nutrientId: 'calories', amount: 2100, unit: 'kcal', isEstimated: false }])).toContain('2,100');
    expect(isUnusualQuantity(2, [{ entryId: 'e', nutrientId: 'calories', amount: 400, unit: 'kcal', isEstimated: false }])).toBeNull();
  });
});

describe('AT-007 & AT-012: Incomplete Days & Missing Nutrients', () => {
  const foodA = makeFood({ id: 'fa', name: 'Food A', servingSize: 1, servingUnit: 'serving' });
  const foodB = makeFood({ id: 'fb', name: 'Food B', servingSize: 1, servingUnit: 'serving' });

  const completeEntry = toEntryWithSnapshots(
    buildFoodLogEntry({
      entryId: 'e-1',
      transactionId: 'tx-1',
      food: foodA,
      foodNutrients: { calories: 300, protein: 20, carbs: 30, fat: 10, fiber: 4, sodium: 500 },
      portions: [],
      quantity: 1,
      unit: 'serving',
      mealCategory: 'lunch',
      consumedAt: '2026-12-14T12:00:00.000Z',
      dateKey: '2026-12-14',
      rawInputText: null,
    })
  );
  const missingSodiumEntry = toEntryWithSnapshots(
    buildFoodLogEntry({
      entryId: 'e-2',
      transactionId: 'tx-2',
      food: foodB,
      foodNutrients: { calories: 200, protein: 10, carbs: 25, fat: 5, fiber: 3 }, // no sodium!
      portions: [],
      quantity: 1,
      unit: 'serving',
      mealCategory: 'dinner',
      consumedAt: '2026-12-14T18:00:00.000Z',
      dateKey: '2026-12-14',
      rawInputText: null,
    })
  );

  it('retains known sodium while marking daily total incomplete (never zero)', () => {
    const daily = buildDailySummary('2026-12-14', [completeEntry, missingSodiumEntry], null);
    expect(daily.status).toBe('partial');
    expect(daily.nutrients.sodium.sum).toBe(500);
    expect(daily.nutrients.sodium.isComplete).toBe(false);
    expect(daily.nutrients.sodium.missingEntryCount).toBe(1);
    expect(daily.nutrients.calories.sum).toBe(500);
    expect(daily.nutrients.calories.isComplete).toBe(true);
  });

  it('excludes partial days and missing-nutrient complete days from that nutrient average', () => {
    const dec15 = toEntryWithSnapshots(
      buildFoodLogEntry({
        entryId: 'e-3',
        transactionId: 'tx-3',
        food: foodA,
        foodNutrients: { calories: 1800, protein: 90, carbs: 180, fat: 60, fiber: 25, sodium: 2000 },
        portions: [],
        quantity: 1,
        unit: 'serving',
        mealCategory: 'uncategorized',
        consumedAt: '2026-12-15T12:00:00.000Z',
        dateKey: '2026-12-15',
        rawInputText: null,
      })
    );
    const dec16MissingSodium = toEntryWithSnapshots(
      buildFoodLogEntry({
        entryId: 'e-4',
        transactionId: 'tx-4',
        food: foodB,
        foodNutrients: { calories: 2000, protein: 100, carbs: 200, fat: 70, fiber: 30 },
        portions: [],
        quantity: 1,
        unit: 'serving',
        mealCategory: 'uncategorized',
        consumedAt: '2026-12-16T12:00:00.000Z',
        dateKey: '2026-12-16',
        rawInputText: null,
      })
    );

    const byDay = new Map<string, EntryWithSnapshots[]>([
      ['2026-12-14', [completeEntry]], // partial day
      ['2026-12-15', [dec15]], // complete, has sodium
      ['2026-12-16', [dec16MissingSodium]], // complete, missing sodium
    ]);
    const statusByDay = new Map<string, DailyLogStatusRecord>([
      ['2026-12-14', { dateKey: '2026-12-14', status: 'partial', completedAt: null, updatedAt: '' }],
      ['2026-12-15', { dateKey: '2026-12-15', status: 'complete', completedAt: '', updatedAt: '' }],
      ['2026-12-16', { dateKey: '2026-12-16', status: 'complete', completedAt: '', updatedAt: '' }],
    ]);

    const { startDateKey, endDateKey } = getWeekBounds('2026-12-16', 0);
    // Sunday start! 2026-12-16 is Wednesday -> week is 2026-12-13..2026-12-19
    expect(startDateKey).toBe('2026-12-13');
    expect(endDateKey).toBe('2026-12-19');

    const period = buildPeriodSummary(startDateKey, endDateKey, 'Test Week', byDay, statusByDay);
    expect(period.completeDayCount).toBe(2);
    expect(period.partialDayCount).toBe(1);
    expect(period.unloggedDayCount).toBe(4);
    expect(period.nutrients.calories.avgCompleteDays).toBe(1900);
    expect(period.nutrients.calories.completeDaysWithNutrient).toBe(2);
    // Sodium avg excludes Dec 16 (missing sodium) and Dec 14 (partial)
    expect(period.nutrients.sodium.avgCompleteDays).toBe(2000);
    expect(period.nutrients.sodium.completeDaysWithNutrient).toBe(1);
    expect(period.nutrients.sodium.totalCompleteDays).toBe(2);
  });
});

describe('FR-013: Local Context-Aware Search Order', () => {
  it('ranks exact match > verified > favorite > match', () => {
    const f1: FoodWithDetails = {
      food: makeFood({ id: '1', name: 'Oat Milk', verificationStatus: 'unverified' }),
      nutrients: {},
      portions: [],
      favorite: null,
    };
    const f2: FoodWithDetails = {
      food: makeFood({ id: '2', name: 'Oats', verificationStatus: 'unverified' }),
      nutrients: {},
      portions: [],
      favorite: null,
    };
    const f3: FoodWithDetails = {
      food: makeFood({ id: '3', name: 'Rolled Oats', verificationStatus: 'verified' }),
      nutrients: {},
      portions: [],
      favorite: null,
    };
    const f4: FoodWithDetails = {
      food: makeFood({ id: '4', name: 'Steel Cut Oats', verificationStatus: 'unverified' }),
      nutrients: {},
      portions: [],
      favorite: { id: 'fav', foodId: '4', defaultQuantity: 1, defaultUnit: 'cup', defaultPortionId: null, sortOrder: 0, createdAt: '' },
    };

    const results = searchLocalLibrary('oats', [f1, f2, f3, f4], [], []);
    expect(results.map((r) => (r.kind === 'food' ? r.foodWithDetails.food.id : r.mealWithItems.meal.id))).toEqual([
      '2', // exact
      '3', // verified
      '4', // favorite
    ]);
  });
});

describe('FR-016: CSV Export Safety & Precision', () => {
  it('includes UTF-8 BOM, all 17 headers, escapes formulas, and preserves decimal precision', () => {
    expect(CSV_HEADERS).toHaveLength(17);
    expect(escapeCsvCell('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");
    expect(escapeCsvCell('Bread, "Whole"')).toBe('"Bread, ""Whole"""');

    const food = makeFood({ id: 'fc', name: '=Dangerous Bread' });
    const entry = toEntryWithSnapshots(
      buildFoodLogEntry({
        entryId: 'ec-1',
        transactionId: 'txc',
        food,
        foodNutrients: { calories: 120.5, protein: 4.25, carbs: 20, fat: 1.5, fiber: 2, sodium: 180 },
        portions: [],
        quantity: 0.5,
        unit: 'serving',
        mealCategory: 'breakfast',
        consumedAt: '2026-12-18T08:15:00.000Z',
        dateKey: '2026-12-18',
        rawInputText: null,
      })
    );

    const csv = generateEntriesCsv([entry], { includeBom: true });
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain("'=Dangerous Bread");
    expect(csv).toContain('0.5');
    expect(csv).toContain('60.25'); // 120.5 * 0.5
    expect(csv).toContain('active');
  });
});
