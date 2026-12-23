/* Transactional Repository Layer for IndexedDB */

import type { IDBPDatabase } from 'idb';
import {
  BACKUP_FORMAT_VERSION,
  CURRENT_SCHEMA_VERSION,
  buildBackupFilename,
} from '../domain/backup';
import { DEFAULT_NUTRIENTS } from '../domain/nutrients';
import { makeId } from '../domain/nutrition';
import { buildSampleDataset } from '../domain/sampleData';
import type {
  AppSettings,
  BackupPayloadV1,
  DailyLogStatusRecord,
  EntryNutrientSnapshotRecord,
  EntrySource,
  EntryWithSnapshots,
  FavoriteRecord,
  FoodLogEntryRecord,
  FoodRecord,
  FoodWithDetails,
  LogTransactionRecord,
  NutrientDefinition,
  PortionRecord,
  SavedMealItemRecord,
  SavedMealRecord,
  SavedMealWithItems,
} from '../domain/types';
import { DEFAULT_SETTINGS, type FoodTrackerDB, getDB } from './database';

export interface AppSnapshot {
  nutrients: NutrientDefinition[];
  foods: FoodWithDetails[];
  savedMeals: SavedMealWithItems[];
  entries: EntryWithSnapshots[];
  dailyStatuses: DailyLogStatusRecord[];
  settings: AppSettings;
  hasSampleData: boolean;
}

export async function loadAllData(dbArg?: IDBPDatabase<FoodTrackerDB>): Promise<AppSnapshot> {
  const db = dbArg ?? (await getDB());
  const tx = db.transaction(
    [
      'nutrients',
      'foods',
      'foodNutrients',
      'portions',
      'favorites',
      'savedMeals',
      'savedMealItems',
      'foodLogEntries',
      'entryNutrientSnapshots',
      'dailyLogStatus',
      'settings',
    ],
    'readonly'
  );

  const [
    nutrients,
    foods,
    foodNutrients,
    portions,
    favorites,
    savedMeals,
    savedMealItems,
    entries,
    snapshots,
    dailyStatuses,
    settingsRow,
  ] = await Promise.all([
    tx.objectStore('nutrients').getAll(),
    tx.objectStore('foods').getAll(),
    tx.objectStore('foodNutrients').getAll(),
    tx.objectStore('portions').getAll(),
    tx.objectStore('favorites').getAll(),
    tx.objectStore('savedMeals').getAll(),
    tx.objectStore('savedMealItems').getAll(),
    tx.objectStore('foodLogEntries').getAll(),
    tx.objectStore('entryNutrientSnapshots').getAll(),
    tx.objectStore('dailyLogStatus').getAll(),
    tx.objectStore('settings').get('app'),
  ]);

  await tx.done;

  const nutrientsByFood = new Map<string, Record<string, number>>();
  for (const fn of foodNutrients) {
    const map = nutrientsByFood.get(fn.foodId) ?? {};
    map[fn.nutrientId] = fn.amount;
    nutrientsByFood.set(fn.foodId, map);
  }

  const portionsByFood = new Map<string, PortionRecord[]>();
  for (const p of portions) {
    const list = portionsByFood.get(p.foodId) ?? [];
    list.push(p);
    portionsByFood.set(p.foodId, list);
  }

  const favByFood = new Map<string, FavoriteRecord>();
  for (const f of favorites) {
    favByFood.set(f.foodId, f);
  }

  const hydratedFoods: FoodWithDetails[] = foods
    .map((food) => ({
      food,
      nutrients: nutrientsByFood.get(food.id) ?? {},
      portions: portionsByFood.get(food.id) ?? [],
      favorite: favByFood.get(food.id) ?? null,
    }))
    .sort((a, b) => a.food.name.localeCompare(b.food.name));

  const mealItemsByMeal = new Map<string, SavedMealItemRecord[]>();
  for (const item of savedMealItems) {
    const list = mealItemsByMeal.get(item.savedMealId) ?? [];
    list.push(item);
    mealItemsByMeal.set(item.savedMealId, list);
  }

  const hydratedMeals: SavedMealWithItems[] = savedMeals
    .map((meal) => ({
      meal,
      items: (mealItemsByMeal.get(meal.id) ?? []).sort((a, b) => a.sortOrder - b.sortOrder),
    }))
    .sort((a, b) => a.meal.name.localeCompare(b.meal.name));

  const snapsByEntry = new Map<string, Record<string, EntryNutrientSnapshotRecord>>();
  for (const s of snapshots) {
    const map = snapsByEntry.get(s.entryId) ?? {};
    map[s.nutrientId] = s;
    snapsByEntry.set(s.entryId, map);
  }

  const hydratedEntries: EntryWithSnapshots[] = entries
    .map((entry) => ({
      entry,
      nutrients: snapsByEntry.get(entry.id) ?? {},
    }))
    .sort((a, b) => a.entry.consumedAt.localeCompare(b.entry.consumedAt));

  const sortedNutrients = (nutrients.length > 0 ? nutrients : DEFAULT_NUTRIENTS).sort(
    (a, b) => a.displayOrder - b.displayOrder
  );

  const hasSampleData =
    foods.some((f) => f.isSample) ||
    savedMeals.some((m) => m.isSample) ||
    entries.some((e) => e.isSample);

  return {
    nutrients: sortedNutrients,
    foods: hydratedFoods,
    savedMeals: hydratedMeals,
    entries: hydratedEntries,
    dailyStatuses,
    settings: { ...DEFAULT_SETTINGS, ...(settingsRow?.value ?? {}) },
    hasSampleData,
  };
}

