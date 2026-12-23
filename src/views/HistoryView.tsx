import { useMemo, useState } from 'react';
import { formatDisplayDate, formatDisplayTime } from '../domain/dates';
import { formatNutrientValue } from '../domain/nutrients';
import { buildDailySummary } from '../domain/nutrition';
import type {
  DailyLogStatusRecord,
  EntryWithSnapshots,
  HistoryViewMode,
  MealCategory,
} from '../domain/types';

interface HistoryViewProps {
  entries: EntryWithSnapshots[];
  dailyStatuses: DailyLogStatusRecord[];
  viewMode: HistoryViewMode;
  onToggleViewMode: (mode: HistoryViewMode) => void;
  onSelectDay: (dateKey: string) => void;
  onEditEntry: (item: EntryWithSnapshots) => void;
}

const MEAL_ORDER: MealCategory[] = ['breakfast', 'lunch', 'dinner', 'snack', 'uncategorized'];
const MEAL_LABELS: Record<MealCategory, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  snack: 'Snack',
  uncategorized: 'Uncategorized',
};

export function HistoryView({
  entries,
  dailyStatuses,
  viewMode,
  onToggleViewMode,
  onSelectDay,
  onEditEntry,
}: HistoryViewProps) {
  const [search, setSearch] = useState('');

  const statusMap = useMemo(
    () => new Map(dailyStatuses.map((s) => [s.dateKey, s])),
    [dailyStatuses]
  );

  const groupedDays = useMemo(() => {
    const q = search.trim().toLowerCase();
    const byDay = new Map<string, EntryWithSnapshots[]>();
    for (const item of entries) {
      if (item.entry.isArchived) continue;
      if (
        q &&
        !item.entry.foodNameSnapshot.toLowerCase().includes(q) &&
        !item.entry.brandSnapshot.toLowerCase().includes(q) &&
        !(item.entry.rawInputText ?? '').toLowerCase().includes(q)
      ) {
        continue;
      }
      const list = byDay.get(item.entry.dateKey) ?? [];
      list.push(item);
      byDay.set(item.entry.dateKey, list);
    }

    const keys = [...byDay.keys()].sort((a, b) => b.localeCompare(a));
    return keys.map((dk) => buildDailySummary(dk, byDay.get(dk)!, statusMap.get(dk) ?? null));
  }, [entries, statusMap, search]);

  return (
    <div>
      <div className="field">
        <label htmlFor="history-search" className="sr-only">
          Search food history
        </label>
        <input
          id="history-search"
          className="input"
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search logged foods, brands, or notes…"
        />
      </div>

      <div className="tabs" role="tablist" aria-label="History display mode">
        <button
          type="button"
          role="tab"
          aria-selected={viewMode === 'chronological'}
          className="tab-btn"
          onClick={() => onToggleViewMode('chronological')}
        >
          Chronological
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={viewMode === 'grouped'}
          className="tab-btn"
          onClick={() => onToggleViewMode('grouped')}
        >
          Grouped by Meal
        </button>
      </div>

      {groupedDays.length === 0 ? (
        <div className="empty-state">
          <p><strong>No matching history yet.</strong></p>
          <p className="small">
            Your logged food entries are retained indefinitely unless you delete them.
          </p>
        </div>
      ) : (
        groupedDays.map((day) => (
          <section className="section" key={day.dateKey}>
            <div className="section-header">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ paddingLeft: 0, fontWeight: 700, color: 'var(--color-text)' }}
                onClick={() => onSelectDay(day.dateKey)}
              >
                {formatDisplayDate(day.dateKey)}
              </button>
              <div className="flex-row">
                <span className="small" style={{ fontWeight: 600 }}>
                  {day.nutrients.calories?.sum != null
                    ? `${formatNutrientValue(day.nutrients.calories.sum, 0)} kcal`
                    : '—'}
                </span>
                <span
                  className={`badge ${day.status === 'complete' ? 'badge-complete' : 'badge-partial'}`}
                >
                  {day.status === 'complete' ? '✓ Complete' : '◐ Partial'}
                </span>
              </div>
            </div>

            {viewMode === 'chronological' ? (
              <ul className="list">
                {day.entries.map((item) => (
                  <li className="list-row" key={item.entry.id}>
                    <button
                      type="button"
                      className="list-row-btn"
                      onClick={() => onEditEntry(item)}
                    >
                      <div className="row-main">
                        <div className="row-title">{item.entry.foodNameSnapshot}</div>
                        <div className="row-meta">
                          <span>
                            {item.entry.consumedQuantity} {item.entry.consumedUnit}
                          </span>
                          <span>{formatDisplayTime(item.entry.consumedAt)}</span>
                          {item.entry.completenessStatus !== 'complete' && (
                            <span className="badge badge-warning">! Incomplete</span>
                          )}
                        </div>
                      </div>
                      <div className="row-value">
                        {item.nutrients.calories
                          ? formatNutrientValue(item.nutrients.calories.amount, 0)
                          : '—'}
                        <span className="row-subvalue">kcal</span>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              MEAL_ORDER.map((cat) => {
                const items = day.entries.filter((e) => e.entry.mealCategory === cat);
                if (items.length === 0) return null;
                return (
                  <div key={cat} style={{ marginBottom: '0.5rem' }}>
                    <div className="small muted" style={{ fontWeight: 600 }}>
                      {MEAL_LABELS[cat]}
                    </div>
                    <ul className="list">
                      {items.map((item) => (
                        <li className="list-row" key={item.entry.id}>
                          <button
                            type="button"
                            className="list-row-btn"
                            onClick={() => onEditEntry(item)}
                          >
                            <div className="row-main">
                              <div className="row-title">{item.entry.foodNameSnapshot}</div>
                              <div className="row-meta">
                                <span>
                                  {item.entry.consumedQuantity} {item.entry.consumedUnit}
                                </span>
                                <span>{formatDisplayTime(item.entry.consumedAt)}</span>
                              </div>
                            </div>
                            <div className="row-value">
                              {item.nutrients.calories
                                ? formatNutrientValue(item.nutrients.calories.amount, 0)
                                : '—'}
                              <span className="row-subvalue">kcal</span>
                            </div>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })
            )}
          </section>
        ))
      )}
    </div>
  );
}
