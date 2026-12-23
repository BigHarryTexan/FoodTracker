import { useCallback, useEffect, useMemo, useState } from 'react';
import { EntryEditorSheet } from './components/EntryEditorSheet';
import { FoodEditorSheet } from './components/FoodEditorSheet';
import {
  FoodsIcon,
  HistoryIcon,
  PlusIcon,
  ReportsIcon,
  SettingsIcon,
  TodayIcon,
} from './components/Icons';
import { MealEditorSheet } from './components/MealEditorSheet';
import { QuickAddSheet } from './components/QuickAddSheet';
import {
  commitLogTransaction,
  deleteFoodFromLibrary,
  deleteLoggedEntry,
  deleteSavedMeal,
  exportBackupPayload,
  loadAllData,
  loadSampleData,
  recordBackupCompleted,
  removeSampleData,
  reorderFavorites,
  restoreFromValidatedBackup,
  saveFoodWithDetails,
  saveMealWithItems,
  saveSettings,
  setDailyStatus,
  toggleFavorite,
  undoLogTransaction,
  updateLoggedEntry,
  type AppSnapshot,
} from './db/repository';
import { toLocalDateKey } from './domain/dates';
import { buildDailySummary, buildFoodLogEntry, buildUnknownFoodEntry, makeId } from './domain/nutrition';
import type {
  AppSettings,
  BackupPayloadV1,
  EntryNutrientSnapshotRecord,
  EntrySource,
  EntryWithSnapshots,
  FoodLogEntryRecord,
  FoodRecord,
  FoodWithDetails,
  HistoryViewMode,
  PortionRecord,
  SavedMealItemRecord,
  SavedMealRecord,
  SavedMealWithItems,
} from './domain/types';
import { triggerTextDownload } from './utils/download';
import { FoodsView } from './views/FoodsView';
import { HistoryView } from './views/HistoryView';
import { ReportsView } from './views/ReportsView';
import { SettingsView } from './views/SettingsView';
import { TodayView } from './views/TodayView';

type TabId = 'today' | 'history' | 'foods' | 'reports' | 'settings';

const TAB_TITLES: Record<TabId, string> = {
  today: 'Food Tracker',
  history: 'History',
  foods: 'Foods',
  reports: 'Reports',
  settings: 'Settings',
};

interface UndoToastState {
  transactionId: string;
  label: string;
  firstEntryId: string | null;
}

