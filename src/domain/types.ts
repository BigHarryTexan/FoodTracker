/* Core Domain Types — Normalized Local-First Model (SPEC.md Section 17) */

export type VerificationStatus = 'verified' | 'unverified' | 'estimated';

export type DataSource = 'manual' | 'label' | 'user_estimate' | 'sample' | 'other';

export type MealCategory = 'breakfast' | 'lunch' | 'dinner' | 'snack' | 'uncategorized';

export type DailyStatusValue = 'unlogged' | 'partial' | 'complete';

export type ConversionStatus = 'exact' | 'custom' | 'direct_serving' | 'unconverted';

export type EntryCompleteness =
  | 'complete'
  | 'partial'
  | 'missing_nutrition'
  | 'unconverted';

export type ThemeMode = 'system' | 'light' | 'dark';

export type HistoryViewMode = 'chronological' | 'grouped';

export type EntrySource =
  | 'text_parse'
  | 'quick_pick'
  | 'favorite'
  | 'saved_meal'
  | 'manual'
  | 'sample';

export type NutrientUnit = 'kcal' | 'g' | 'mg' | 'mcg' | 'IU';

export interface NutrientDefinition {
  id: string;
  name: string;
  shortName: string;
  unit: NutrientUnit;
  isPrimary: boolean;
  displayOrder: number;
  decimals: number;
}

export interface FoodRecord {
  id: string;
  name: string;
  nameLower: string;
  brand: string;
  brandLower: string;
  description: string;
  aliases: string[];
  servingSize: number;
  servingUnit: string;
  servingWeightGrams: number | null;
  servingVolumeMl: number | null;
  dataSource: DataSource;
  verificationStatus: VerificationStatus;
  isSample?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface FoodNutrientRecord {
  foodId: string;
  nutrientId: string;
  amount: number;
}

export type PortionSource = 'user_defined' | 'label' | 'standard';

export interface PortionRecord {
  id: string;
  foodId: string;
  label: string;
  quantity: number;
  unit: string;
  equivalentAmount: number | null;
  equivalentUnit: string | null;
  source: PortionSource;
  isApproximate: boolean;
  createdAt: string;
}

export interface FavoriteRecord {
  id: string;
  foodId: string;
  defaultQuantity: number;
  defaultUnit: string;
  defaultPortionId: string | null;
  sortOrder: number;
  createdAt: string;
}

export interface SavedMealRecord {
  id: string;
  name: string;
  nameLower: string;
  description: string;
  defaultMealCategory: MealCategory | null;
  isSample?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SavedMealItemRecord {
  id: string;
  savedMealId: string;
  foodId: string | null;
  fallbackName: string;
  quantity: number;
  unit: string;
  portionId: string | null;
  sortOrder: number;
}

export interface LogTransactionRecord {
  id: string;
  rawInputText: string | null;
  source: EntrySource;
  entryIds: string[];
  isSample?: boolean;
  createdAt: string;
  undoneAt: string | null;
}

export interface FoodLogEntryRecord {
  id: string;
  transactionId: string;
  foodId: string | null;
  foodNameSnapshot: string;
  brandSnapshot: string;
  rawInputText: string | null;
  consumedQuantity: number;
  consumedUnit: string;
  isApproximate: boolean;
  normalizedAmount: number | null;
  normalizedUnit: string | null;
  conversionStatus: ConversionStatus;
  scaleFactor: number | null;
  dataSourceSnapshot: DataSource;
  verificationStatusSnapshot: VerificationStatus;
  completenessStatus: EntryCompleteness;
  missingNutrientIds: string[];
  mealCategory: MealCategory;
  consumedAt: string; // ISO-8601 timestamp
  dateKey: string; // YYYY-MM-DD in local device timezone
  isArchived: boolean; // Schema field for V1.1 forward-compatibility & FR-016 CSV
  isSample?: boolean;
  editedAt: string | null;
  createdAt: string;
}

export interface EntryNutrientSnapshotRecord {
  entryId: string;
  nutrientId: string;
  amount: number;
  unit: string;
  isEstimated: boolean;
}

export interface DailyLogStatusRecord {
  dateKey: string;
  status: 'partial' | 'complete';
  completedAt: string | null;
  updatedAt: string;
}

export interface AppSettings {
  schemaVersion: number;
  themeMode: ThemeMode;
  nutritionExpanded: boolean;
  weekStartsOn: 0 | 1; // 0 = Sunday (approved default), 1 = Monday
  defaultHistoryView: HistoryViewMode;
  lastBackupAt: string | null;
  lastBackupFilename: string | null;
  backupFormatVersion: number;
}

/* Hydrated / View Helper Types */

export interface FoodWithDetails {
  food: FoodRecord;
  nutrients: Record<string, number>;
  portions: PortionRecord[];
  favorite: FavoriteRecord | null;
}

export interface EntryWithSnapshots {
  entry: FoodLogEntryRecord;
  nutrients: Record<string, EntryNutrientSnapshotRecord>;
}

export interface SavedMealWithItems {
  meal: SavedMealRecord;
  items: SavedMealItemRecord[];
}

export interface NutrientAggregate {
  nutrientId: string;
  sum: number | null; // null if zero entries have known value
  knownEntryCount: number;
  missingEntryCount: number;
  totalEntryCount: number;
  isComplete: boolean;
}

export interface DailySummary {
  dateKey: string;
  status: DailyStatusValue;
  entries: EntryWithSnapshots[];
  nutrients: Record<string, NutrientAggregate>;
  hasIncompleteEntries: boolean;
}

export interface PeriodAverageNutrient {
  nutrientId: string;
  totalKnownSum: number | null;
  avgCompleteDays: number | null;
  completeDaysWithNutrient: number;
  totalCompleteDays: number;
  avgPartialDays: number | null;
  partialDaysWithNutrient: number;
  totalPartialDays: number;
  hasMissingData: boolean;
}

export interface PeriodSummary {
  startDateKey: string;
  endDateKey: string;
  label: string;
  totalDaysInRange: number;
  loggedDayCount: number;
  completeDayCount: number;
  partialDayCount: number;
  unloggedDayCount: number;
  days: DailySummary[];
  nutrients: Record<string, PeriodAverageNutrient>;
}

/* Backup Schema */

export interface BackupPayloadV1 {
  app: 'Personal Food & Nutrition Tracker';
  backupFormatVersion: 1;
  schemaVersion: number;
  exportedAt: string;
  exportedLocalTimestamp: string;
  data: {
    nutrients: NutrientDefinition[];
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
    settings: AppSettings;
  };
}
