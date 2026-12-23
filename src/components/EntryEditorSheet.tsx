import { useState } from 'react';
import {
  combineDateKeyAndTime,
  getLocalTimeString,
} from '../domain/dates';
import { DEFAULT_NUTRIENTS, PRIMARY_NUTRIENT_IDS } from '../domain/nutrients';
import type {
  EntryNutrientSnapshotRecord,
  EntryWithSnapshots,
  FoodLogEntryRecord,
  MealCategory,
} from '../domain/types';
import { Sheet } from './Sheet';

interface EntryEditorSheetProps {
  item: EntryWithSnapshots;
  onSave: (entry: FoodLogEntryRecord, snapshots: EntryNutrientSnapshotRecord[]) => Promise<void>;
  onDelete: (entryId: string) => Promise<void>;
  onClose: () => void;
}

export function EntryEditorSheet({
  item,
  onSave,
  onDelete,
  onClose,
}: EntryEditorSheetProps) {
  const { entry, nutrients } = item;
  const [name, setName] = useState(entry.foodNameSnapshot);
  const [quantity, setQuantity] = useState(String(entry.consumedQuantity));
  const [unit, setUnit] = useState(entry.consumedUnit);
  const [mealCategory, setMealCategory] = useState<MealCategory>(entry.mealCategory);
  const [dateKey, setDateKey] = useState(entry.dateKey);
  const [timeStr, setTimeStr] = useState(getLocalTimeString(entry.consumedAt));
  const [nutrientInputs, setNutrientInputs] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    for (const def of DEFAULT_NUTRIENTS) {
      const snap = nutrients[def.id];
      map[def.id] = snap ? String(Math.round(snap.amount * 100) / 100) : '';
    }
    return map;
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const visibleNutrients = DEFAULT_NUTRIENTS.filter(
    (d) => d.isPrimary || nutrients[d.id] !== undefined
  );

  const handleSave = async () => {
    const qty = Number(quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      setError('Quantity must be a positive number.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const snapshots: EntryNutrientSnapshotRecord[] = [];
      for (const def of DEFAULT_NUTRIENTS) {
        const raw = (nutrientInputs[def.id] ?? '').trim();
        if (!raw) continue;
        const val = Number(raw);
        if (!Number.isFinite(val) || val < 0) continue;
        snapshots.push({
          entryId: entry.id,
          nutrientId: def.id,
          amount: val,
          unit: def.unit,
          isEstimated: nutrients[def.id]?.isEstimated ?? false,
        });
      }

      const capturedIds = new Set(snapshots.map((s) => s.nutrientId));
      const missingPrimary = PRIMARY_NUTRIENT_IDS.filter((id) => !capturedIds.has(id));
      const completenessStatus =
        snapshots.length === 0
          ? 'missing_nutrition'
          : missingPrimary.length > 0
            ? 'partial'
            : 'complete';

      const updated: FoodLogEntryRecord = {
        ...entry,
        foodNameSnapshot: name.trim() || entry.foodNameSnapshot,
        consumedQuantity: qty,
        consumedUnit: unit.trim() || entry.consumedUnit,
        mealCategory,
        dateKey,
        consumedAt: combineDateKeyAndTime(dateKey, timeStr),
        missingNutrientIds: [...missingPrimary],
        completenessStatus,
      };
      await onSave(updated, snapshots);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update entry.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      title="Edit Log Entry"
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            className="btn btn-danger btn-sm"
            style={{ marginRight: 'auto' }}
            onClick={async () => {
              if (window.confirm(`Delete "${entry.foodNameSnapshot}" from your food log?`)) {
                await onDelete(entry.id);
                onClose();
              }
            }}
          >
            Delete
          </button>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={saving}
            onClick={handleSave}
          >
            {saving ? 'Saving…' : 'Save Changes'}
          </button>
        </>
      }
    >
      {error && <div className="callout callout-danger">{error}</div>}
      {entry.rawInputText && (
        <div className="callout callout-info small">
          <strong>Original input:</strong>
          <div style={{ whiteSpace: 'pre-wrap', marginTop: '2px' }}>{entry.rawInputText}</div>
        </div>
      )}

      <div className="field">
        <label htmlFor="edit-entry-name">Food Name</label>
        <input
          id="edit-entry-name"
          className="input"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>

      <div className="field-row">
        <div className="field">
          <label htmlFor="edit-entry-qty">Quantity</label>
          <input
            id="edit-entry-qty"
            className="input"
            type="number"
            inputMode="decimal"
            min="0.001"
            step="any"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="edit-entry-unit">Unit</label>
          <input
            id="edit-entry-unit"
            className="input"
            value={unit}
            onChange={(e) => setUnit(e.target.value)}
          />
        </div>
      </div>

      <div className="field-row-3">
        <div className="field">
          <label htmlFor="edit-entry-date">Date</label>
          <input
            id="edit-entry-date"
            className="input"
            type="date"
            value={dateKey}
            onChange={(e) => setDateKey(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="edit-entry-time">Time</label>
          <input
            id="edit-entry-time"
            className="input"
            type="time"
            value={timeStr}
            onChange={(e) => setTimeStr(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="edit-entry-cat">Category</label>
          <select
            id="edit-entry-cat"
            className="select"
            value={mealCategory}
            onChange={(e) => setMealCategory(e.target.value as MealCategory)}
          >
            <option value="uncategorized">Uncategorized</option>
            <option value="breakfast">Breakfast</option>
            <option value="lunch">Lunch</option>
            <option value="dinner">Dinner</option>
            <option value="snack">Snack</option>
          </select>
        </div>
      </div>

      <hr className="divider" />
      <div className="section-header">
        <h3 className="section-title">Snapshot Nutrients</h3>
        <span className="small muted">Blank = missing (not 0)</span>
      </div>
      <div className="field-row-3">
        {visibleNutrients.map((def) => (
          <div className="field" key={def.id}>
            <label htmlFor={`en-${def.id}`}>
              {def.shortName} ({def.unit})
            </label>
            <input
              id={`en-${def.id}`}
              className="input"
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              placeholder="—"
              value={nutrientInputs[def.id] ?? ''}
              onChange={(e) =>
                setNutrientInputs((prev) => ({ ...prev, [def.id]: e.target.value }))
              }
            />
          </div>
        ))}
      </div>
      <p className="small muted">
        Source: {entry.dataSourceSnapshot} · Status: {entry.verificationStatusSnapshot} ·
        Conversion: {entry.conversionStatus}
        {entry.editedAt ? ` · Edited ${new Date(entry.editedAt).toLocaleString()}` : ''}
      </p>
    </Sheet>
  );
}
