/* IndexedDB Schema, Versioning & Migrations (FR-017, Section 17) */

import { openDB, type DBSchema, type IDBPDatabase, type IDBPTransaction, type StoreNames } from 'idb';
import { CURRENT_SCHEMA_VERSION, BACKUP_FORMAT_VERSION } from '../domain/backup';
import { DEFAULT_NUTRIENTS } from '../domain/nutrients';
import type {
  AppSettings,
  DailyLogStatusRecord,
  EntryNutrientSnapshotRecord,
  FavoriteRecord,
  FoodLogEntryRecord,
  FoodNutrientRecord,
  FoodRecord,
  LogTransactionRecord,
  NutrientDefinition,
  PortionRecord,
  SavedMealItemRecord,
  SavedMealRecord,
} from '../domain/types';

export const DB_NAME = 'food-tracker-pwa-db';
export const DB_VERSION = CURRENT_SCHEMA_VERSION;

export const DEFAULT_SETTINGS: AppSettings = {
  schemaVersion: CURRENT_SCHEMA_VERSION,
  themeMode: 'system',
  nutritionExpanded: false,
  weekStartsOn: 0, // Sunday
  defaultHistoryView: 'chronological',
  lastBackupAt: null,
  lastBackupFilename: null,
  backupFormatVersion: BACKUP_FORMAT_VERSION,
};

export interface FoodTrackerDB extends DBSchema {
  nutrients: {
    key: string;
    value: NutrientDefinition;
    indexes: { displayOrder: number };
  };
  foods: {
    key: string;
    value: FoodRecord;
    indexes: { nameLower: string; brandLower: string; verificationStatus: string; updatedAt: string };
  };
  foodNutrients: {
    key: [string, string];
    value: FoodNutrientRecord;
    indexes: { foodId: string; nutrientId: string };
  };
  portions: {
    key: string;
    value: PortionRecord;
    indexes: { foodId: string };
  };
  favorites: {
    key: string;
    value: FavoriteRecord;
    indexes: { foodId: string; sortOrder: number };
  };
  savedMeals: {
    key: string;
    value: SavedMealRecord;
    indexes: { nameLower: string };
  };
  savedMealItems: {
    key: string;
    value: SavedMealItemRecord;
    indexes: { savedMealId: string; foodId: string };
  };
  logTransactions: {
    key: string;
    value: LogTransactionRecord;
    indexes: { createdAt: string };
  };
  foodLogEntries: {
    key: string;
    value: FoodLogEntryRecord;
    indexes: {
      dateKey: string;
      consumedAt: string;
      transactionId: string;
      foodId: string;
      mealCategory: string;
    };
  };
  entryNutrientSnapshots: {
    key: [string, string];
    value: EntryNutrientSnapshotRecord;
    indexes: { entryId: string; nutrientId: string };
  };
  dailyLogStatus: {
    key: string;
    value: DailyLogStatusRecord;
    indexes: { status: string };
  };
  settings: {
    key: string;
    value: { key: string; value: AppSettings };
  };
}

let dbPromise: Promise<IDBPDatabase<FoodTrackerDB>> | null = null;

export function runSchemaMigrations(
  db: IDBPDatabase<FoodTrackerDB>,
  oldVersion: number,
  _newVersion: number | null,
  tx: IDBPTransaction<FoodTrackerDB, ArrayLike<StoreNames<FoodTrackerDB>>, 'versionchange'>
): void {
  if (oldVersion < 1) {
    const nutrientsStore = db.createObjectStore('nutrients', { keyPath: 'id' });
    nutrientsStore.createIndex('displayOrder', 'displayOrder');

    const foodsStore = db.createObjectStore('foods', { keyPath: 'id' });
    foodsStore.createIndex('nameLower', 'nameLower');
    foodsStore.createIndex('brandLower', 'brandLower');
    foodsStore.createIndex('verificationStatus', 'verificationStatus');
    foodsStore.createIndex('updatedAt', 'updatedAt');

    const foodNutrientsStore = db.createObjectStore('foodNutrients', {
      keyPath: ['foodId', 'nutrientId'],
    });
    foodNutrientsStore.createIndex('foodId', 'foodId');
    foodNutrientsStore.createIndex('nutrientId', 'nutrientId');

    const portionsStore = db.createObjectStore('portions', { keyPath: 'id' });
    portionsStore.createIndex('foodId', 'foodId');

    const favoritesStore = db.createObjectStore('favorites', { keyPath: 'id' });
    favoritesStore.createIndex('foodId', 'foodId');
    favoritesStore.createIndex('sortOrder', 'sortOrder');

    const mealsStore = db.createObjectStore('savedMeals', { keyPath: 'id' });
    mealsStore.createIndex('nameLower', 'nameLower');

    const mealItemsStore = db.createObjectStore('savedMealItems', { keyPath: 'id' });
    mealItemsStore.createIndex('savedMealId', 'savedMealId');
    mealItemsStore.createIndex('foodId', 'foodId');

    const txStore = db.createObjectStore('logTransactions', { keyPath: 'id' });
    txStore.createIndex('createdAt', 'createdAt');

    const entriesStore = db.createObjectStore('foodLogEntries', { keyPath: 'id' });
    entriesStore.createIndex('dateKey', 'dateKey');
    entriesStore.createIndex('consumedAt', 'consumedAt');
    entriesStore.createIndex('transactionId', 'transactionId');
    entriesStore.createIndex('foodId', 'foodId');
    entriesStore.createIndex('mealCategory', 'mealCategory');

    const snapStore = db.createObjectStore('entryNutrientSnapshots', {
      keyPath: ['entryId', 'nutrientId'],
    });
    snapStore.createIndex('entryId', 'entryId');
    snapStore.createIndex('nutrientId', 'nutrientId');

    const statusStore = db.createObjectStore('dailyLogStatus', { keyPath: 'dateKey' });
    statusStore.createIndex('status', 'status');

    db.createObjectStore('settings', { keyPath: 'key' });

    // Seed nutrient *definitions* only (no food records — library starts empty!)
    for (const def of DEFAULT_NUTRIENTS) {
      tx.objectStore('nutrients').put(def);
    }
    tx.objectStore('settings').put({ key: 'app', value: { ...DEFAULT_SETTINGS } });
  }
}

export async function openFoodTrackerDB(name: string = DB_NAME): Promise<IDBPDatabase<FoodTrackerDB>> {
  return openDB<FoodTrackerDB>(name, DB_VERSION, {
    upgrade(db, oldVersion, newVersion, tx) {
      runSchemaMigrations(db, oldVersion, newVersion, tx);
    },
  });
}

export function getDB(): Promise<IDBPDatabase<FoodTrackerDB>> {
  if (!dbPromise) {
    dbPromise = openFoodTrackerDB();
  }
  return dbPromise;
}

export function resetDBPromise(): void {
  dbPromise = null;
}