/* Foods CRUD (library edits NEVER touch historical entry snapshots — FR-009) */

export async function saveFoodWithDetails(
  food: FoodRecord,
  nutrientValues: Record<string, number | null>,
  portions: PortionRecord[],
  dbArg?: IDBPDatabase<FoodTrackerDB>
): Promise<void> {
  const db = dbArg ?? (await getDB());
  const tx = db.transaction(['foods', 'foodNutrients', 'portions'], 'readwrite');
  const foodStore = tx.objectStore('foods');
  const fnStore = tx.objectStore('foodNutrients');
  const portionStore = tx.objectStore('portions');

  await foodStore.put({
    ...food,
    nameLower: food.name.trim().toLowerCase(),
    brandLower: food.brand.trim().toLowerCase(),
    updatedAt: new Date().toISOString(),
  });

  // Replace nutrient rows for this food (missing/null = no row!)
  const existingNutrients = await fnStore.index('foodId').getAllKeys(food.id);
  for (const key of existingNutrients) {
    await fnStore.delete(key);
  }
  for (const [nutrientId, amount] of Object.entries(nutrientValues)) {
    if (amount !== null && amount !== undefined && Number.isFinite(amount)) {
      await fnStore.put({ foodId: food.id, nutrientId, amount });
    }
  }

  // Replace custom portions for this food
  const existingPortions = await portionStore.index('foodId').getAllKeys(food.id);
  for (const key of existingPortions) {
    await portionStore.delete(key);
  }
  for (const p of portions) {
    await portionStore.put({ ...p, foodId: food.id });
  }

  await tx.done;
}

export async function deleteFoodFromLibrary(
  foodId: string,
  dbArg?: IDBPDatabase<FoodTrackerDB>
): Promise<void> {
  const db = dbArg ?? (await getDB());
  const tx = db.transaction(
    ['foods', 'foodNutrients', 'portions', 'favorites', 'savedMealItems'],
    'readwrite'
  );
  await tx.objectStore('foods').delete(foodId);

  const fnKeys = await tx.objectStore('foodNutrients').index('foodId').getAllKeys(foodId);
  for (const k of fnKeys) await tx.objectStore('foodNutrients').delete(k);

  const pKeys = await tx.objectStore('portions').index('foodId').getAllKeys(foodId);
  for (const k of pKeys) await tx.objectStore('portions').delete(k);

  const favKeys = await tx.objectStore('favorites').index('foodId').getAllKeys(foodId);
  for (const k of favKeys) await tx.objectStore('favorites').delete(k);

  // Detach from saved meals cleanly without deleting the meal or historical logs
  const mealItems = await tx.objectStore('savedMealItems').index('foodId').getAll(foodId);
  for (const item of mealItems) {
    await tx.objectStore('savedMealItems').put({ ...item, foodId: null });
  }

  await tx.done;
}

