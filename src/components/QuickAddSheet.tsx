import { useMemo, useRef, useState } from 'react';
import {
  buildFoodLogEntry,
  buildUnknownFoodEntry,
  isUnusualQuantity,
  makeId,
} from '../domain/nutrition';
import { formatNutrientValue } from '../domain/nutrients';
import { parseFoodEntryText } from '../domain/parser';
import { searchLocalLibrary } from '../domain/search';
import type {
  EntryNutrientSnapshotRecord,
  EntrySource,
  EntryWithSnapshots,
  FoodLogEntryRecord,
  FoodWithDetails,
  MealCategory,
  SavedMealWithItems,
} from '../domain/types';
import { resolveServingScale } from '../domain/units';
import { Sheet } from './Sheet';

interface QuickAddSheetProps {
  dateKey: string;
  foods: FoodWithDetails[];
  savedMeals: SavedMealWithItems[];
  entries: EntryWithSnapshots[];
  onCommitTransaction: (params: {
    transactionId: string;
    rawInputText: string | null;
    source: EntrySource;
    builtEntries: Array<{
      entry: FoodLogEntryRecord;
      snapshots: EntryNutrientSnapshotRecord[];
    }>;
  }) => Promise<void>;
  onCreateManualFood: (initialName: string) => void;
  onClose: () => void;
}

interface DraftLine {
  id: string;
  rawLine: string;
  foodId: string | null;
  foodQuery: string;
  quantity: string;
  unit: string;
  portionId: string | null;
  mealCategory: MealCategory;
  manualCalories: string;
  manualProtein: string;
  manualCarbs: string;
  manualFat: string;
  manualFiber: string;
  manualSodium: string;
  issues: string[];
  candidates: FoodWithDetails[];
}

function buildIsoForDateKey(dateKey: string): string {
  const now = new Date();
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, now.getHours(), now.getMinutes(), now.getSeconds()).toISOString();
}

