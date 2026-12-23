/* JSON Backup Generation & Strict Validation (FR-019, FR-020, AT-008, AT-009) */

import { formatBackupTimestamp } from './dates';
import type { BackupPayloadV1 } from './types';

export const BACKUP_FORMAT_VERSION = 1;
export const CURRENT_SCHEMA_VERSION = 1;

export function buildBackupFilename(date: Date = new Date()): string {
  return `FoodTracker_Backup_${formatBackupTimestamp(date)}.json`;
}

export interface BackupValidationSummary {
  valid: boolean;
  errors: string[];
  payload?: BackupPayloadV1;
  preview?: {
    exportedLocalTimestamp: string;
    schemaVersion: number;
    backupFormatVersion: number;
    foodCount: number;
    savedMealCount: number;
    favoriteCount: number;
    entryCount: number;
    snapshotCount: number;
    portionCount: number;
    dailyStatusCount: number;
  };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isString(value: unknown): value is string {
  return typeof value === 'string';
}

function isNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function validateBackupJson(rawText: string): BackupValidationSummary {
  const errors: string[] = [];
  let parsed: unknown;

  try {
    parsed = JSON.parse(rawText);
  } catch (err) {
    return {
      valid: false,
      errors: [`Invalid JSON file: ${err instanceof Error ? err.message : 'parse error'}.`],
    };
  }

  if (!isObject(parsed)) {
    return { valid: false, errors: ['Backup root must be a JSON object.'] };
  }

  if (parsed.backupFormatVersion !== BACKUP_FORMAT_VERSION) {
    errors.push(
      `Unsupported backup format version: ${String(parsed.backupFormatVersion)}. Expected ${BACKUP_FORMAT_VERSION}.`
    );
  }

  if (!isNumber(parsed.schemaVersion) || parsed.schemaVersion < 1 || parsed.schemaVersion > CURRENT_SCHEMA_VERSION) {
    errors.push(
      `Incompatible database schema version: ${String(parsed.schemaVersion)}. Supported: 1..${CURRENT_SCHEMA_VERSION}.`
    );
  }

  if (!isObject(parsed.data)) {
    return { valid: false, errors: [...errors, 'Missing backup "data" section.'] };
  }

  const d = parsed.data;
  const requiredArrays = [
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
  ] as const;

  for (const key of requiredArrays) {
    if (!Array.isArray(d[key])) {
      errors.push(`Missing or invalid "${key}" array.`);
    }
  }

  if (!isObject(d.settings)) {
    errors.push('Missing or invalid "settings" object.');
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  const payload = parsed as unknown as BackupPayloadV1;

  // Validate IDs and referential integrity
  const nutrientIds = new Set<string>();
  for (const n of payload.data.nutrients) {
    if (!isObject(n) || !isString(n.id) || !n.id) {
      errors.push('Encountered a nutrient record without a valid ID.');
      break;
    }
    if (nutrientIds.has(n.id)) errors.push(`Duplicate nutrient ID: ${n.id}`);
    nutrientIds.add(n.id);
  }

  const foodIds = new Set<string>();
  for (const f of payload.data.foods) {
    if (!isObject(f) || !isString(f.id) || !f.id || !isString(f.name)) {
      errors.push('Encountered a food record missing required id/name.');
      break;
    }
    if (foodIds.has(f.id)) errors.push(`Duplicate food ID: ${f.id}`);
    foodIds.add(f.id);
  }

  for (const fn of payload.data.foodNutrients) {
    if (!isObject(fn) || !isString(fn.foodId) || !isString(fn.nutrientId) || !isNumber(fn.amount)) {
      errors.push('Encountered an invalid food nutrient record.');
      break;
    }
    if (!foodIds.has(fn.foodId)) {
      errors.push(`Food nutrient references missing food ID: ${fn.foodId}`);
      break;
    }
  }

  const portionIds = new Set<string>();
  for (const p of payload.data.portions) {
    if (!isObject(p) || !isString(p.id) || !isString(p.foodId)) {
      errors.push('Encountered an invalid portion record.');
      break;
    }
    if (!foodIds.has(p.foodId)) {
      errors.push(`Portion "${p.id}" references missing food ID: ${p.foodId}`);
      break;
    }
    if (portionIds.has(p.id)) errors.push(`Duplicate portion ID: ${p.id}`);
    portionIds.add(p.id);
  }

  for (const fav of payload.data.favorites) {
    if (!isObject(fav) || !isString(fav.id) || !isString(fav.foodId)) {
      errors.push('Encountered an invalid favorite record.');
      break;
    }
    if (!foodIds.has(fav.foodId)) {
      errors.push(`Favorite "${fav.id}" references missing food ID: ${fav.foodId}`);
      break;
    }
  }

  const mealIds = new Set<string>();
  for (const m of payload.data.savedMeals) {
    if (!isObject(m) || !isString(m.id) || !isString(m.name)) {
      errors.push('Encountered an invalid saved meal record.');
      break;
    }
    if (mealIds.has(m.id)) errors.push(`Duplicate saved meal ID: ${m.id}`);
    mealIds.add(m.id);
  }

  for (const mi of payload.data.savedMealItems) {
    if (!isObject(mi) || !isString(mi.id) || !isString(mi.savedMealId)) {
      errors.push('Encountered an invalid saved meal item record.');
      break;
    }
    if (!mealIds.has(mi.savedMealId)) {
      errors.push(`Saved meal item "${mi.id}" references missing saved meal ID: ${mi.savedMealId}`);
      break;
    }
  }

  const entryIds = new Set<string>();
  for (const e of payload.data.foodLogEntries) {
    if (!isObject(e) || !isString(e.id) || !isString(e.dateKey) || !isString(e.consumedAt) || !isString(e.foodNameSnapshot)) {
      errors.push('Encountered an invalid food log entry record.');
      break;
    }
    if (entryIds.has(e.id)) errors.push(`Duplicate food log entry ID: ${e.id}`);
    entryIds.add(e.id);
  }

  for (const snap of payload.data.entryNutrientSnapshots) {
    if (!isObject(snap) || !isString(snap.entryId) || !isString(snap.nutrientId) || !isNumber(snap.amount)) {
      errors.push('Encountered an invalid entry nutrient snapshot.');
      break;
    }
    if (!entryIds.has(snap.entryId)) {
      errors.push(`Snapshot references missing log entry ID: ${snap.entryId}`);
      break;
    }
  }

  const txIds = new Set<string>();
  for (const tx of payload.data.logTransactions) {
    if (!isObject(tx) || !isString(tx.id)) {
      errors.push('Encountered an invalid log transaction record.');
      break;
    }
    if (txIds.has(tx.id)) errors.push(`Duplicate transaction ID: ${tx.id}`);
    txIds.add(tx.id);
  }

  if (errors.length > 0) {
    return { valid: false, errors: errors.slice(0, 12) };
  }

  return {
    valid: true,
    errors: [],
    payload,
    preview: {
      exportedLocalTimestamp: isString(payload.exportedLocalTimestamp)
        ? payload.exportedLocalTimestamp
        : payload.exportedAt,
      schemaVersion: payload.schemaVersion,
      backupFormatVersion: payload.backupFormatVersion,
      foodCount: payload.data.foods.length,
      savedMealCount: payload.data.savedMeals.length,
      favoriteCount: payload.data.favorites.length,
      entryCount: payload.data.foodLogEntries.length,
      snapshotCount: payload.data.entryNutrientSnapshots.length,
      portionCount: payload.data.portions.length,
      dailyStatusCount: payload.data.dailyLogStatus.length,
    },
  };
}
