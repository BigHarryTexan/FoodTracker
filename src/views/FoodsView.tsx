import { useMemo, useState } from 'react';
import { formatNutrientValue } from '../domain/nutrients';
import type { FoodWithDetails, SavedMealWithItems } from '../domain/types';

interface FoodsViewProps {
  foods: FoodWithDetails[];
  savedMeals: SavedMealWithItems[];
  onAddFood: () => void;
  onEditFood: (food: FoodWithDetails) => void;
  onToggleFavorite: (food: FoodWithDetails) => void;
  onReorderFavorites: (orderedFavIds: string[]) => void;
  onAddMeal: () => void;
  onEditMeal: (meal: SavedMealWithItems) => void;
  onLogMeal: (meal: SavedMealWithItems) => void;
}

export function FoodsView({
  foods,
  savedMeals,
  onAddFood,
  onEditFood,
  onToggleFavorite,
  onReorderFavorites,
  onAddMeal,
  onEditMeal,
  onLogMeal,
}: FoodsViewProps) {
  const [tab, setTab] = useState<'library' | 'favorites' | 'meals'>('library');
  const [query, setQuery] = useState('');

  const filteredFoods = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return foods;
    return foods.filter(
      (f) =>
        f.food.nameLower.includes(q) ||
        f.food.brandLower.includes(q) ||
        f.food.aliases.some((a) => a.toLowerCase().includes(q))
    );
  }, [foods, query]);

  const favorites = useMemo(
    () =>
      foods
        .filter((f) => f.favorite !== null)
        .sort((a, b) => (a.favorite?.sortOrder ?? 0) - (b.favorite?.sortOrder ?? 0)),
    [foods]
  );

  const moveFavorite = (index: number, delta: -1 | 1) => {
    const next = [...favorites];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    const temp = next[index];
    next[index] = next[target];
    next[target] = temp;
    onReorderFavorites(next.map((f) => f.favorite!.id));
  };

  return (
    <div>
      <div className="tabs" role="tablist" aria-label="Food library sections">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'library'}
          className="tab-btn"
          onClick={() => setTab('library')}
        >
          Library ({foods.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'favorites'}
          className="tab-btn"
          onClick={() => setTab('favorites')}
        >
          Favorites ({favorites.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'meals'}
          className="tab-btn"
          onClick={() => setTab('meals')}
        >
          Meals ({savedMeals.length})
        </button>
      </div>

      {tab === 'library' && (
        <section className="section">
          <div className="flex-between" style={{ marginBottom: '0.75rem' }}>
            <input
              type="search"
              className="input"
              style={{ flex: 1 }}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search foods, brands, or aliases…"
              aria-label="Search personal food library"
            />
            <button type="button" className="btn btn-primary" onClick={onAddFood}>
              + Add
            </button>
          </div>

          {filteredFoods.length === 0 ? (
            <div className="empty-state">
              <p><strong>{foods.length === 0 ? 'Your food library is empty.' : 'No matching foods.'}</strong></p>
              <p className="small">
                {foods.length === 0
                  ? 'Add foods you eat regularly with label values, or load optional sample data in Settings to explore.'
                  : 'Try another search term or add a new food record.'}
              </p>
            </div>
          ) : (
            <ul className="list">
              {filteredFoods.map((item) => (
                <li className="list-row" key={item.food.id}>
                  <button
                    type="button"
                    className="list-row-btn"
                    onClick={() => onEditFood(item)}
                  >
                    <div className="row-main">
                      <div className="row-title">
                        {item.food.name}
                        {item.food.brand && (
                          <span className="muted small"> · {item.food.brand}</span>
                        )}
                      </div>
                      <div className="row-meta">
                        <span>
                          {item.food.servingSize} {item.food.servingUnit}
                        </span>
                        <span
                          className={`badge ${
                            item.food.verificationStatus === 'verified'
                              ? 'badge-complete'
                              : 'badge-warning'
                          }`}
                        >
                          {item.food.verificationStatus === 'verified'
                            ? '✓ Verified'
                            : item.food.verificationStatus}
                        </span>
                        {item.portions.length > 0 && (
                          <span>{item.portions.length} custom portion(s)</span>
                        )}
                      </div>
                    </div>
                    <div className="row-value">
                      {item.nutrients.calories !== undefined
                        ? formatNutrientValue(item.nutrients.calories, 0)
                        : '—'}
                      <span className="row-subvalue">kcal</span>
                    </div>
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => onToggleFavorite(item)}
                    aria-label={
                      item.favorite
                        ? `Remove ${item.food.name} from favorites`
                        : `Add ${item.food.name} to favorites`
                    }
                    title={item.favorite ? 'Remove from favorites' : 'Add to favorites'}
                  >
                    {item.favorite ? '★' : '☆'}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {tab === 'favorites' && (
        <section className="section">
          {favorites.length === 0 ? (
            <div className="empty-state">
              <p><strong>No favorites yet.</strong></p>
              <p className="small">Tap ☆ on any food in your Library to pin it for one-tap logging.</p>
            </div>
          ) : (
            <ul className="list">
              {favorites.map((item, idx) => (
                <li className="list-row" key={item.food.id}>
                  <button
                    type="button"
                    className="list-row-btn"
                    onClick={() => onEditFood(item)}
                  >
                    <div className="row-main">
                      <div className="row-title">{item.food.name}</div>
                      <div className="row-meta">
                        <span>
                          Default: {item.favorite?.defaultQuantity} {item.favorite?.defaultUnit}
                        </span>
                      </div>
                    </div>
                  </button>
                  <div className="flex-row" style={{ flexWrap: 'nowrap' }}>
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={idx === 0}
                      onClick={() => moveFavorite(idx, -1)}
                      aria-label={`Move ${item.food.name} up`}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={idx === favorites.length - 1}
                      onClick={() => moveFavorite(idx, 1)}
                      aria-label={`Move ${item.food.name} down`}
                    >
                      ↓
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {tab === 'meals' && (
        <section className="section">
          <div className="flex-between" style={{ marginBottom: '0.75rem' }}>
            <h2 className="section-title">Saved Meals</h2>
            <button type="button" className="btn btn-primary btn-sm" onClick={onAddMeal}>
              + New Meal
            </button>
          </div>

          {savedMeals.length === 0 ? (
            <div className="empty-state">
              <p><strong>No saved meals yet.</strong></p>
              <p className="small">Group repeat foods together for one-tap logging.</p>
            </div>
          ) : (
            <ul className="list">
              {savedMeals.map((m) => (
                <li className="list-row" key={m.meal.id}>
                  <button
                    type="button"
                    className="list-row-btn"
                    onClick={() => onEditMeal(m)}
                  >
                    <div className="row-main">
                      <div className="row-title">{m.meal.name}</div>
                      <div className="row-meta">
                        <span>{m.items.length} ingredients</span>
                        {m.meal.defaultMealCategory && (
                          <span>{m.meal.defaultMealCategory}</span>
                        )}
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => onLogMeal(m)}
                  >
                    Log
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