export function QuickAddSheet({
  dateKey,
  foods,
  savedMeals,
  entries,
  onCommitTransaction,
  onCreateManualFood,
  onClose,
}: QuickAddSheetProps) {
  const [inputText, setInputText] = useState('');
  const [mealCategory, setMealCategory] = useState<MealCategory>('uncategorized');
  const [step, setStep] = useState<'entry' | 'confirm'>('entry');
  const [drafts, setDrafts] = useState<DraftLine[]>([]);
  const [rawSubmittedText, setRawSubmittedText] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pendingTxIdRef = useRef<string>(makeId());

  const favorites = useMemo(
    () =>
      foods
        .filter((f) => f.favorite !== null)
        .sort((a, b) => (a.favorite?.sortOrder ?? 0) - (b.favorite?.sortOrder ?? 0)),
    [foods]
  );

  // Context-aware local suggestions from current input line
  const lastLineQuery = useMemo(() => {
    const lines = inputText.split(/\r?\n/);
    const current = (lines[lines.length - 1] ?? '').trim();
    return current.replace(/^\d+(\.\d+)?\s*(oz|g|ml|cup|cups|tbsp|tsp|slice|slices|handful)?\s*/i, '').trim();
  }, [inputText]);

  const searchResults = useMemo(() => {
    if (!lastLineQuery || lastLineQuery.length < 2) return [];
    return searchLocalLibrary(lastLineQuery, foods, savedMeals, entries, 6);
  }, [lastLineQuery, foods, savedMeals, entries]);

  const evaluateDraft = (draft: DraftLine) => {
    const qty = Number(draft.quantity);
    const validQty = Number.isFinite(qty) && qty > 0;
    const matched = draft.foodId ? foods.find((f) => f.food.id === draft.foodId) : null;
    const reasons: string[] = [];

    if (!validQty) reasons.push('Quantity is missing or invalid.');
    if (!matched) {
      reasons.push('Not in personal library (no nutrition will be invented).');
      return { matched: null, built: null, reasons };
    }

    const scale = resolveServingScale(
      matched.food,
      validQty ? qty : 0,
      draft.unit || matched.food.servingUnit,
      matched.portions,
      draft.portionId
    );
    const built = buildFoodLogEntry({
      transactionId: pendingTxIdRef.current,
      food: matched.food,
      foodNutrients: matched.nutrients,
      portions: matched.portions,
      quantity: validQty ? qty : 0,
      unit: draft.unit || matched.food.servingUnit,
      portionId: draft.portionId,
      mealCategory: draft.mealCategory,
      consumedAt: buildIsoForDateKey(dateKey),
      dateKey,
      rawInputText: rawSubmittedText ?? draft.rawLine,
      source: 'text_parse',
    });

    if (matched.food.verificationStatus !== 'verified') {
      reasons.push(`Food is marked "${matched.food.verificationStatus}".`);
    }
    if (scale.conversionStatus === 'unconverted') {
      reasons.push(`Portion "${draft.unit}" has no reliable conversion for this food.`);
    }
    if (built.entry.missingNutrientIds.length > 0) {
      reasons.push(`Missing nutrients: ${built.entry.missingNutrientIds.join(', ')}.`);
    }
    const unusual = isUnusualQuantity(scale.scaleFactor, built.snapshots);
    if (unusual) {
      reasons.push(`Unusual quantity: ${unusual}`);
    }
    if (draft.issues.some((i) => i.includes('Multiple') || i.includes('Unit not specified'))) {
      reasons.push(...draft.issues.filter((i) => i.includes('Multiple') || i.includes('Unit not specified')));
    }

    return { matched, built, reasons };
  };

  const handleQuickLogFavorite = async (foodItem: FoodWithDetails) => {
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    const txId = makeId();
    const fav = foodItem.favorite!;
    const built = buildFoodLogEntry({
      transactionId: txId,
      food: foodItem.food,
      foodNutrients: foodItem.nutrients,
      portions: foodItem.portions,
      quantity: fav.defaultQuantity,
      unit: fav.defaultUnit,
      portionId: fav.defaultPortionId,
      mealCategory,
      consumedAt: buildIsoForDateKey(dateKey),
      dateKey,
      rawInputText: `${fav.defaultQuantity} ${fav.defaultUnit} ${foodItem.food.name}`,
      source: 'favorite',
    });

    const unusual = isUnusualQuantity(built.entry.scaleFactor, built.snapshots);
    const needsConfirm =
      foodItem.food.verificationStatus !== 'verified' ||
      built.entry.conversionStatus === 'unconverted' ||
      built.entry.completenessStatus !== 'complete' ||
      unusual !== null;

    if (needsConfirm) {
      setSubmitting(false);
      pendingTxIdRef.current = txId;
      setRawSubmittedText(built.entry.rawInputText);
      setDrafts([
        {
          id: makeId(),
          rawLine: built.entry.rawInputText ?? foodItem.food.name,
          foodId: foodItem.food.id,
          foodQuery: foodItem.food.name,
          quantity: String(fav.defaultQuantity),
          unit: fav.defaultUnit,
          portionId: fav.defaultPortionId,
          mealCategory,
          manualCalories: '',
          manualProtein: '',
          manualCarbs: '',
          manualFat: '',
          manualFiber: '',
          manualSodium: '',
          issues: unusual ? [unusual] : [],
          candidates: [foodItem],
        },
      ]);
      setStep('confirm');
      return;
    }

    try {
      await onCommitTransaction({
        transactionId: txId,
        rawInputText: built.entry.rawInputText,
        source: 'favorite',
        builtEntries: [built],
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save entry.');
      setSubmitting(false);
    }
  };

  const handleQuickLogMeal = async (mealItem: SavedMealWithItems) => {
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    const txId = makeId();
    const effectiveCat = mealItem.meal.defaultMealCategory ?? mealCategory;
    const consumedAt = buildIsoForDateKey(dateKey);
    const builtEntries: Array<{
      entry: FoodLogEntryRecord;
      snapshots: EntryNutrientSnapshotRecord[];
    }> = [];
    let needsConfirm = false;

    for (const ingredient of mealItem.items) {
      const foodItem = ingredient.foodId
        ? foods.find((f) => f.food.id === ingredient.foodId)
        : null;
      if (!foodItem) {
        needsConfirm = true;
        builtEntries.push(
          buildUnknownFoodEntry({
            transactionId: txId,
            name: ingredient.fallbackName,
            quantity: ingredient.quantity,
            unit: ingredient.unit,
            mealCategory: effectiveCat,
            consumedAt,
            dateKey,
            rawInputText: `${mealItem.meal.name}: ${ingredient.quantity} ${ingredient.unit} ${ingredient.fallbackName}`,
          })
        );
      } else {
        const b = buildFoodLogEntry({
          transactionId: txId,
          food: foodItem.food,
          foodNutrients: foodItem.nutrients,
          portions: foodItem.portions,
          quantity: ingredient.quantity,
          unit: ingredient.unit,
          portionId: ingredient.portionId,
          mealCategory: effectiveCat,
          consumedAt,
          dateKey,
          rawInputText: `${mealItem.meal.name}: ${ingredient.quantity} ${ingredient.unit} ${foodItem.food.name}`,
          source: 'saved_meal',
        });
        builtEntries.push(b);
        if (b.entry.conversionStatus === 'unconverted') {
          needsConfirm = true;
        }
      }
    }

    try {
      await onCommitTransaction({
        transactionId: txId,
        rawInputText: `Saved Meal: ${mealItem.meal.name}`,
        source: 'saved_meal',
        builtEntries,
      });
      if (needsConfirm) {
        // Still saved cleanly, user can edit any unconverted/removed item in Today
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not log saved meal.');
      setSubmitting(false);
    }
  };

  const handleParseSubmit = async () => {
    const trimmed = inputText.trim();
    if (!trimmed) {
      setError('Type one or more foods, or pick a favorite / saved meal below.');
      return;
    }
    setError(null);
    const parsed = parseFoodEntryText(trimmed, foods);
    if (parsed.lines.length === 0) {
      setError('No food items found. Enter e.g. "1 tortilla" or "0.5 oz mortadella".');
      return;
    }

    const txId = makeId();
    pendingTxIdRef.current = txId;
    setRawSubmittedText(trimmed);

    const newDrafts: DraftLine[] = parsed.lines.map((line) => ({
      id: makeId(),
      rawLine: line.rawLine,
      foodId: line.matchedFood?.food.id ?? null,
      foodQuery: line.foodQuery,
      quantity: line.quantity !== null ? String(line.quantity) : '',
      unit: line.unit ?? line.matchedFood?.food.servingUnit ?? '',
      portionId: null,
      mealCategory: line.mealCategory ?? mealCategory,
      manualCalories: '',
      manualProtein: '',
      manualCarbs: '',
      manualFat: '',
      manualFiber: '',
      manualSodium: '',
      issues: line.issues,
      candidates: line.candidateMatches,
    }));

    // Smart confirmation (FR-012): verified foods with exact/known portions & no warnings save immediately
    let requiresConfirm = false;
    const readyEntries: Array<{
      entry: FoodLogEntryRecord;
      snapshots: EntryNutrientSnapshotRecord[];
    }> = [];

    for (const draft of newDrafts) {
      const ev = evaluateDraft(draft);
      if (
        !ev.matched ||
        !ev.built ||
        ev.matched.food.verificationStatus !== 'verified' ||
        ev.built.entry.conversionStatus === 'unconverted' ||
        ev.built.entry.completenessStatus !== 'complete' ||
        ev.reasons.length > 0 ||
        draft.issues.length > 0
      ) {
        requiresConfirm = true;
        break;
      }
      readyEntries.push(ev.built);
    }

    if (!requiresConfirm && readyEntries.length === newDrafts.length) {
      setSubmitting(true);
      try {
        await onCommitTransaction({
          transactionId: txId,
          rawInputText: trimmed,
          source: 'text_parse',
          builtEntries: readyEntries,
        });
        onClose();
        return;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to save entries.');
      } finally {
        setSubmitting(false);
      }
    }

    setDrafts(newDrafts);
    setStep('confirm');
  };

  const handleConfirmSave = async () => {
    if (submitting) return;
    setError(null);

    const builtEntries: Array<{
      entry: FoodLogEntryRecord;
      snapshots: EntryNutrientSnapshotRecord[];
    }> = [];
    const consumedAt = buildIsoForDateKey(dateKey);

    for (const draft of drafts) {
      const qty = Number(draft.quantity);
      if (!Number.isFinite(qty) || qty <= 0) {
        setError(`Enter a valid quantity for "${draft.foodQuery || draft.rawLine}".`);
        return;
      }
      const matched = draft.foodId ? foods.find((f) => f.food.id === draft.foodId) : null;
      if (matched) {
        builtEntries.push(
          buildFoodLogEntry({
            transactionId: pendingTxIdRef.current,
            food: matched.food,
            foodNutrients: matched.nutrients,
            portions: matched.portions,
            quantity: qty,
            unit: draft.unit.trim() || matched.food.servingUnit,
            portionId: draft.portionId,
            mealCategory: draft.mealCategory,
            consumedAt,
            dateKey,
            rawInputText: rawSubmittedText ?? draft.rawLine,
            source: 'text_parse',
          })
        );
      } else {
        const manualNutrients: Record<string, number | null> = {};
        const addIfSet = (id: string, raw: string) => {
          const t = raw.trim();
          if (!t) return;
          const v = Number(t);
          if (Number.isFinite(v) && v >= 0) manualNutrients[id] = v;
        };
        addIfSet('calories', draft.manualCalories);
        addIfSet('protein', draft.manualProtein);
        addIfSet('carbs', draft.manualCarbs);
        addIfSet('fat', draft.manualFat);
        addIfSet('fiber', draft.manualFiber);
        addIfSet('sodium', draft.manualSodium);

        builtEntries.push(
          buildUnknownFoodEntry({
            transactionId: pendingTxIdRef.current,
            name: draft.foodQuery.trim() || draft.rawLine,
            quantity: qty,
            unit: draft.unit.trim() || 'serving',
            mealCategory: draft.mealCategory,
            consumedAt,
            dateKey,
            rawInputText: rawSubmittedText ?? draft.rawLine,
            manualNutrients,
          })
        );
      }
    }

    setSubmitting(true);
    try {
      await onCommitTransaction({
        transactionId: pendingTxIdRef.current,
        rawInputText: rawSubmittedText,
        source: 'text_parse',
        builtEntries,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save entry.');
      setSubmitting(false);
    }
  };

  const updateDraft = (id: string, patch: Partial<DraftLine>) => {
    setDrafts((prev) => prev.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  };

  if (step === 'confirm') {
    return (
      <Sheet
        title="Confirm Food Entry"
        onClose={onClose}
        footer={
          <>
            <button type="button" className="btn" onClick={() => setStep('entry')}>
              Back
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={submitting}
              onClick={handleConfirmSave}
            >
              {submitting ? 'Saving…' : `Save ${drafts.length} ${drafts.length === 1 ? 'Item' : 'Items'}`}
            </button>
          </>
        }
      >
        {error && <div className="callout callout-danger">{error}</div>}
        {rawSubmittedText && (
          <div className="callout callout-info small">
            <strong>Original text preserved:</strong>
            <div style={{ whiteSpace: 'pre-wrap', marginTop: '2px' }}>{rawSubmittedText}</div>
          </div>
        )}

        {drafts.map((draft) => {
          const ev = evaluateDraft(draft);
          const cal = ev.built?.snapshots.find((s) => s.nutrientId === 'calories')?.amount;
          return (
            <div className="panel" key={draft.id}>
              <div className="flex-between" style={{ marginBottom: '0.45rem' }}>
                <strong>{ev.matched ? ev.matched.food.name : draft.foodQuery}</strong>
                {cal !== undefined && (
                  <span className="badge badge-info">{formatNutrientValue(cal, 0)} kcal</span>
                )}
              </div>

              {ev.reasons.length > 0 && (
                <div className="callout callout-warning small" style={{ marginBottom: '0.6rem' }}>
                  {ev.reasons.map((r, i) => (
                    <div key={i}>• {r}</div>
                  ))}
                </div>
              )}

              <div className="field">
                <label htmlFor={`match-${draft.id}`}>Match to Library Food</label>
                <select
                  id={`match-${draft.id}`}
                  className="select"
                  value={draft.foodId ?? '__unknown__'}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '__unknown__') {
                      updateDraft(draft.id, { foodId: null, portionId: null });
                    } else {
                      const f = foods.find((x) => x.food.id === val);
                      updateDraft(draft.id, {
                        foodId: val,
                        unit: draft.unit || f?.food.servingUnit || 'serving',
                        issues: [],
                      });
                    }
                  }}
                >
                  <option value="__unknown__">Save as unlinked / incomplete entry</option>
                  {foods.map((f) => (
                    <option key={f.food.id} value={f.food.id}>
                      {f.food.name}
                      {f.food.brand ? ` (${f.food.brand})` : ''} — {f.food.verificationStatus}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field-row-3">
                <div className="field">
                  <label htmlFor={`qty-${draft.id}`}>Qty *</label>
                  <input
                    id={`qty-${draft.id}`}
                    className="input"
                    type="number"
                    inputMode="decimal"
                    min="0.001"
                    step="any"
                    value={draft.quantity}
                    onChange={(e) => updateDraft(draft.id, { quantity: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label htmlFor={`unit-${draft.id}`}>Unit</label>
                  <input
                    id={`unit-${draft.id}`}
                    className="input"
                    value={draft.unit}
                    onChange={(e) => updateDraft(draft.id, { unit: e.target.value, portionId: null })}
                    placeholder="oz, g, slice…"
                  />
                </div>
                <div className="field">
                  <label htmlFor={`cat-${draft.id}`}>Category</label>
                  <select
                    id={`cat-${draft.id}`}
                    className="select"
                    value={draft.mealCategory}
                    onChange={(e) =>
                      updateDraft(draft.id, { mealCategory: e.target.value as MealCategory })
                    }
                  >
                    <option value="uncategorized">None</option>
                    <option value="breakfast">Breakfast</option>
                    <option value="lunch">Lunch</option>
                    <option value="dinner">Dinner</option>
                    <option value="snack">Snack</option>
                  </select>
                </div>
              </div>

              {!ev.matched && (
                <>
                  <div className="small muted" style={{ marginBottom: '0.45rem' }}>
                    Optional nutrition for this one-time entry (leave blank to save incomplete):
                  </div>
                  <div className="field-row-3">
                    <div className="field">
                      <label htmlFor={`mc-${draft.id}`}>kcal</label>
                      <input
                        id={`mc-${draft.id}`}
                        className="input"
                        type="number"
                        inputMode="decimal"
                        placeholder="—"
                        value={draft.manualCalories}
                        onChange={(e) => updateDraft(draft.id, { manualCalories: e.target.value })}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor={`mp-${draft.id}`}>Protein (g)</label>
                      <input
                        id={`mp-${draft.id}`}
                        className="input"
                        type="number"
                        inputMode="decimal"
                        placeholder="—"
                        value={draft.manualProtein}
                        onChange={(e) => updateDraft(draft.id, { manualProtein: e.target.value })}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor={`mcb-${draft.id}`}>Carbs (g)</label>
                      <input
                        id={`mcb-${draft.id}`}
                        className="input"
                        type="number"
                        inputMode="decimal"
                        placeholder="—"
                        value={draft.manualCarbs}
                        onChange={(e) => updateDraft(draft.id, { manualCarbs: e.target.value })}
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      onClose();
                      onCreateManualFood(draft.foodQuery);
                    }}
                  >
                    + Create "{draft.foodQuery}" in Personal Library instead
                  </button>
                </>
              )}
            </div>
          );
        })}
      </Sheet>
    );
  }

  return (
    <Sheet
      title="Quick Add Food"
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            className="btn btn-sm"
            style={{ marginRight: 'auto' }}
            onClick={() => {
              onClose();
              onCreateManualFood('');
            }}
          >
            + New Food
          </button>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={submitting}
            onClick={handleParseSubmit}
          >
            {submitting ? 'Saving…' : 'Parse & Log'}
          </button>
        </>
      }
    >
      {error && <div className="callout callout-danger">{error}</div>}

      <div className="field">
        <label htmlFor="quick-add-input">Describe what you ate (one or multiple lines)</label>
        <textarea
          id="quick-add-input"
          className="textarea"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder={'Lunch:\n1 La Banderita flour tortilla\n0.5 oz mortadella\n3 oz red butter lettuce'}
          autoFocus
        />
        <span className="field-hint">
          Supports decimals, fractions (1/2, 1.5), abbreviations (oz, g, tbsp), and meal headers. No internet needed.
        </span>
      </div>

      {searchResults.length > 0 && (
        <div className="section">
          <div className="section-header">
            <h3 className="section-title small">Suggestions (local only)</h3>
          </div>
          <div className="chip-row">
            {searchResults.map((res) =>
              res.kind === 'food' ? (
                <button
                  key={`s-f-${res.foodWithDetails.food.id}-${res.reason}`}
                  type="button"
                  className="chip"
                  onClick={() => {
                    const lines = inputText.split(/\r?\n/);
                    const f = res.foodWithDetails.food;
                    lines[lines.length - 1] = `${f.servingSize} ${f.servingUnit} ${f.name}`;
                    setInputText(lines.join('\n'));
                  }}
                >
                  {res.foodWithDetails.food.name}{' '}
                  <span className="muted small">· {res.reason}</span>
                </button>
              ) : (
                <button
                  key={`s-m-${res.mealWithItems.meal.id}`}
                  type="button"
                  className="chip"
                  onClick={() => handleQuickLogMeal(res.mealWithItems)}
                >
                  Meal: {res.mealWithItems.meal.name}
                </button>
              )
            )}
          </div>
        </div>
      )}

      <div className="field">
        <label htmlFor="quick-add-cat">Optional Category</label>
        <select
          id="quick-add-cat"
          className="select"
          value={mealCategory}
          onChange={(e) => setMealCategory(e.target.value as MealCategory)}
        >
          <option value="uncategorized">Uncategorized (default)</option>
          <option value="breakfast">Breakfast</option>
          <option value="lunch">Lunch</option>
          <option value="dinner">Dinner</option>
          <option value="snack">Snack</option>
        </select>
      </div>

      {favorites.length > 0 && (
        <div className="section">
          <h3 className="section-title small" style={{ marginBottom: '0.45rem' }}>
            Favorites (one-tap log)
          </h3>
          <div className="chip-row">
            {favorites.map((item) => (
              <button
                key={item.food.id}
                type="button"
                className="chip"
                disabled={submitting}
                onClick={() => handleQuickLogFavorite(item)}
              >
                {item.favorite?.defaultQuantity} {item.favorite?.defaultUnit} {item.food.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {savedMeals.length > 0 && (
        <div className="section">
          <h3 className="section-title small" style={{ marginBottom: '0.45rem' }}>
            Saved Meals (one-tap log)
          </h3>
          <ul className="list">
            {savedMeals.map((m) => (
              <li className="list-row" key={m.meal.id}>
                <div className="row-main">
                  <div className="row-title">{m.meal.name}</div>
                  <div className="row-meta">{m.items.length} ingredients</div>
                </div>
                <button
                  type="button"
                  className="btn btn-sm btn-secondary"
                  disabled={submitting}
                  onClick={() => handleQuickLogMeal(m)}
                >
                  Log Meal
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Sheet>
  );
}
