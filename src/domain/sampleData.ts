/* Optional User-Triggered Sample Dataset (explicitly tagged sample/unverified) */

import { addDays, toLocalDateKey } from './dates';
import { buildFoodLogEntry, makeId } from './nutrition';
import type {
  DailyLogStatusRecord,
  EntryNutrientSnapshotRecord,
  FavoriteRecord,
  FoodLogEntryRecord,
  FoodNutrientRecord,
  FoodRecord,
  LogTransactionRecord,
  PortionRecord,
  SavedMealItemRecord,
  SavedMealRecord,
} from './types';

export interface SampleDataset {
  foods: FoodRecord[];
  foodNutrients: FoodNutrientRecord[];
  portions: PortionRecord[];
  favorites: FavoriteRecord[];
  savedMeals: SavedMealRecord[];
  savedMealItems: SavedMealItemRecord[];
  logTransactions: LogTransactionRecord[];
  foodLogEntries: FoodLogEntryRecord[];
  entryNutrientSnapshots: EntryNutrientSnapshotRecord[];
  dailyLogStatus: DailyLogStatusRecord[];
}

export function buildSampleDataset(now: Date = new Date()): SampleDataset {
  const nowIso = now.toISOString();
  const today = toLocalDateKey(now);
  const yesterday = addDays(today, -1);

  const tortillaId = 'sample-food-tortilla';
  const mortadellaId = 'sample-food-mortadella';
  const lettuceId = 'sample-food-lettuce';
  const almondsId = 'sample-food-almonds';
  const yogurtId = 'sample-food-yogurt';

  const foods: FoodRecord[] = [
    {
      id: tortillaId,
      name: '12-inch Flour Tortilla',
      nameLower: '12-inch flour tortilla',
      brand: 'Sample Brand',
      brandLower: 'sample brand',
      description: 'Sample record — replace with your actual label values.',
      aliases: ['tortilla', 'flour tortilla', 'wrap'],
      servingSize: 1,
      servingUnit: 'tortilla',
      servingWeightGrams: 80,
      servingVolumeMl: null,
      dataSource: 'sample',
      verificationStatus: 'unverified',
      isSample: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: mortadellaId,
      name: 'Mortadella',
      nameLower: 'mortadella',
      brand: 'Sample Deli',
      brandLower: 'sample deli',
      description: 'Sample record — replace with your actual label values.',
      aliases: ['sliced mortadella'],
      servingSize: 1,
      servingUnit: 'oz',
      servingWeightGrams: 28.35,
      servingVolumeMl: null,
      dataSource: 'sample',
      verificationStatus: 'unverified',
      isSample: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: lettuceId,
      name: 'Red Butter Lettuce',
      nameLower: 'red butter lettuce',
      brand: '',
      brandLower: '',
      description: 'Sample record — sodium intentionally omitted to show incomplete tracking.',
      aliases: ['lettuce', 'butter lettuce'],
      servingSize: 3,
      servingUnit: 'oz',
      servingWeightGrams: 85,
      servingVolumeMl: null,
      dataSource: 'sample',
      verificationStatus: 'estimated',
      isSample: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: almondsId,
      name: 'Roasted Almonds',
      nameLower: 'roasted almonds',
      brand: 'Sample Pantry',
      brandLower: 'sample pantry',
      description: 'Sample record with a custom "handful" portion.',
      aliases: ['almonds'],
      servingSize: 1,
      servingUnit: 'oz',
      servingWeightGrams: 28.35,
      servingVolumeMl: null,
      dataSource: 'sample',
      verificationStatus: 'unverified',
      isSample: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: yogurtId,
      name: 'Plain Greek Yogurt',
      nameLower: 'plain greek yogurt',
      brand: 'Sample Dairy',
      brandLower: 'sample dairy',
      description: 'Sample record — replace with your actual label values.',
      aliases: ['greek yogurt', 'yogurt'],
      servingSize: 170,
      servingUnit: 'g',
      servingWeightGrams: 170,
      servingVolumeMl: null,
      dataSource: 'sample',
      verificationStatus: 'unverified',
      isSample: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  const rawFoodNutrients: Array<[string, Record<string, number>]> = [
    [tortillaId, { calories: 210, protein: 6, carbs: 35, fat: 5, fiber: 2, sodium: 470 }],
    [mortadellaId, { calories: 88, protein: 4.6, carbs: 0.9, fat: 7.2, fiber: 0, sodium: 350 }],
    // Sodium intentionally omitted on lettuce to demonstrate FR-008 / AT-012 incomplete totals
    [lettuceId, { calories: 11, protein: 1.2, carbs: 1.9, fat: 0.2, fiber: 0.9 }],
    [almondsId, { calories: 170, protein: 6, carbs: 6, fat: 15, fiber: 3, sodium: 90 }],
    [yogurtId, { calories: 100, protein: 17, carbs: 6, fat: 0.7, fiber: 0, sodium: 60 }],
  ];

  const foodNutrients: FoodNutrientRecord[] = [];
  const nutrientByFood = new Map<string, Record<string, number>>();
  for (const [foodId, map] of rawFoodNutrients) {
    nutrientByFood.set(foodId, map);
    for (const [nutrientId, amount] of Object.entries(map)) {
      foodNutrients.push({ foodId, nutrientId, amount });
    }
  }

  const handfulPortionId = 'sample-portion-almonds-handful';
  const portions: PortionRecord[] = [
    {
      id: handfulPortionId,
      foodId: almondsId,
      label: 'My handful',
      quantity: 1,
      unit: 'handful',
      equivalentAmount: 1,
      equivalentUnit: 'oz',
      source: 'user_defined',
      isApproximate: true,
      createdAt: nowIso,
    },
  ];

  const favorites: FavoriteRecord[] = [
    {
      id: 'sample-fav-almonds',
      foodId: almondsId,
      defaultQuantity: 1,
      defaultUnit: 'handful',
      defaultPortionId: handfulPortionId,
      sortOrder: 0,
      createdAt: nowIso,
    },
    {
      id: 'sample-fav-yogurt',
      foodId: yogurtId,
      defaultQuantity: 170,
      defaultUnit: 'g',
      defaultPortionId: null,
      sortOrder: 1,
      createdAt: nowIso,
    },
  ];

  const mealId = 'sample-meal-wrap';
  const savedMeals: SavedMealRecord[] = [
    {
      id: mealId,
      name: 'Mortadella Lettuce Wrap (Sample)',
      nameLower: 'mortadella lettuce wrap (sample)',
      description: 'Sample reusable meal built from three sample ingredients.',
      defaultMealCategory: 'lunch',
      isSample: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  const savedMealItems: SavedMealItemRecord[] = [
    { id: 'sample-mi-1', savedMealId: mealId, foodId: tortillaId, fallbackName: '12-inch Flour Tortilla', quantity: 1, unit: 'tortilla', portionId: null, sortOrder: 0 },
    { id: 'sample-mi-2', savedMealId: mealId, foodId: mortadellaId, fallbackName: 'Mortadella', quantity: 0.5, unit: 'oz', portionId: null, sortOrder: 1 },
    { id: 'sample-mi-3', savedMealId: mealId, foodId: lettuceId, fallbackName: 'Red Butter Lettuce', quantity: 3, unit: 'oz', portionId: null, sortOrder: 2 },
  ];

  // Yesterday: Complete day (yogurt + almonds) with full primary nutrients
  const yTxId = 'sample-tx-yesterday';
  const yMorning = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 9, 15).toISOString();
  const yAfternoon = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 15, 30).toISOString();

  const e1 = buildFoodLogEntry({
    entryId: 'sample-entry-1',
    transactionId: yTxId,
    food: foods[4],
    foodNutrients: nutrientByFood.get(yogurtId)!,
    portions: [],
    quantity: 170,
    unit: 'g',
    mealCategory: 'breakfast',
    consumedAt: yMorning,
    dateKey: yesterday,
    rawInputText: '170 g Greek yogurt',
    source: 'sample',
    isSample: true,
  });

  const e2 = buildFoodLogEntry({
    entryId: 'sample-entry-2',
    transactionId: yTxId,
    food: foods[3],
    foodNutrients: nutrientByFood.get(almondsId)!,
    portions,
    quantity: 1,
    unit: 'handful',
    portionId: handfulPortionId,
    mealCategory: 'snack',
    consumedAt: yAfternoon,
    dateKey: yesterday,
    rawInputText: '1 handful almonds',
    source: 'sample',
    isSample: true,
  });

  // Today: Partial day with the wrap (demonstrates incomplete sodium indicator)
  const tTxId = makeId();
  const tLunch = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 30).toISOString();
  const rawWrapText = 'Lunch:\n1 flour tortilla\n0.5 oz mortadella\n3 oz red butter lettuce';

  const e3 = buildFoodLogEntry({
    entryId: 'sample-entry-3',
    transactionId: tTxId,
    food: foods[0],
    foodNutrients: nutrientByFood.get(tortillaId)!,
    portions: [],
    quantity: 1,
    unit: 'tortilla',
    mealCategory: 'lunch',
    consumedAt: tLunch,
    dateKey: today,
    rawInputText: rawWrapText,
    source: 'sample',
    isSample: true,
  });

  const e4 = buildFoodLogEntry({
    entryId: 'sample-entry-4',
    transactionId: tTxId,
    food: foods[1],
    foodNutrients: nutrientByFood.get(mortadellaId)!,
    portions: [],
    quantity: 0.5,
    unit: 'oz',
    mealCategory: 'lunch',
    consumedAt: tLunch,
    dateKey: today,
    rawInputText: rawWrapText,
    source: 'sample',
    isSample: true,
  });

  const e5 = buildFoodLogEntry({
    entryId: 'sample-entry-5',
    transactionId: tTxId,
    food: foods[2],
    foodNutrients: nutrientByFood.get(lettuceId)!,
    portions: [],
    quantity: 3,
    unit: 'oz',
    mealCategory: 'lunch',
    consumedAt: tLunch,
    dateKey: today,
    rawInputText: rawWrapText,
    source: 'sample',
    isSample: true,
  });

  const logTransactions: LogTransactionRecord[] = [
    {
      id: yTxId,
      rawInputText: null,
      source: 'sample',
      entryIds: [e1.entry.id, e2.entry.id],
      isSample: true,
      createdAt: yMorning,
      undoneAt: null,
    },
    {
      id: tTxId,
      rawInputText: rawWrapText,
      source: 'sample',
      entryIds: [e3.entry.id, e4.entry.id, e5.entry.id],
      isSample: true,
      createdAt: tLunch,
      undoneAt: null,
    },
  ];

  const allBuilt = [e1, e2, e3, e4, e5];
  const foodLogEntries = allBuilt.map((b) => b.entry);
  const entryNutrientSnapshots = allBuilt.flatMap((b) => b.snapshots);

  const dailyLogStatus: DailyLogStatusRecord[] = [
    { dateKey: yesterday, status: 'complete', completedAt: nowIso, updatedAt: nowIso },
    { dateKey: today, status: 'partial', completedAt: null, updatedAt: nowIso },
  ];

  return {
    foods,
    foodNutrients,
    portions,
    favorites,
    savedMeals,
    savedMealItems,
    logTransactions,
    foodLogEntries,
    entryNutrientSnapshots,
    dailyLogStatus,
  };
}