/* Favorites (FR-004) */

export async function toggleFavorite(
  foodId: string,
  defaultQuantity: number,
  defaultUnit: string,
  defaultPortionId: string | null = null,
  dbArg?: IDBPDatabase<FoodTrackerDB>
): Promise<boolean> {
  const db = dbArg ?? (await getDB());
  const tx = db.transaction('favorites', 'readwrite');
  const store = tx.objectStore('favorites');
  const existing = await store.index('foodId').get(foodId);
  if (existing) {
    await store.delete(existing.id);
    await tx.done;
    return false;
  }
  const all = await store.getAll();
  const maxOrder = all.reduce((m, f) => Math.max(m, f.sortOrder), -1);
  await store.put({
    id: makeId(),
    foodId,
    defaultQuantity,
    defaultUnit,
    defaultPortionId,
    sortOrder: maxOrder + 1,
    createdAt: new Date().toISOString(),
  });
  await tx.done;
  return true;
}

export async function updateFavoriteDefaults(
  fav: FavoriteRecord,
  dbArg?: IDBPDatabase<FoodTrackerDB>
): Promise<void> {
  const db = dbArg ?? (await getDB());
  await db.put('favorites', fav);
}

export async function reorderFavorites(
  orderedFavIds: string[],
  dbArg?: IDBPDatabase<FoodTrackerDB>
): Promise<void> {
  const db = dbArg ?? (await getDB());
  const tx = db.transaction('favorites', 'readwrite');
  const store = tx.objectStore('favorites');
  for (let i = 0; i < orderedFavIds.length; i++) {
    const fav = await store.get(orderedFavIds[i]);
    if (fav) {
      await store.put({ ...fav, sortOrder: i });
    }
  }
  await tx.done;
}

/* Saved Meals (FR-005) */

export async function saveMealWithItems(
  meal: SavedMealRecord,
  items: SavedMealItemRecord[],
  dbArg?: IDBPDatabase<FoodTrackerDB>
): Promise<void> {
  const db = dbArg ?? (await getDB());
  const tx = db.transaction(['savedMeals', 'savedMealItems'], 'readwrite');
  await tx.objectStore('savedMeals').put({
    ...meal,
    nameLower: meal.name.trim().toLowerCase(),
    updatedAt: new Date().toISOString(),
  });
  const itemStore = tx.objectStore('savedMealItems');
  const oldKeys = await itemStore.index('savedMealId').getAllKeys(meal.id);
  for (const k of oldKeys) await itemStore.delete(k);
  for (let i = 0; i < items.length; i++) {
    await itemStore.put({ ...items[i], savedMealId: meal.id, sortOrder: i });
  }
  await tx.done;
}

export async function deleteSavedMeal(
  mealId: string,
  dbArg?: IDBPDatabase<FoodTrackerDB>
): Promise<void> {
  const db = dbArg ?? (await getDB());
  const tx = db.transaction(['savedMeals', 'savedMealItems'], 'readwrite');
  await tx.objectStore('savedMeals').delete(mealId);
  const oldKeys = await tx.objectStore('savedMealItems').index('savedMealId').getAllKeys(mealId);
  for (const k of oldKeys) await tx.objectStore('savedMealItems').delete(k);
  await tx.done;
}

/* Food Log Transactions, Duplicate Prevention & Targeted Undo (FR-012, AT-005, AT-006) */

