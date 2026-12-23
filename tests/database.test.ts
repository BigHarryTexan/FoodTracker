import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { openFoodTrackerDB } from '../src/db/database';
import {
  commitLogTransaction,
  exportBackupPayload,
  loadAllData,
  loadSampleData,
  removeSampleData,
  restoreFromValidatedBackup,
  saveFoodWithDetails,
  undoLogTransaction,
} from '../src/db/repository';
import { validateBackupJson } from '../src/domain/backup';
import { buildFoodLogEntry } from '../src/domain/nutrition';
import type { FoodRecord } from '../src/domain/types';

function makeDbName(): string {
  return `ft-test-${Math.random().toString(36).slice(2)}`;
}

describe('IndexedDB Integrity, Snapshots, Undo, Dedup & Backup (AT-004, AT-005, AT-006, AT-008, AT-009)', () => {
  let dbName: string;

  beforeEach(() => {
    dbName = makeDbName();
  });

  it('AT-004: editing a food library record does NOT change previously logged snapshots', async () => {
    const db = await openFoodTrackerDB(dbName);
    const tortilla: FoodRecord = {
      id: 'tort-1',
      name: 'Flour Tortilla',
      nameLower: 'flour tortilla',
      brand: 'La Banderita',
      brandLower: 'la banderita',
      description: '',
      aliases: [],
      servingSize: 1,
      servingUnit: 'tortilla',
      servingWeightGrams: 80,
      servingVolumeMl: null,
      dataSource: 'label',
      verificationStatus: 'verified',
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    };

    await saveFoodWithDetails(
      tortilla,
      { calories: 210, protein: 6, carbs: 35, fat: 5, fiber: 2, sodium: 470 },
      [],
      db
    );

    const oldEntry = buildFoodLogEntry({
      entryId: 'log-old',
      transactionId: 'tx-old',
      food: tortilla,
      foodNutrients: { calories: 210, protein: 6, carbs: 35, fat: 5, fiber: 2, sodium: 470 },
      portions: [],
      quantity: 1,
      unit: 'tortilla',
      mealCategory: 'lunch',
      consumedAt: '2026-12-10T12:00:00.000Z',
      dateKey: '2026-12-10',
      rawInputText: '1 tortilla',
    });

    await commitLogTransaction(
      { transactionId: 'tx-old', rawInputText: '1 tortilla', source: 'text_parse', builtEntries: [oldEntry] },
      db
    );

    // Update food calories in library to 250
    await saveFoodWithDetails(
      { ...tortilla, name: 'Flour Tortilla (Updated)' },
      { calories: 250, protein: 7, carbs: 40, fat: 6, fiber: 2, sodium: 500 },
      [],
      db
    );

    const snap = await loadAllData(db);
    const hist = snap.entries.find((e) => e.entry.id === 'log-old')!;
    expect(hist.entry.foodNameSnapshot).toBe('Flour Tortilla');
    expect(hist.nutrients.calories.amount).toBe(210);
    expect(snap.foods[0].nutrients.calories).toBe(250);
  });

  it('AT-005 & AT-006: prevents duplicate transaction commits and Undo reverses only its own entry', async () => {
    const db = await openFoodTrackerDB(dbName);
    const food: FoodRecord = {
      id: 'f-1',
      name: 'Apple',
      nameLower: 'apple',
      brand: '',
      brandLower: '',
      description: '',
      aliases: [],
      servingSize: 1,
      servingUnit: 'piece',
      servingWeightGrams: 182,
      servingVolumeMl: null,
      dataSource: 'manual',
      verificationStatus: 'verified',
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    };
    const e1 = buildFoodLogEntry({
      entryId: 'e-1',
      transactionId: 'tx-dup',
      food,
      foodNutrients: { calories: 95 },
      portions: [],
      quantity: 1,
      unit: 'piece',
      mealCategory: 'snack',
      consumedAt: '2026-12-18T10:00:00.000Z',
      dateKey: '2026-12-18',
      rawInputText: '1 apple',
    });

    const first = await commitLogTransaction(
      { transactionId: 'tx-dup', rawInputText: '1 apple', source: 'quick_pick', builtEntries: [e1] },
      db
    );
    const second = await commitLogTransaction(
      { transactionId: 'tx-dup', rawInputText: '1 apple', source: 'quick_pick', builtEntries: [e1] },
      db
    );

    expect(first.duplicateIgnored).toBe(false);
    expect(second.duplicateIgnored).toBe(true);

    // Intentional second identical entry with a NEW transactionId is allowed
    const e2 = buildFoodLogEntry({
      entryId: 'e-2',
      transactionId: 'tx-second',
      food,
      foodNutrients: { calories: 95 },
      portions: [],
      quantity: 1,
      unit: 'piece',
      mealCategory: 'snack',
      consumedAt: '2026-12-18T11:00:00.000Z',
      dateKey: '2026-12-18',
      rawInputText: '1 apple',
    });
    await commitLogTransaction(
      { transactionId: 'tx-second', rawInputText: '1 apple', source: 'quick_pick', builtEntries: [e2] },
      db
    );

    expect((await loadAllData(db)).entries).toHaveLength(2);

    // Undo only the first transaction
    const undone = await undoLogTransaction('tx-dup', db);
    expect(undone).toBe(true);

    const afterUndo = await loadAllData(db);
    expect(afterUndo.entries).toHaveLength(1);
    expect(afterUndo.entries[0].entry.id).toBe('e-2');
  });

  it('AT-008 & AT-009: round-trips backup/restore and safely rejects corrupt backups', async () => {
    const db = await openFoodTrackerDB(dbName);
    await loadSampleData(db);

    const before = await loadAllData(db);
    expect(before.foods.length).toBeGreaterThan(0);
    expect(before.entries.length).toBeGreaterThan(0);

    const exported = await exportBackupPayload(db);
    const validated = validateBackupJson(exported.json);
    expect(validated.valid).toBe(true);

    // Corrupt import fails validation without touching existing DB
    const corrupt = validateBackupJson('{"backupFormatVersion":1,"schemaVersion":1,"data":{"foods":"bad"}}');
    expect(corrupt.valid).toBe(false);
    expect((await loadAllData(db)).entries.length).toBe(before.entries.length);

    // Restore into a brand-new DB preserves everything with no duplicates
    const db2 = await openFoodTrackerDB(makeDbName());
    await restoreFromValidatedBackup(validated.payload!, db2);
    const restored = await loadAllData(db2);
    expect(restored.foods.length).toBe(before.foods.length);
    expect(restored.entries.length).toBe(before.entries.length);
    expect(restored.savedMeals.length).toBe(before.savedMeals.length);
  });

  it('removes optional sample data without touching real user foods or logs', async () => {
    const db = await openFoodTrackerDB(dbName);
    const realFood: FoodRecord = {
      id: 'real-1',
      name: 'My Real Coffee',
      nameLower: 'my real coffee',
      brand: '',
      brandLower: '',
      description: '',
      aliases: [],
      servingSize: 1,
      servingUnit: 'cup',
      servingWeightGrams: null,
      servingVolumeMl: 240,
      dataSource: 'manual',
      verificationStatus: 'verified',
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    };
    await saveFoodWithDetails(realFood, { calories: 5, protein: 0, carbs: 0, fat: 0, fiber: 0, sodium: 5 }, [], db);
    await loadSampleData(db);
    expect((await loadAllData(db)).hasSampleData).toBe(true);

    await removeSampleData(db);
    const after = await loadAllData(db);
    expect(after.hasSampleData).toBe(false);
    expect(after.foods).toHaveLength(1);
    expect(after.foods[0].food.id).toBe('real-1');
  });
});
