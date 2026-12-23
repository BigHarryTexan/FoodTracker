import { addDays, formatDisplayDate, formatDisplayTime, toLocalDateKey } from '../domain/dates';
import { DEFAULT_NUTRIENTS, formatNutrientValue } from '../domain/nutrients';
import type {
  DailySummary,
  EntryWithSnapshots,
  HistoryViewMode,
  MealCategory,
} from '../domain/types';

interface TodayViewProps {
  dateKey: string;
  onChangeDate: (dateKey: string) => void;
  summary: DailySummary;
  nutritionExpanded: boolean;
  onToggleNutritionExpanded: () => void;
  viewMode: HistoryViewMode;
  onToggleViewMode: (mode: HistoryViewMode) => void;
  onToggleDayStatus: (status: 'partial' | 'complete') => void;
  onEditEntry: (item: EntryWithSnapshots) => void;
  onOpenQuickAdd: () => void;
}

const MEAL_ORDER: MealCategory[] = ['breakfast', 'lunch', 'dinner', 'snack', 'uncategorized'];
const MEAL_LABELS: Record<MealCategory, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  snack: 'Snack',
  uncategorized: 'Uncategorized',
};

export function TodayView({
  dateKey,
  onChangeDate,
  summary,
  nutritionExpanded,
  onToggleNutritionExpanded,
  viewMode,
  onToggleViewMode,
  onToggleDayStatus,
  onEditEntry,
  onOpenQuickAdd,
}: TodayViewProps) {
  const todayKey = toLocalDateKey(new Date());
  const calAgg = summary.nutrients.calories;
  const primaryDefs = DEFAULT_NUTRIENTS.filter((d) => d.isPrimary);
  const extraDefsWithData = DEFAULT_NUTRIENTS.filter(
    (d) => !d.isPrimary && summary.nutrients[d.id]?.sum !== null && summary.nutrients[d.id]?.sum !== undefined
  );

  const renderEntryRow = (item: EntryWithSnapshots) => {
    const { entry, nutrients } = item;
    const cal = nutrients.calories?.amount;
    const isIncomplete = entry.completenessStatus !== 'complete';
    return (
      <li className="list-row" key={entry.id}>
        <button
          type="button"
          className="list-row-btn"
          onClick={() => onEditEntry(item)}
        >
          <div className="row-main">
            <div className="row-title">
              {entry.foodNameSnapshot}
              {entry.brandSnapshot ? (
                <span className="muted small"> · {entry.brandSnapshot}</span>
              ) : null}
            </div>
            <div className="row-meta">
              <span>
                {entry.isApproximate ? '~' : ''}
                {entry.consumedQuantity} {entry.consumedUnit}
              </span>
              <span>{formatDisplayTime(entry.consumedAt)}</span>
              {entry.mealCategory !== 'uncategorized' && (
                <span>{MEAL_LABELS[entry.mealCategory]}</span>
              )}
              {isIncomplete && (
                <span className="badge badge-warning">
                  ! {entry.conversionStatus === 'unconverted' ? 'Unconverted' : 'Incomplete'}
                </span>
              )}
            </div>
          </div>
          <div className="row-value">
            {cal !== undefined ? `${formatNutrientValue(cal, 0)}` : '—'}
            <span className="row-subvalue">kcal</span>
          </div>
        </button>
      </li>
    );
  };

  return (
    <div>
      <div className="date-nav">
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => onChangeDate(addDays(dateKey, -1))}
          aria-label="Previous day"
        >
          ← Prev
        </button>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontWeight: 700 }}>{formatDisplayDate(dateKey)}</div>
          {dateKey !== todayKey && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onChangeDate(todayKey)}
            >
              Jump to Today
            </button>
          )}
        </div>
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => onChangeDate(addDays(dateKey, 1))}
          aria-label="Next day"
        >
          Next →
        </button>
      </div>

      {/* Hero Summary — Progressive Disclosure (UI-002) */}
      <section className="summary-hero" aria-label="Daily nutrition summary">
        <div className="summary-hero-top">
          <div>
            <div className="small muted">Calories logged</div>
            <div className="calorie-figure">
              {calAgg?.sum !== null && calAgg?.sum !== undefined
                ? formatNutrientValue(calAgg.sum, 0)
                : '0'}
              <span className="calorie-unit">kcal</span>
            </div>
            {calAgg && !calAgg.isComplete && summary.entries.length > 0 && (
              <div className="nutrient-note">
                ! Incomplete total ({calAgg.missingEntryCount} missing calories)
              </div>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.4rem' }}>
            {summary.status === 'unlogged' ? (
              <span className="badge">○ Unlogged</span>
            ) : summary.status === 'complete' ? (
              <button
                type="button"
                className="badge badge-complete"
                style={{ cursor: 'pointer', minHeight: '34px' }}
                onClick={() => onToggleDayStatus('partial')}
                title="Tap to mark day as partially logged"
              >
                ✓ Complete day
              </button>
            ) : (
              <button
                type="button"
                className="badge badge-partial"
                style={{ cursor: 'pointer', minHeight: '34px' }}
                onClick={() => onToggleDayStatus('complete')}
                title="Tap to explicitly mark this day complete"
              >
                ◐ Mark Complete
              </button>
            )}
          </div>
        </div>

        <div style={{ marginTop: '0.75rem' }}>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ paddingLeft: 0 }}
            onClick={onToggleNutritionExpanded}
            aria-expanded={nutritionExpanded}
          >
            {nutritionExpanded ? '▾ Hide Nutrition Details' : '▸ Show Nutrition Details'}
          </button>
        </div>

        {nutritionExpanded && (
          <>
            <div className="nutrition-grid">
              {primaryDefs.map((def) => {
                const agg = summary.nutrients[def.id];
                return (
                  <div className="nutrient-cell" key={def.id}>
                    <span className="nutrient-label">{def.shortName}</span>
                    <span className="nutrient-value">
                      {agg?.sum !== null && agg?.sum !== undefined
                        ? `${formatNutrientValue(agg.sum, def.decimals)} ${def.unit}`
                        : '—'}
                    </span>
                    {summary.entries.length > 0 && agg && !agg.isComplete && (
                      <span className="nutrient-note">! {agg.missingEntryCount} missing</span>
                    )}
                  </div>
                );
              })}
            </div>

            {extraDefsWithData.length > 0 && (
              <div className="nutrition-grid" style={{ marginTop: '0.5rem' }}>
                {extraDefsWithData.map((def) => {
                  const agg = summary.nutrients[def.id];
                  return (
                    <div className="nutrient-cell" key={def.id}>
                      <span className="nutrient-label">{def.shortName}</span>
                      <span className="nutrient-value">
                        {formatNutrientValue(agg.sum, def.decimals)} {def.unit}
                      </span>
                      {!agg.isComplete && (
                        <span className="nutrient-note">! {agg.missingEntryCount} missing</span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </section>

      {/* Food Entries */}
      <section className="section">
        <div className="section-header">
          <h2 className="section-title">
            Food Log ({summary.entries.length})
          </h2>
          {summary.entries.length > 0 && (
            <div className="tabs" style={{ marginBottom: 0, width: 'auto' }} role="tablist" aria-label="Entry grouping">
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'chronological'}
                className="tab-btn"
                style={{ minHeight: '32px', fontSize: '0.8rem', padding: '0.2rem 0.6rem' }}
                onClick={() => onToggleViewMode('chronological')}
              >
                Time
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'grouped'}
                className="tab-btn"
                style={{ minHeight: '32px', fontSize: '0.8rem', padding: '0.2rem 0.6rem' }}
                onClick={() => onToggleViewMode('grouped')}
              >
                Meal
              </button>
            </div>
          )}
        </div>

        {summary.entries.length === 0 ? (
          <div className="empty-state">
            <p><strong>No entries logged for this day.</strong></p>
            <p className="small">
              A day without entries is treated as <em>Unlogged</em> (not a fasting day) and excluded from averages.
            </p>
            <button
              type="button"
              className="btn btn-primary"
              style={{ marginTop: '0.75rem' }}
              onClick={onOpenQuickAdd}
            >
              + Quick Add Food
            </button>
          </div>
        ) : viewMode === 'chronological' ? (
          <ul className="list">{summary.entries.map(renderEntryRow)}</ul>
        ) : (
          MEAL_ORDER.map((cat) => {
            const group = summary.entries.filter((e) => e.entry.mealCategory === cat);
            if (group.length === 0) return null;
            return (
              <div key={cat} style={{ marginBottom: '1rem' }}>
                <div className="small muted" style={{ fontWeight: 700, marginBottom: '0.25rem' }}>
                  {MEAL_LABELS[cat]} ({group.length})
                </div>
                <ul className="list">{group.map(renderEntryRow)}</ul>
              </div>
            );
          })
        )}
      </section>
    </div>
  );
}