export async function commitLogTransaction(
  params: {
    transactionId: string;
    rawInputText: string | null;
    source: EntrySource;
    builtEntries: Array<{
      entry: FoodLogEntryRecord;
      snapshots: EntryNutrientSnapshotRecord[];
    }>;
  },
  dbArg?: IDBPDatabase<FoodTrackerDB>
): Promise<{ duplicateIgnored: boolean; entryIds: string[] }> {
  const db = dbArg ?? (await getDB());
  const tx = db.transaction(
    ['logTransactions', 'foodLogEntries', 'entryNutrientSnapshots'],
    'readwrite'
  );
  const txStore = tx.objectStore('logTransactions');
  const existingTx = await txStore.get(params.transactionId);

  if (existingTx) {
    // Idempotent duplicate tap protection!
    await tx.done;
    return { duplicateIgnored: true, entryIds: existingTx.entryIds };
  }

  const entryIds: string[] = [];
  const entryStore = tx.objectStore('foodLogEntries');
  const snapStore = tx.objectStore('entryNutrientSnapshots');

  for (const item of params.builtEntries) {
    entryIds.push(item.entry.id);
    await entryStore.put(item.entry);
    for (const snap of item.snapshots) {
      await snapStore.put(snap);
    }
  }

  const txRecord: LogTransactionRecord = {
    id: params.transactionId,
    rawInputText: params.rawInputText,
    source: params.source,
    entryIds,
    createdAt: new Date().toISOString(),
    undoneAt: null,
  };
  await txStore.put(txRecord);
  await tx.done;

  return { duplicateIgnored: false, entryIds };
}

export async function undoLogTransaction(
  transactionId: string,
  dbArg?: IDBPDatabase<FoodTrackerDB>
): Promise<boolean> {
  const db = dbArg ?? (await getDB());
  const tx = db.transaction(
    ['logTransactions', 'foodLogEntries', 'entryNutrientSnapshots'],
    'readwrite'
  );
  const txStore = tx.objectStore('logTransactions');
  const txRecord = await txStore.get(transactionId);
  if (!txRecord || txRecord.undoneAt) {
    await tx.done;
    return false;
  }

  const entryStore = tx.objectStore('foodLogEntries');
  const snapStore = tx.objectStore('entryNutrientSnapshots');

  for (const entryId of txRecord.entryIds) {
    await entryStore.delete(entryId);
    const snapKeys = await snapStore.index('entryId').getAllKeys(entryId);
    for (const k of snapKeys) await snapStore.delete(k);
  }

  await txStore.put({ ...txRecord, undoneAt: new Date().toISOString() });
  await tx.done;
  return true;
}

export async function updateLoggedEntry(
  entry: FoodLogEntryRecord,
  snapshots: EntryNutrientSnapshotRecord[],
  dbArg?: IDBPDatabase<FoodTrackerDB>
): Promise<void> {
  const db = dbArg ?? (await getDB());
  const tx = db.transaction(['foodLogEntries', 'entryNutrientSnapshots'], 'readwrite');
  await tx.objectStore('foodLogEntries').put({
    ...entry,
    editedAt: new Date().toISOString(),
  });
  const snapStore = tx.objectStore('entryNutrientSnapshots');
  const oldKeys = await snapStore.index('entryId').getAllKeys(entry.id);
  for (const k of oldKeys) await snapStore.delete(k);
  for (const snap of snapshots) {
    await snapStore.put({ ...snap, entryId: entry.id });
  }
  await tx.done;
}

export async function deleteLoggedEntry(
  entryId: string,
  dbArg?: IDBPDatabase<FoodTrackerDB>
): Promise<void> {
  const db = dbArg ?? (await getDB());
  const tx = db.transaction(['foodLogEntries', 'entryNutrientSnapshots'], 'readwrite');
  await tx.objectStore('foodLogEntries').delete(entryId);
  const snapStore = tx.objectStore('entryNutrientSnapshots');
  const oldKeys = await snapStore.index('entryId').getAllKeys(entryId);
  for (const k of oldKeys) await snapStore.delete(k);
  await tx.done;
}

/* Daily Logging Status (FR-011) */

export async function setDailyStatus(
  dateKey: string,
  status: 'partial' | 'complete',
  dbArg?: IDBPDatabase<FoodTrackerDB>
): Promise<void> {
  const db = dbArg ?? (await getDB());
  const nowIso = new Date().toISOString();
  await db.put('dailyLogStatus', {
    dateKey,
    status,
    completedAt: status === 'complete' ? nowIso : null,
    updatedAt: nowIso,
  });
}

/* Settings */

export async function saveSettings(
  next: AppSettings,
  dbArg?: IDBPDatabase<FoodTrackerDB>
): Promise<void> {
  const db = dbArg ?? (await getDB());
  await db.put('settings', { key: 'app', value: next });
}

/* Sample Data Load / Clean Removal */

