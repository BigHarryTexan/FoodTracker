import { useMemo, useState } from 'react';
import {
  addDays,
  formatDisplayDate,
  getMonthBounds,
  getWeekBounds,
  parseDateKey,
  shiftMonth,
  toLocalDateKey,
} from '../domain/dates';
import { DEFAULT_NUTRIENTS, formatNutrientValue } from '../domain/nutrients';
import { buildDailySummary, buildPeriodSummary } from '../domain/nutrition';
import type { DailyLogStatusRecord, EntryWithSnapshots } from '../domain/types';

interface ReportsViewProps {
  entries: EntryWithSnapshots[];
  dailyStatuses: DailyLogStatusRecord[];
  weekStartsOn: 0 | 1;
  onGoToExport: () => void;
  onSelectDay: (dateKey: string) => void;
}

export function ReportsView({
  entries,
  dailyStatuses,
  weekStartsOn,
  onGoToExport,
  onSelectDay,
}: ReportsViewProps) {
  const [period, setPeriod] = useState<'daily' | 'weekly' | 'monthly'>('weekly');
  const [anchorDate, setAnchorDate] = useState(() => toLocalDateKey(new Date()));

  const { entriesByDay, statusByDay } = useMemo(() => {
    const byDay = new Map<string, EntryWithSnapshots[]>();
    for (const e of entries) {
      if (e.entry.isArchived) continue;
      const list = byDay.get(e.entry.dateKey) ?? [];
      list.push(e);
      byDay.set(e.entry.dateKey, list);
    }
    const stMap = new Map(dailyStatuses.map((s) => [s.dateKey, s]));
    return { entriesByDay: byDay, statusByDay: stMap };
  }, [entries, dailyStatuses]);

  const primaryDefs = DEFAULT_NUTRIENTS.filter((d) => d.isPrimary);

  const dailySummary = useMemo(
    () =>
      buildDailySummary(
        anchorDate,
        entriesByDay.get(anchorDate) ?? [],
        statusByDay.get(anchorDate) ?? null
      ),
    [anchorDate, entriesByDay, statusByDay]
  );

  const periodSummary = useMemo(() => {
    if (period === 'weekly') {
      const { startDateKey, endDateKey } = getWeekBounds(anchorDate, weekStartsOn);
      const startD = parseDateKey(startDateKey);
      const endD = parseDateKey(endDateKey);
      const label = `${startD.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} – ${endD.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`;
      return buildPeriodSummary(startDateKey, endDateKey, label, entriesByDay, statusByDay);
    }
    const { startDateKey, endDateKey } = getMonthBounds(anchorDate);
    const label = parseDateKey(startDateKey).toLocaleDateString(undefined, {
      month: 'long',
      year: 'numeric',
    });
    return buildPeriodSummary(startDateKey, endDateKey, label, entriesByDay, statusByDay);
  }, [period, anchorDate, weekStartsOn, entriesByDay, statusByDay]);

  const handleShift = (dir: -1 | 1) => {
    if (period === 'daily') setAnchorDate(addDays(anchorDate, dir));
    else if (period === 'weekly') setAnchorDate(addDays(anchorDate, dir * 7));
    else setAnchorDate(shiftMonth(anchorDate, dir));
  };

  return (
    <div>
      <div className="tabs" role="tablist" aria-label="Report period">
        <button
          type="button"
          role="tab"
          aria-selected={period === 'daily'}
          className="tab-btn"
          onClick={() => setPeriod('daily')}
        >
          Daily
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={period === 'weekly'}
          className="tab-btn"
          onClick={() => setPeriod('weekly')}
        >
          Weekly
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={period === 'monthly'}
          className="tab-btn"
          onClick={() => setPeriod('monthly')}
        >
          Monthly
        </button>
      </div>

      <div className="date-nav">
        <button type="button" className="btn btn-sm" onClick={() => handleShift(-1)}>
          ← Prev
        </button>
        <div style={{ fontWeight: 700, textAlign: 'center' }}>
          {period === 'daily' ? formatDisplayDate(anchorDate) : periodSummary.label}
        </div>
        <button type="button" className="btn btn-sm" onClick={() => handleShift(1)}>
          Next →
        </button>
      </div>

      {period === 'daily' ? (
        <section className="section">
          <div className="summary-hero">
            <div className="flex-between">
              <div className="row-title">Day Status</div>
              <span
                className={`badge ${
                  dailySummary.status === 'complete'
                    ? 'badge-complete'
                    : dailySummary.status === 'partial'
                      ? 'badge-partial'
                      : ''
                }`}
              >
                {dailySummary.status === 'complete'
                  ? '✓ Complete'
                  : dailySummary.status === 'partial'
                    ? '◐ Partially Logged'
                    : '○ Unlogged'}
              </span>
            </div>
            <div className="nutrition-grid">
              {primaryDefs.map((def) => {
                const agg = dailySummary.nutrients[def.id];
                return (
                  <div className="nutrient-cell" key={def.id}>
                    <span className="nutrient-label">{def.shortName}</span>
                    <span className="nutrient-value">
                      {agg?.sum !== null && agg?.sum !== undefined
                        ? `${formatNutrientValue(agg.sum, def.decimals)} ${def.unit}`
                        : '—'}
                    </span>
                    {dailySummary.entries.length > 0 && agg && !agg.isComplete && (
                      <span className="nutrient-note">! {agg.missingEntryCount} missing</span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
          <button
            type="button"
            className="btn btn-block"
            onClick={() => onSelectDay(anchorDate)}
          >
            Open Day in Today View
          </button>
        </section>
      ) : (
        <>
          <div className="panel">
            <div className="field-row-3" style={{ textAlign: 'center' }}>
              <div>
                <div className="small muted">Complete Days</div>
                <div style={{ fontSize: '1.35rem', fontWeight: 700 }}>
                  {periodSummary.completeDayCount}
                </div>
              </div>
              <div>
                <div className="small muted">Partial Days</div>
                <div style={{ fontSize: '1.35rem', fontWeight: 700 }}>
                  {periodSummary.partialDayCount}
                </div>
              </div>
              <div>
                <div className="small muted">Unlogged</div>
                <div style={{ fontSize: '1.35rem', fontWeight: 700 }}>
                  {periodSummary.unloggedDayCount}
                </div>
              </div>
            </div>
            <div className="small muted" style={{ marginTop: '0.6rem', textAlign: 'center' }}>
              Logged days: {periodSummary.loggedDayCount} of {periodSummary.totalDaysInRange}.
              Unlogged days are excluded from averages.
            </div>
          </div>

          <section className="section">
            <h2 className="section-title" style={{ marginBottom: '0.5rem' }}>
              Daily Average (Complete Days Only)
            </h2>
            <p className="small muted" style={{ marginTop: 0 }}>
              Complete days missing a specific nutrient are excluded from that nutrient&apos;s average to avoid understating intake.
            </p>
            <div className="nutrition-grid">
              {primaryDefs.map((def) => {
                const n = periodSummary.nutrients[def.id];
                return (
                  <div className="nutrient-cell" key={def.id}>
                    <span className="nutrient-label">{def.shortName}</span>
                    <span className="nutrient-value">
                      {n?.avgCompleteDays !== null && n?.avgCompleteDays !== undefined
                        ? `${formatNutrientValue(n.avgCompleteDays, def.decimals)} ${def.unit}`
                        : '—'}
                    </span>
                    <span className="small muted" style={{ display: 'block', fontSize: '0.72rem' }}>
                      {n
                        ? `${n.completeDaysWithNutrient} of ${n.totalCompleteDays} complete`
                        : '0 complete'}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="section">
            <h2 className="section-title" style={{ marginBottom: '0.5rem' }}>
              Known Totals (All Logged Days)
            </h2>
            <ul className="list">
              {primaryDefs.map((def) => {
                const n = periodSummary.nutrients[def.id];
                return (
                  <li className="list-row" key={def.id}>
                    <div className="row-main">
                      <div className="row-title">{def.name}</div>
                      <div className="row-meta">
                        {n?.hasMissingData && (
                          <span className="badge badge-warning">! Some days incomplete</span>
                        )}
                        {n && n.totalPartialDays > 0 && n.avgPartialDays !== null && (
                          <span>
                            Partial avg: {formatNutrientValue(n.avgPartialDays, def.decimals)} {def.unit} (
                            {n.partialDaysWithNutrient} of {n.totalPartialDays})
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="row-value">
                      {n?.totalKnownSum !== null && n?.totalKnownSum !== undefined
                        ? `${formatNutrientValue(n.totalKnownSum, def.decimals)} ${def.unit}`
                        : '—'}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="section">
            <h2 className="section-title" style={{ marginBottom: '0.5rem' }}>
              Day Breakdown
            </h2>
            <ul className="list">
              {periodSummary.days
                .filter((d) => d.status !== 'unlogged')
                .reverse()
                .map((day) => (
                  <li className="list-row" key={day.dateKey}>
                    <button
                      type="button"
                      className="list-row-btn"
                      onClick={() => onSelectDay(day.dateKey)}
                    >
                      <div className="row-main">
                        <div className="row-title">{formatDisplayDate(day.dateKey)}</div>
                        <div className="row-meta">
                          <span>{day.entries.length} entries</span>
                          <span
                            className={`badge ${day.status === 'complete' ? 'badge-complete' : 'badge-partial'}`}
                          >
                            {day.status === 'complete' ? '✓ Complete' : '◐ Partial'}
                          </span>
                          {day.hasIncompleteEntries && (
                            <span className="badge badge-warning">! Incomplete data</span>
                          )}
                        </div>
                      </div>
                      <div className="row-value">
                        {day.nutrients.calories?.sum != null
                          ? formatNutrientValue(day.nutrients.calories.sum, 0)
                          : '—'}
                        <span className="row-subvalue">kcal</span>
                      </div>
                    </button>
                  </li>
                ))}
              {periodSummary.loggedDayCount === 0 && (
                <li className="list-row">
                  <span className="muted small">No logged days in this period.</span>
                </li>
              )}
            </ul>
          </section>
        </>
      )}

      <div style={{ marginTop: '1rem' }}>
        <button type="button" className="btn btn-block" onClick={onGoToExport}>
          Export CSV in Settings
        </button>
      </div>
    </div>
  );
}