export function App() {
  const [data, setData] = useState<AppSnapshot | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<TabId>('today');
  const [selectedDateKey, setSelectedDateKey] = useState(() => toLocalDateKey(new Date()));
  const [isOffline, setIsOffline] = useState(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  // Sheet states
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<EntryWithSnapshots | null>(null);
  const [foodEditor, setFoodEditor] = useState<{
    open: boolean;
    existing: FoodWithDetails | null;
    initialName: string;
  }>({ open: false, existing: null, initialName: '' });
  const [mealEditor, setMealEditor] = useState<{
    open: boolean;
    existing: SavedMealWithItems | null;
  }>({ open: false, existing: null });

  const [toast, setToast] = useState<UndoToastState | null>(null);

  const refresh = useCallback(async () => {
    try {
      const snap = await loadAllData();
      setData(snap);
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to open local database.');
    }
  }, []);

  useEffect(() => {
    void refresh();
    if (navigator.storage?.persist) {
      void navigator.storage.persist().catch(() => undefined);
    }
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [refresh]);

  // Apply light/dark/system theme attribute to <html>
  useEffect(() => {
    const mode = data?.settings.themeMode ?? 'system';
    document.documentElement.setAttribute('data-theme', mode);
  }, [data?.settings.themeMode]);

  // Auto-dismiss Undo toast after 8 seconds
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 8000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const todaySummary = useMemo(() => {
    if (!data) return null;
    const dayEntries = data.entries.filter((e) => e.entry.dateKey === selectedDateKey);
    const statusRecord =
      data.dailyStatuses.find((s) => s.dateKey === selectedDateKey) ?? null;
    return buildDailySummary(selectedDateKey, dayEntries, statusRecord);
  }, [data, selectedDateKey]);

  const handleUpdateSettings = async (next: AppSettings) => {
    await saveSettings(next);
    await refresh();
  };

  const handleCommitTransaction = async (params: {
    transactionId: string;
    rawInputText: string | null;
    source: EntrySource;
    builtEntries: Array<{
      entry: FoodLogEntryRecord;
      snapshots: EntryNutrientSnapshotRecord[];
    }>;
  }) => {
    const res = await commitLogTransaction(params);
    await refresh();
    if (!res.duplicateIgnored) {
      const count = res.entryIds.length;
      setToast({
        transactionId: params.transactionId,
        label: count === 1 ? `Logged ${params.builtEntries[0].entry.foodNameSnapshot}` : `Logged ${count} items`,
        firstEntryId: res.entryIds[0] ?? null,
      });
    }
  };

  const handleUndo = async () => {
    if (!toast) return;
    await undoLogTransaction(toast.transactionId);
    setToast(null);
    await refresh();
  };

  const handleLogMealDirect = async (mealItem: SavedMealWithItems) => {
    if (!data) return;
    const txId = makeId();
    const consumedAt = new Date().toISOString();
    const effectiveCat = mealItem.meal.defaultMealCategory ?? 'uncategorized';
    const builtEntries: Array<{
      entry: FoodLogEntryRecord;
      snapshots: EntryNutrientSnapshotRecord[];
    }> = [];

    for (const ing of mealItem.items) {
      const foodItem = ing.foodId
        ? data.foods.find((f) => f.food.id === ing.foodId)
        : null;
      if (!foodItem) {
        builtEntries.push(
          buildUnknownFoodEntry({
            transactionId: txId,
            name: ing.fallbackName,
            quantity: ing.quantity,
            unit: ing.unit,
            mealCategory: effectiveCat,
            consumedAt,
            dateKey: selectedDateKey,
            rawInputText: `Saved Meal: ${mealItem.meal.name}`,
          })
        );
      } else {
        builtEntries.push(
          buildFoodLogEntry({
            transactionId: txId,
            food: foodItem.food,
            foodNutrients: foodItem.nutrients,
            portions: foodItem.portions,
            quantity: ing.quantity,
            unit: ing.unit,
            portionId: ing.portionId,
            mealCategory: effectiveCat,
            consumedAt,
            dateKey: selectedDateKey,
            rawInputText: `Saved Meal: ${mealItem.meal.name}`,
            source: 'saved_meal',
          })
        );
      }
    }

    await handleCommitTransaction({
      transactionId: txId,
      rawInputText: `Saved Meal: ${mealItem.meal.name}`,
      source: 'saved_meal',
      builtEntries,
    });
    setActiveTab('today');
  };

  const handleSaveFood = async (
    food: FoodRecord,
    nutrients: Record<string, number | null>,
    portions: PortionRecord[]
  ) => {
    await saveFoodWithDetails(food, nutrients, portions);
    await refresh();
  };

  const handleDeleteFood = async (foodId: string) => {
    await deleteFoodFromLibrary(foodId);
    await refresh();
  };

  const handleToggleFavorite = async (foodItem: FoodWithDetails) => {
    const defaultPortion = foodItem.portions[0] ?? null;
    await toggleFavorite(
      foodItem.food.id,
      defaultPortion?.quantity ?? foodItem.food.servingSize,
      defaultPortion?.unit ?? foodItem.food.servingUnit,
      defaultPortion?.id ?? null
    );
    await refresh();
  };

  const handleReorderFavorites = async (orderedFavIds: string[]) => {
    await reorderFavorites(orderedFavIds);
    await refresh();
  };

  const handleSaveMeal = async (meal: SavedMealRecord, items: SavedMealItemRecord[]) => {
    await saveMealWithItems(meal, items);
    await refresh();
  };

  const handleDeleteMeal = async (mealId: string) => {
    await deleteSavedMeal(mealId);
    await refresh();
  };

  const handleCreateBackup = async () => {
    const { filename, json } = await exportBackupPayload();
    triggerTextDownload(json, filename, 'application/json');
    await recordBackupCompleted(filename);
    await refresh();
    return filename;
  };

  const handleRestoreBackup = async (payload: BackupPayloadV1) => {
    await restoreFromValidatedBackup(payload);
    await refresh();
  };

  const handleSelectDay = (dateKey: string) => {
    setSelectedDateKey(dateKey);
    setActiveTab('today');
  };

  const handleToggleViewMode = async (mode: HistoryViewMode) => {
    if (!data) return;
    await handleUpdateSettings({ ...data.settings, defaultHistoryView: mode });
  };

  if (loadError) {
    return (
      <div className="app-shell">
        <main className="app-main">
          <div className="callout callout-danger">
            <strong>Unable to open local storage</strong>
            <div>{loadError}</div>
          </div>
        </main>
      </div>
    );
  }

  if (!data || !todaySummary) {
    return (
      <div className="app-shell">
        <main className="app-main">
          <p className="muted" style={{ textAlign: 'center', marginTop: '3rem' }}>
            Loading Food Tracker…
          </p>
        </main>
      </div>
    );
  }

  return (
    <div className="app-shell">
      {isOffline && (
        <div className="offline-banner" role="status">
          Offline mode — entries and searches continue saving locally.
        </div>
      )}

      <header className="app-header">
        <div className="app-header-inner">
          <div>
            <h1 className="app-title">{TAB_TITLES[activeTab]}</h1>
          </div>
          {data.hasSampleData && (
            <span className="badge badge-warning">Sample Data</span>
          )}
        </div>
      </header>

      <main className="app-main">
        {activeTab === 'today' && (
          <TodayView
            dateKey={selectedDateKey}
            onChangeDate={setSelectedDateKey}
            summary={todaySummary}
            nutritionExpanded={data.settings.nutritionExpanded}
            onToggleNutritionExpanded={() =>
              void handleUpdateSettings({
                ...data.settings,
                nutritionExpanded: !data.settings.nutritionExpanded,
              })
            }
            viewMode={data.settings.defaultHistoryView}
            onToggleViewMode={(mode) => void handleToggleViewMode(mode)}
            onToggleDayStatus={async (status) => {
              await setDailyStatus(selectedDateKey, status);
              await refresh();
            }}
            onEditEntry={(item) => setEditingEntry(item)}
            onOpenQuickAdd={() => setQuickAddOpen(true)}
          />
        )}

        {activeTab === 'history' && (
          <HistoryView
            entries={data.entries}
            dailyStatuses={data.dailyStatuses}
            viewMode={data.settings.defaultHistoryView}
            onToggleViewMode={(mode) => void handleToggleViewMode(mode)}
            onSelectDay={handleSelectDay}
            onEditEntry={(item) => setEditingEntry(item)}
          />
        )}

        {activeTab === 'foods' && (
          <FoodsView
            foods={data.foods}
            savedMeals={data.savedMeals}
            onAddFood={() =>
              setFoodEditor({ open: true, existing: null, initialName: '' })
            }
            onEditFood={(f) =>
              setFoodEditor({ open: true, existing: f, initialName: '' })
            }
            onToggleFavorite={(f) => void handleToggleFavorite(f)}
            onReorderFavorites={(ids) => void handleReorderFavorites(ids)}
            onAddMeal={() => setMealEditor({ open: true, existing: null })}
            onEditMeal={(m) => setMealEditor({ open: true, existing: m })}
            onLogMeal={(m) => void handleLogMealDirect(m)}
          />
        )}

        {activeTab === 'reports' && (
          <ReportsView
            entries={data.entries}
            dailyStatuses={data.dailyStatuses}
            weekStartsOn={data.settings.weekStartsOn}
            onGoToExport={() => setActiveTab('settings')}
            onSelectDay={handleSelectDay}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            settings={data.settings}
            entries={data.entries}
            hasSampleData={data.hasSampleData}
            onUpdateSettings={handleUpdateSettings}
            onCreateBackup={handleCreateBackup}
            onRestoreBackup={handleRestoreBackup}
            onLoadSampleData={async () => {
              await loadSampleData();
              await refresh();
            }}
            onRemoveSampleData={async () => {
              await removeSampleData();
              await refresh();
            }}
          />
        )}
      </main>

      {/* Prominent persistent Quick Add action (UI-002, UI-003) */}
      <button
        type="button"
        className="fab"
        onClick={() => setQuickAddOpen(true)}
        aria-label="Quick Add Food"
      >
        <PlusIcon />
        <span>Quick Add</span>
      </button>

      {/* Undo / Edit Toast (FR-012) */}
      {toast && (
        <div className="toast" role="status" aria-live="polite">
          <span>{toast.label}</span>
          <div className="toast-actions">
            {toast.firstEntryId && (
              <button
                type="button"
                className="toast-btn"
                onClick={() => {
                  const found = data.entries.find((e) => e.entry.id === toast.firstEntryId);
                  if (found) setEditingEntry(found);
                  setToast(null);
                }}
              >
                Edit
              </button>
            )}
            <button type="button" className="toast-btn" onClick={() => void handleUndo()}>
              Undo
            </button>
          </div>
        </div>
      )}

      {/* Bottom Primary Navigation (UI-003) */}
      <nav className="bottom-nav" aria-label="Primary navigation">
        <div className="bottom-nav-inner">
          <button
            type="button"
            className="nav-item"
            aria-current={activeTab === 'today' ? 'page' : undefined}
            onClick={() => setActiveTab('today')}
          >
            <TodayIcon />
            <span>Today</span>
          </button>
          <button
            type="button"
            className="nav-item"
            aria-current={activeTab === 'history' ? 'page' : undefined}
            onClick={() => setActiveTab('history')}
          >
            <HistoryIcon />
            <span>History</span>
          </button>
          <button
            type="button"
            className="nav-item"
            aria-current={activeTab === 'foods' ? 'page' : undefined}
            onClick={() => setActiveTab('foods')}
          >
            <FoodsIcon />
            <span>Foods</span>
          </button>
          <button
            type="button"
            className="nav-item"
            aria-current={activeTab === 'reports' ? 'page' : undefined}
            onClick={() => setActiveTab('reports')}
          >
            <ReportsIcon />
            <span>Reports</span>
          </button>
          <button
            type="button"
            className="nav-item"
            aria-current={activeTab === 'settings' ? 'page' : undefined}
            onClick={() => setActiveTab('settings')}
          >
            <SettingsIcon />
            <span>Settings</span>
          </button>
        </div>
      </nav>

      {/* Sheets */}
      {quickAddOpen && (
        <QuickAddSheet
          dateKey={selectedDateKey}
          foods={data.foods}
          savedMeals={data.savedMeals}
          entries={data.entries}
          onCommitTransaction={handleCommitTransaction}
          onCreateManualFood={(initialName) =>
            setFoodEditor({ open: true, existing: null, initialName })
          }
          onClose={() => setQuickAddOpen(false)}
        />
      )}

      {editingEntry && (
        <EntryEditorSheet
          item={editingEntry}
          onSave={async (entry, snapshots) => {
            await updateLoggedEntry(entry, snapshots);
            await refresh();
          }}
          onDelete={async (entryId) => {
            await deleteLoggedEntry(entryId);
            await refresh();
          }}
          onClose={() => setEditingEntry(null)}
        />
      )}

      {foodEditor.open && (
        <FoodEditorSheet
          existing={foodEditor.existing}
          initialName={foodEditor.initialName}
          onSave={handleSaveFood}
          onDelete={handleDeleteFood}
          onClose={() => setFoodEditor({ open: false, existing: null, initialName: '' })}
        />
      )}

      {mealEditor.open && (
        <MealEditorSheet
          existing={mealEditor.existing}
          foods={data.foods}
          onSave={handleSaveMeal}
          onDelete={handleDeleteMeal}
          onClose={() => setMealEditor({ open: false, existing: null })}
        />
      )}
    </div>
  );
}
export default App;