export async function loadSampleData(dbArg?: IDBPDatabase<FoodTrackerDB>): Promise<void> {
  const db = dbArg ?? (await getDB());
  const sample = buildSampleDataset();
  const tx = db.transaction(
    [
      'foods',
      'foodNutrients',
      'portions',
      'favorites',
      'savedMeals',
      'savedMealItems',
      'logTransactions',
      'foodLogEntries',
      'entryNutrientSnapshots',
      'dailyLogStatus',
    ],
    'readwrite'
  );
  for (const f of sample.foods) await tx.objectStore('foods').put(f);
  for (const fn of sample.foodNutrients) await tx.objectStore('foodNutrients').put(fn);
  for (const p of sample.portions) await tx.objectStore('portions').put(p);
  for (const fav of sample.favorites) await tx.objectStore('favorites').put(fav);
  for (const m of sample.savedMeals) await tx.objectStore('savedMeals').put(m);
  for (const mi of sample.savedMealItems) await tx.objectStore('savedMealItems').put(mi);
  for (const ltx of sample.logTransactions) await tx.objectStore('logTransactions').put(ltx);
  for (const e of sample.foodLogEntries) await tx.objectStore('foodLogEntries').put(e);
  for (const s of sample.entryNutrientSnapshots) await tx.objectStore('entryNutrientSnapshots').put(s);
  for (const st of sample.dailyLogStatus) {
    const existing = await tx.objectStore('dailyLogStatus').get(st.dateKey);
    if (!existing) {
      await tx.objectStore('dailyLogStatus').put(st);
    }
  }
  await tx.done;
}

export async function removeSampleData(dbArg?: IDBPDatabase<FoodTrackerDB>): Promise<void> {
  const db = dbArg ?? (await getDB());
  const tx = db.transaction(
    [
      'foods',
      'foodNutrients',
      'portions',
      'favorites',
      'savedMeals',
      'savedMealItems',
      'logTransactions',
      'foodLogEntries',
      'entryNutrientSnapshots',
    ],
    'readwrite'
  );

  const foods = await tx.objectStore('foods').getAll();
  const sampleFoodIds = new Set(foods.filter((f) => f.isSample).map((f) => f.id));
  for (const fid of sampleFoodIds) {
    await tx.objectStore('foods').delete(fid);
    const fnKeys = await tx.objectStore('foodNutrients').index('foodId').getAllKeys(fid);
    for (const k of fnKeys) await tx.objectStore('foodNutrients').delete(k);
    const pKeys = await tx.objectStore('portions').index('foodId').getAllKeys(fid);
    for (const k of pKeys) await tx.objectStore('portions').delete(k);
    const favKeys = await tx.objectStore('favorites').index('foodId').getAllKeys(fid);
    for (const k of favKeys) await tx.objectStore('favorites').delete(k);
  }

  const meals = await tx.objectStore('savedMeals').getAll();
  for (const m of meals) {
    if (m.isSample) {
      await tx.objectStore('savedMeals').delete(m.id);
      const miKeys = await tx.objectStore('savedMealItems').index('savedMealId').getAllKeys(m.id);
      for (const k of miKeys) await tx.objectStore('savedMealItems').delete(k);
    }
  }

  const entries = await tx.objectStore('foodLogEntries').getAll();
  for (const e of entries) {
    if (e.isSample) {
      await tx.objectStore('foodLogEntries').delete(e.id);
      const sKeys = await tx.objectStore('entryNutrientSnapshots').index('entryId').getAllKeys(e.id);
      for (const k of sKeys) await tx.objectStore('entryNutrientSnapshots').delete(k);
    }
  }

  const txs = await tx.objectStore('logTransactions').getAll();
  for (const ltx of txs) {
    if (ltx.isSample) {
      await tx.objectStore('logTransactions').delete(ltx.id);
    }
  }

  await tx.done;
}

/* Full JSON Backup & Transactional Replace-Restore (FR-019, FR-020, AT-008, AT-009) */

