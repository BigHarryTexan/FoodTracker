import { useState } from 'react';
import { makeId } from '../domain/nutrition';
import type {
  FoodWithDetails,
  MealCategory,
  SavedMealItemRecord,
  SavedMealRecord,
  SavedMealWithItems,
} from '../domain/types';
import { Sheet } from './Sheet';

interface MealEditorSheetProps {
  existing?: SavedMealWithItems | null;
  foods: FoodWithDetails[];
  onSave: (meal: SavedMealRecord, items: SavedMealItemRecord[]) => Promise<void>;
  onDelete?: (mealId: string) => Promise<void>;
  onClose: () => void;
}

export function MealEditorSheet({
  existing,
  foods,
  onSave,
  onDelete,
  onClose,
}: MealEditorSheetProps) {
  const [name, setName] = useState(existing?.meal.name ?? '');
  const [description, setDescription] = useState(existing?.meal.description ?? '');
  const [defaultCat, setDefaultCat] = useState<MealCategory | ''>(
    existing?.meal.defaultMealCategory ?? ''
  );
  const [items, setItems] = useState<SavedMealItemRecord[]>(existing?.items ?? []);
  const [selectedFoodId, setSelectedFoodId] = useState(foods[0]?.food.id ?? '');
  const [itemQty, setItemQty] = useState('1');
  const [itemUnit, setItemUnit] = useState(foods[0]?.food.servingUnit ?? 'serving');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleFoodPick = (foodId: string) => {
    setSelectedFoodId(foodId);
    const found = foods.find((f) => f.food.id === foodId);
    if (found) {
      setItemQty(String(found.food.servingSize));
      setItemUnit(found.food.servingUnit);
    }
  };

  const handleAddItem = () => {
    const found = foods.find((f) => f.food.id === selectedFoodId);
    if (!found) {
      setError('Pick a food from your personal library first.');
      return;
    }
    const qty = Number(itemQty);
    if (!Number.isFinite(qty) || qty <= 0) {
      setError('Ingredient quantity must be positive.');
      return;
    }
    setError(null);
    setItems((prev) => [
      ...prev,
      {
        id: makeId(),
        savedMealId: existing?.meal.id ?? 'pending',
        foodId: found.food.id,
        fallbackName: found.food.name,
        quantity: qty,
        unit: itemUnit.trim() || found.food.servingUnit,
        portionId: null,
        sortOrder: prev.length,
      },
    ]);
  };

  const handleSave = async () => {
    if (!name.trim()) {
      setError('Meal name is required.');
      return;
    }
    if (items.length === 0) {
      setError('Add at least one ingredient.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const meal: SavedMealRecord = {
        id: existing?.meal.id ?? makeId(),
        name: name.trim(),
        nameLower: name.trim().toLowerCase(),
        description: description.trim(),
        defaultMealCategory: defaultCat || null,
        isSample: existing?.meal.isSample,
        createdAt: existing?.meal.createdAt ?? nowIso,
        updatedAt: nowIso,
      };
      await onSave(meal, items);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save meal.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      title={existing ? 'Edit Saved Meal' : 'New Saved Meal'}
      onClose={onClose}
      footer={
        <>
          {existing && onDelete && (
            <button
              type="button"
              className="btn btn-danger btn-sm"
              style={{ marginRight: 'auto' }}
              onClick={async () => {
                if (window.confirm(`Delete saved meal "${existing.meal.name}"? Past logs stay intact.`)) {
                  await onDelete(existing.meal.id);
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
          <button type="button" className="btn btn-primary" disabled={saving} onClick={handleSave}>
            {saving ? 'Saving…' : 'Save Meal'}
          </button>
        </>
      }
    >
      {error && <div className="callout callout-danger">{error}</div>}
      <div className="callout callout-info small">
        Updating a saved meal never changes previously logged meal history.
      </div>

      <div className="field">
        <label htmlFor="meal-name">Meal Name *</label>
        <input
          id="meal-name"
          className="input"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g., Mortadella Lettuce Wrap"
        />
      </div>

      <div className="field-row">
        <div className="field">
          <label htmlFor="meal-cat">Default Category</label>
          <select
            id="meal-cat"
            className="select"
            value={defaultCat}
            onChange={(e) => setDefaultCat(e.target.value as MealCategory | '')}
          >
            <option value="">None (ask / uncategorized)</option>
            <option value="breakfast">Breakfast</option>
            <option value="lunch">Lunch</option>
            <option value="dinner">Dinner</option>
            <option value="snack">Snack</option>
            <option value="uncategorized">Uncategorized</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="meal-desc">Notes</label>
          <input
            id="meal-desc"
            className="input"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Optional description"
          />
        </div>
      </div>

      <hr className="divider" />
      <h3 className="section-title" style={{ marginBottom: '0.5rem' }}>
        Ingredients
      </h3>
      {items.length > 0 ? (
        <ul className="list" style={{ marginBottom: '0.75rem' }}>
          {items.map((it, idx) => {
            const food = foods.find((f) => f.food.id === it.foodId);
            return (
              <li className="list-row" key={it.id}>
                <div className="row-main">
                  <div className="row-title">{food?.food.name ?? it.fallbackName}</div>
                  <div className="row-meta">
                    {it.quantity} {it.unit}
                    {!food ? ' (food removed from library)' : ''}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                >
                  Remove
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="small muted">No ingredients added yet.</p>
      )}

      {foods.length === 0 ? (
        <div className="callout callout-warning small">
          Add foods to your personal library first before building a saved meal.
        </div>
      ) : (
        <div className="panel">
          <div className="field">
            <label htmlFor="meal-add-food">Ingredient</label>
            <select
              id="meal-add-food"
              className="select"
              value={selectedFoodId}
              onChange={(e) => handleFoodPick(e.target.value)}
            >
              {foods.map((f) => (
                <option key={f.food.id} value={f.food.id}>
                  {f.food.name}
                  {f.food.brand ? ` (${f.food.brand})` : ''}
                </option>
              ))}
            </select>
          </div>
          <div className="field-row">
            <div className="field">
              <label htmlFor="meal-add-qty">Quantity</label>
              <input
                id="meal-add-qty"
                className="input"
                type="number"
                inputMode="decimal"
                min="0.001"
                step="any"
                value={itemQty}
                onChange={(e) => setItemQty(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="meal-add-unit">Unit</label>
              <input
                id="meal-add-unit"
                className="input"
                value={itemUnit}
                onChange={(e) => setItemUnit(e.target.value)}
              />
            </div>
          </div>
          <button type="button" className="btn btn-sm" onClick={handleAddItem}>
            + Add Ingredient
          </button>
        </div>
      )}
    </Sheet>
  );
}
