/* Local Context-Aware Search (FR-013) — Personal Data Only */

import type { EntryWithSnapshots, FoodWithDetails, SavedMealWithItems } from './types';

export interface SearchResultFood {
  kind: 'food';
  foodWithDetails: FoodWithDetails;
  reason: 'Exact match' | 'Verified' | 'Favorite' | 'Frequent' | 'Recent' | 'Paired before' | 'Match';
  rank: number;
}

export interface SearchResultMeal {
  kind: 'meal';
  mealWithItems: SavedMealWithItems;
  reason: 'Saved meal' | 'Contains match';
  rank: number;
}

export type ContextSearchResult = SearchResultFood | SearchResultMeal;

export function searchLocalLibrary(
  query: string,
  library: FoodWithDetails[],
  meals: SavedMealWithItems[],
  recentEntries: EntryWithSnapshots[],
  limit = 20
): ContextSearchResult[] {
  const q = query.trim().toLowerCase();

  // Compute frequency, recency, and co-occurrence (same transactionId or dateKey)
  const frequency = new Map<string, number>();
  const lastConsumed = new Map<string, string>();
  const byTx = new Map<string, Set<string>>();

  for (const { entry } of recentEntries) {
    if (!entry.foodId) continue;
    frequency.set(entry.foodId, (frequency.get(entry.foodId) ?? 0) + 1);
    const prev = lastConsumed.get(entry.foodId);
    if (!prev || entry.consumedAt > prev) {
      lastConsumed.set(entry.foodId, entry.consumedAt);
    }
    const set = byTx.get(entry.transactionId) ?? new Set<string>();
    set.add(entry.foodId);
    byTx.set(entry.transactionId, set);
  }

  const matchedFoodIds = new Set<string>();
  const foodResults: SearchResultFood[] = [];

  for (const item of library) {
    const f = item.food;
    const nameMatch = f.nameLower.includes(q);
    const brandMatch = f.brandLower.includes(q);
    const aliasMatch = f.aliases.some((a) => a.toLowerCase().includes(q));
    const exactMatch =
      q.length > 0 &&
      (f.nameLower === q ||
        `${f.brandLower} ${f.nameLower}`.trim() === q ||
        f.aliases.some((a) => a.toLowerCase() === q));

    if (q.length > 0 && !nameMatch && !brandMatch && !aliasMatch) {
      continue;
    }

    matchedFoodIds.add(f.id);
    const freq = frequency.get(f.id) ?? 0;
    const recentIso = lastConsumed.get(f.id);
    const isVerified = f.verificationStatus === 'verified';
    const isFav = Boolean(item.favorite);

    // Strictly honor FR-013 priority order:
    // 1. Exact personal-library matches
    // 2. Verified foods
    // 3. Favorites
    // 4. Frequently consumed foods
    // 5. Recently consumed foods
    let rank = 100;
    let reason: SearchResultFood['reason'] = 'Match';

    if (exactMatch) {
      rank = 600;
      reason = 'Exact match';
    } else if (isVerified) {
      rank = 500;
      reason = 'Verified';
    } else if (isFav) {
      rank = 400;
      reason = 'Favorite';
    } else if (freq >= 2) {
      rank = 300;
      reason = 'Frequent';
    } else if (recentIso) {
      rank = 200;
      reason = 'Recent';
    }

    // Small tie-breakers within tier
    if (isFav) rank += 20;
    rank += Math.min(15, freq);
    if (recentIso) rank += 3;

    foodResults.push({ kind: 'food', foodWithDetails: item, reason, rank });
  }

  // Co-occurring foods (e.g. searching "Mortadella" suggests tortilla & lettuce logged with it)
  if (q.length >= 2 && matchedFoodIds.size > 0) {
    const coOccur = new Set<string>();
    for (const foodIds of byTx.values()) {
      const intersects = [...foodIds].some((id) => matchedFoodIds.has(id));
      if (intersects) {
        for (const id of foodIds) {
          if (!matchedFoodIds.has(id)) coOccur.add(id);
        }
      }
    }
    for (const item of library) {
      if (coOccur.has(item.food.id)) {
        foodResults.push({
          kind: 'food',
          foodWithDetails: item,
          reason: 'Paired before',
          rank: 90,
        });
      }
    }
  }

  // Saved meals containing matching ingredients or matching name (FR-013 #6)
  const mealResults: SearchResultMeal[] = [];
  for (const m of meals) {
    const mealNameMatch = q.length === 0 || m.meal.nameLower.includes(q);
    const containsMatchedFood =
      q.length > 0 &&
      m.items.some(
        (it) =>
          (it.foodId && matchedFoodIds.has(it.foodId)) ||
          it.fallbackName.toLowerCase().includes(q)
      );

    if (mealNameMatch || containsMatchedFood) {
      mealResults.push({
        kind: 'meal',
        mealWithItems: m,
        reason: containsMatchedFood && !mealNameMatch ? 'Contains match' : 'Saved meal',
        rank: mealNameMatch ? 150 : 120,
      });
    }
  }

  const combined: ContextSearchResult[] = [...foodResults, ...mealResults];
  combined.sort((a, b) => {
    if (b.rank !== a.rank) return b.rank - a.rank;
    const nameA = a.kind === 'food' ? a.foodWithDetails.food.name : a.mealWithItems.meal.name;
    const nameB = b.kind === 'food' ? b.foodWithDetails.food.name : b.mealWithItems.meal.name;
    return nameA.localeCompare(nameB);
  });

  return combined.slice(0, limit);
}