export async function exportBackupPayload(
  dbArg?: IDBPDatabase<FoodTrackerDB>
): Promise<{ filename: string; json: string; payload: BackupPayloadV1 }> {
  const db = dbArg ?? (await getDB());
  const tx = db.transaction(
    [
      'nutrients',
      'foods',
      'foodNutrients',
      'portions',
      'favorites',
      'savedMeals',
      'savedMealItems',
      'logTransactions',
      'foodLogEntries',
      'entryNutrientSnapshots',
      'dailyLogStatus',
      'settings',
    ],
    'readonly'
  );

  const [
    nutrients,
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
    settingsRow,
  ] = await Promise.all([
    tx.objectStore('nutrients').getAll(),
    tx.objectStore('foods').getAll(),
    tx.objectStore('foodNutrients').getAll(),
    tx.objectStore('portions').getAll(),
    tx.objectStore('favorites').getAll(),
    tx.objectStore('savedMeals').getAll(),
    tx.objectStore('savedMealItems').getAll(),
    tx.objectStore('logTransactions').getAll(),
    tx.objectStore('foodLogEntries').getAll(),
    tx.objectStore('entryNutrientSnapshots').getAll(),
    tx.objectStore('dailyLogStatus').getAll(),
    tx.objectStore('settings').get('app'),
  ]);
  await tx.done;

  const now = new Date();
  const filename = buildBackupFilename(now);
  const payload: BackupPayloadV1 = {
    app: 'Personal Food & Nutrition Tracker',
    backupFormatVersion: BACKUP_FORMAT_VERSION,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    exportedAt: now.toISOString(),
    exportedLocalTimestamp: now.toLocaleString(),
    data: {
      nutrients,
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
      settings: { ...DEFAULT_SETTINGS, ...(settingsRow?.value ?? {}) },
    },
  };

  return {
    filename,
    json: JSON.stringify(payload, null, 2),
    payload,
  };
}

export async function restoreFromValidatedBackup(
  payload: BackupPayloadV1,
  dbArg?: IDBPDatabase<FoodTrackerDB>
): Promise<void> {
  const db = dbArg ?? (await getDB());
  const stores = [
    'nutrients',
    'foods',
    'foodNutrients',
    'portions',
    'favorites',
    'savedMeals',
    'savedMealItems',
    'logTransactions',
    'foodLogEntries',
    'entryNutrientSnapshots',
    'dailyLogStatus',
    'settings',
  ] as const;

  const tx = db.transaction([...stores], 'readwrite');
  try {
    for (const storeName of stores) {
      await tx.objectStore(storeName).clear();
    }

    for (const item of payload.data.nutrients) await tx.objectStore('nutrients').put(item);
    for (const item of payload.data.foods) await tx.objectStore('foods').put(item);
    for (const item of payload.data.foodNutrients) await tx.objectStore('foodNutrients').put(item);
    for (const item of payload.data.portions) await tx.objectStore('portions').put(item);
    for (const item of payload.data.favorites) await tx.objectStore('favorites').put(item);
    for (const item of payload.data.savedMeals) await tx.objectStore('savedMeals').put(item);
    for (const item of payload.data.savedMealItems) await tx.objectStore('savedMealItems').put(item);
    for (const item of payload.data.logTransactions) await tx.objectStore('logTransactions').put(item);
    for (const item of payload.data.foodLogEntries) await tx.objectStore('foodLogEntries').put(item);
    for (const item of payload.data.entryNutrientSnapshots) {
      await tx.objectStore('entryNutrientSnapshots').put(item);
    }
    for (const item of payload.data.dailyLogStatus) await tx.objectStore('dailyLogStatus').put(item);
    await tx.objectStore('settings').put({
      key: 'app',
      value: { ...DEFAULT_SETTINGS, ...payload.data.settings, schemaVersion: CURRENT_SCHEMA_VERSION },
    });

    await tx.done;
  } catch (err) {
    tx.abort();
    throw err;
  }
}

export async function recordBackupCompleted(
  filename: string,
  dbArg?: IDBPDatabase<FoodTrackerDB>
): Promise<AppSettings> {
  const db = dbArg ?? (await getDB());
  const row = await db.get('settings', 'app');
  const next: AppSettings = {
    ...DEFAULT_SETTINGS,
    ...(row?.value ?? {}),
    lastBackupAt: new Date().toISOString(),
    lastBackupFilename: filename,
  };
  await db.put('settings', { key: 'app', value: next });
  return next;
}
