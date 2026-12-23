import { useState } from 'react';
import { makeId } from '../domain/nutrition';
import { DEFAULT_NUTRIENTS } from '../domain/nutrients';
import type {
  DataSource,
  FoodRecord,
  FoodWithDetails,
  PortionRecord,
  PortionSource,
  VerificationStatus,
} from '../domain/types';
import { EVERYDAY_UNITS, PRECISE_UNITS } from '../domain/units';
import { Sheet } from './Sheet';

interface FoodEditorSheetProps {
  existing?: FoodWithDetails | null;
  initialName?: string;
  onSave: (
    food: FoodRecord,
    nutrients: Record<string, number | null>,
    portions: PortionRecord[]
  ) => Promise<void>;
  onDelete?: (foodId: string) => Promise<void>;
  onClose: () => void;
}

const SERVING_UNITS = [...PRECISE_UNITS, 'slice', 'tortilla', 'cup', 'bowl'];

function parseOptionalNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const val = Number(trimmed);
  return Number.isFinite(val) && val >= 0 ? val : null;
}

export function FoodEditorSheet({
  existing,
  initialName = '',
  onSave,
  onDelete,
  onClose,
}: FoodEditorSheetProps) {
  const [name, setName] = useState(existing?.food.name ?? initialName);
  const [brand, setBrand] = useState(existing?.food.brand ?? '');
  const [description, setDescription] = useState(existing?.food.description ?? '');
  const [aliasesText, setAliasesText] = useState((existing?.food.aliases ?? []).join(', '));
  const [servingSize, setServingSize] = useState(String(existing?.food.servingSize ?? 1));
  const [servingUnit, setServingUnit] = useState(existing?.food.servingUnit ?? 'serving');
  const [servingWeightGrams, setServingWeightGrams] = useState(
    existing?.food.servingWeightGrams != null ? String(existing.food.servingWeightGrams) : ''
  );
  const [servingVolumeMl, setServingVolumeMl] = useState(
    existing?.food.servingVolumeMl != null ? String(existing.food.servingVolumeMl) : ''
  );
  const [dataSource, setDataSource] = useState<DataSource>(
    existing?.food.dataSource ?? 'label'
  );
  const [verificationStatus, setVerificationStatus] = useState<VerificationStatus>(
    existing?.food.verificationStatus ?? 'verified'
  );

  const [nutrientInputs, setNutrientInputs] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    for (const def of DEFAULT_NUTRIENTS) {
      const val = existing?.nutrients[def.id];
      map[def.id] = val !== undefined ? String(val) : '';
    }
    return map;
  });

  const [showMicros, setShowMicros] = useState(() =>
    DEFAULT_NUTRIENTS.some(
      (d) => !d.isPrimary && existing?.nutrients[d.id] !== undefined
    )
  );

  const [portions, setPortions] = useState<PortionRecord[]>(existing?.portions ?? []);
  const [newPortionLabel, setNewPortionLabel] = useState('');
  const [newPortionUnit, setNewPortionUnit] = useState('handful');
  const [newPortionEqAmount, setNewPortionEqAmount] = useState('');
  const [newPortionEqUnit, setNewPortionEqUnit] = useState('oz');
  const [newPortionApprox, setNewPortionApprox] = useState(true);

  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const primaryDefs = DEFAULT_NUTRIENTS.filter((d) => d.isPrimary);
  const microDefs = DEFAULT_NUTRIENTS.filter((d) => !d.isPrimary);

  const handleAddPortion = () => {
    const label = newPortionLabel.trim() || `1 ${newPortionUnit}`;
    const eqAmount = parseOptionalNumber(newPortionEqAmount);
    if (eqAmount === null || eqAmount <= 0) {
      setError('Enter a positive equivalent weight or amount for the custom portion.');
      return;
    }
    setError(null);
    const p: PortionRecord = {
      id: makeId(),
      foodId: existing?.food.id ?? 'pending',
      label,
      quantity: 1,
      unit: newPortionUnit.trim().toLowerCase(),
      equivalentAmount: eqAmount,
      equivalentUnit: newPortionEqUnit,
      source: 'user_defined' as PortionSource,
      isApproximate: newPortionApprox,
      createdAt: new Date().toISOString(),
    };
    setPortions((prev) => [...prev, p]);
    setNewPortionLabel('');
    setNewPortionEqAmount('');
  };

  const handleSubmit = async () => {
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Food name is required.');
      return;
    }
    const parsedServing = Number(servingSize);
    if (!Number.isFinite(parsedServing) || parsedServing <= 0) {
      setError('Serving size must be a positive number.');
      return;
    }
    const trimmedUnit = servingUnit.trim();
    if (!trimmedUnit) {
      setError('Serving unit is required.');
      return;
    }

    setError(null);
    setSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const aliases = aliasesText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const food: FoodRecord = {
        id: existing?.food.id ?? makeId(),
        name: trimmedName,
        nameLower: trimmedName.toLowerCase(),
        brand: brand.trim(),
        brandLower: brand.trim().toLowerCase(),
        description: description.trim(),
        aliases,
        servingSize: parsedServing,
        servingUnit: trimmedUnit,
        servingWeightGrams: parseOptionalNumber(servingWeightGrams),
        servingVolumeMl: parseOptionalNumber(servingVolumeMl),
        dataSource,
        verificationStatus,
        isSample: existing?.food.isSample,
        createdAt: existing?.food.createdAt ?? nowIso,
        updatedAt: nowIso,
      };

      const nutrients: Record<string, number | null> = {};
      for (const def of DEFAULT_NUTRIENTS) {
        const val = parseOptionalNumber(nutrientInputs[def.id] ?? '');
        if (val !== null) {
          nutrients[def.id] = val;
        }
      }

      await onSave(food, nutrients, portions);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save food.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      title={existing ? 'Edit Food' : 'New Food Record'}
      onClose={onClose}
      footer={
        <>
          {existing && onDelete && (
            <button
              type="button"
              className="btn btn-danger btn-sm"
              style={{ marginRight: 'auto' }}
              onClick={async () => {
                if (
                  window.confirm(
                    `Delete "${existing.food.name}" from your library? Past logged entries will stay unchanged.`
                  )
                ) {
                  await onDelete(existing.food.id);
                  onClose();
                }
              }}
            >
              Delete
            </button>
          )}
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={saving}
            onClick={handleSubmit}
          >
            {saving ? 'Saving…' : 'Save Food'}
          </button>
        </>
      }
    >
      {error && <div className="callout callout-danger">{error}</div>}
      {existing && (
        <div className="callout callout-info small">
          Editing this library record only affects <strong>future</strong> entries. Past food logs keep their original nutritional snapshot.
        </div>
      )}

      <div className="field">
        <label htmlFor="food-name">Food Name *</label>
        <input
          id="food-name"
          className="input"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g., 12-inch Flour Tortilla"
        />
      </div>

      <div className="field-row">
        <div className="field">
          <label htmlFor="food-brand">Brand</label>
          <input
            id="food-brand"
            className="input"
            value={brand}
            onChange={(e) => setBrand(e.target.value)}
            placeholder="e.g., La Banderita"
          />
        </div>
        <div className="field">
          <label htmlFor="food-aliases">Aliases (comma-separated)</label>
          <input
            id="food-aliases"
            className="input"
            value={aliasesText}
            onChange={(e) => setAliasesText(e.target.value)}
            placeholder="tortilla, wrap"
          />
        </div>
      </div>

      <div className="field-row">
        <div className="field">
          <label htmlFor="serving-size">Serving Size *</label>
          <input
            id="serving-size"
            className="input"
            type="number"
            inputMode="decimal"
            min="0.001"
            step="any"
            value={servingSize}
            onChange={(e) => setServingSize(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="serving-unit">Serving Unit *</label>
          <input
            id="serving-unit"
            className="input"
            list="serving-unit-list"
            value={servingUnit}
            onChange={(e) => setServingUnit(e.target.value)}
            placeholder="g, oz, slice, tortilla…"
          />
          <datalist id="serving-unit-list">
            {Array.from(new Set(SERVING_UNITS)).map((u) => (
              <option key={u} value={u} />
            ))}
          </datalist>
        </div>
      </div>

      <div className="field-row">
        <div className="field">
          <label htmlFor="serving-weight">Serving Weight (g)</label>
          <input
            id="serving-weight"
            className="input"
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            value={servingWeightGrams}
            onChange={(e) => setServingWeightGrams(e.target.value)}
            placeholder="Optional"
          />
          <span className="field-hint">Enables exact g / oz conversions</span>
        </div>
        <div className="field">
          <label htmlFor="serving-vol">Serving Volume (ml)</label>
          <input
            id="serving-vol"
            className="input"
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            value={servingVolumeMl}
            onChange={(e) => setServingVolumeMl(e.target.value)}
            placeholder="Optional"
          />
          <span className="field-hint">Enables cup / tbsp / ml conversions</span>
        </div>
      </div>

      <div className="field-row">
        <div className="field">
          <label htmlFor="food-source">Data Source</label>
          <select
            id="food-source"
            className="select"
            value={dataSource}
            onChange={(e) => setDataSource(e.target.value as DataSource)}
          >
            <option value="label">Nutrition label</option>
            <option value="manual">Manual entry</option>
            <option value="user_estimate">User estimate</option>
            <option value="other">Other</option>
            {dataSource === 'sample' && <option value="sample">Sample</option>}
          </select>
        </div>
        <div className="field">
          <label htmlFor="food-verification">Verification Status</label>
          <select
            id="food-verification"
            className="select"
            value={verificationStatus}
            onChange={(e) => setVerificationStatus(e.target.value as VerificationStatus)}
          >
            <option value="verified">Verified</option>
            <option value="unverified">Unverified</option>
            <option value="estimated">Estimated</option>
          </select>
        </div>
      </div>

      <hr className="divider" />

      <div className="section">
        <div className="section-header">
          <h3 className="section-title">
            Nutrition per {servingSize || '?'} {servingUnit || 'serving'}
          </h3>
          <span className="small muted">Leave blank if unknown (never 0)</span>
        </div>
        <div className="field-row-3">
          {primaryDefs.map((def) => (
            <div className="field" key={def.id}>
              <label htmlFor={`nut-${def.id}`}>
                {def.shortName} ({def.unit})
              </label>
              <input
                id={`nut-${def.id}`}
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

        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => setShowMicros((s) => !s)}
          aria-expanded={showMicros}
        >
          {showMicros ? 'Hide additional nutrients' : 'Add sugars, fats, vitamins & minerals'}
        </button>

        {showMicros && (
          <div className="field-row-3" style={{ marginTop: '0.65rem' }}>
            {microDefs.map((def) => (
              <div className="field" key={def.id}>
                <label htmlFor={`nut-${def.id}`}>
                  {def.shortName} ({def.unit})
                </label>
                <input
                  id={`nut-${def.id}`}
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
        )}
      </div>

      <hr className="divider" />

      <div className="section">
        <h3 className="section-title" style={{ marginBottom: '0.5rem' }}>
          Custom Portions
        </h3>
        {portions.length > 0 && (
          <ul className="list" style={{ marginBottom: '0.75rem' }}>
            {portions.map((p) => (
              <li className="list-row" key={p.id}>
                <div className="row-main">
                  <div className="row-title">{p.label}</div>
                  <div className="row-meta">
                    1 {p.unit} = {p.equivalentAmount} {p.equivalentUnit}
                    {p.isApproximate ? ' (approx.)' : ''}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setPortions((prev) => prev.filter((x) => x.id !== p.id))}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="panel">
          <div className="field-row">
            <div className="field">
              <label htmlFor="p-label">Label</label>
              <input
                id="p-label"
                className="input"
                value={newPortionLabel}
                onChange={(e) => setNewPortionLabel(e.target.value)}
                placeholder="e.g., My handful"
              />
            </div>
            <div className="field">
              <label htmlFor="p-unit">Unit Name</label>
              <input
                id="p-unit"
                className="input"
                list="everyday-units-list"
                value={newPortionUnit}
                onChange={(e) => setNewPortionUnit(e.target.value)}
              />
              <datalist id="everyday-units-list">
                {EVERYDAY_UNITS.map((u) => (
                  <option key={u} value={u} />
                ))}
              </datalist>
            </div>
          </div>
          <div className="field-row">
            <div className="field">
              <label htmlFor="p-eq-amt">Equivalent Amount</label>
              <input
                id="p-eq-amt"
                className="input"
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                value={newPortionEqAmount}
                onChange={(e) => setNewPortionEqAmount(e.target.value)}
                placeholder="e.g., 1"
              />
            </div>
            <div className="field">
              <label htmlFor="p-eq-unit">Equivalent Unit</label>
              <select
                id="p-eq-unit"
                className="select"
                value={newPortionEqUnit}
                onChange={(e) => setNewPortionEqUnit(e.target.value)}
              >
                <option value="oz">oz</option>
                <option value="g">g</option>
                <option value="ml">ml</option>
                <option value="fl oz">fl oz</option>
                <option value="cup">cup</option>
                <option value="tbsp">tbsp</option>
                <option value="tsp">tsp</option>
                <option value="serving">serving</option>
              </select>
            </div>
          </div>
          <label className="checkbox-row small">
            <input
              type="checkbox"
              checked={newPortionApprox}
              onChange={(e) => setNewPortionApprox(e.target.checked)}
            />
            Mark as approximate portion
          </label>
          <button type="button" className="btn btn-sm" onClick={handleAddPortion}>
            + Add Custom Portion
          </button>
        </div>
      </div>

      <div className="field">
        <label htmlFor="food-desc">Notes / Description</label>
        <textarea
          id="food-desc"
          className="textarea"
          style={{ minHeight: '72px' }}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Optional notes"
        />
      </div>
    </Sheet>
  );
}
