import type { NutrientDefinition } from './types';

export const PRIMARY_NUTRIENT_IDS = [
  'calories',
  'protein',
  'carbs',
  'fat',
  'fiber',
  'sodium',
] as const;

export const DEFAULT_NUTRIENTS: NutrientDefinition[] = [
  { id: 'calories', name: 'Calories', shortName: 'Calories', unit: 'kcal', isPrimary: true, displayOrder: 1, decimals: 0 },
  { id: 'protein', name: 'Protein', shortName: 'Protein', unit: 'g', isPrimary: true, displayOrder: 2, decimals: 1 },
  { id: 'carbs', name: 'Carbohydrates', shortName: 'Carbs', unit: 'g', isPrimary: true, displayOrder: 3, decimals: 1 },
  { id: 'fat', name: 'Fat', shortName: 'Fat', unit: 'g', isPrimary: true, displayOrder: 4, decimals: 1 },
  { id: 'fiber', name: 'Fiber', shortName: 'Fiber', unit: 'g', isPrimary: true, displayOrder: 5, decimals: 1 },
  { id: 'sodium', name: 'Sodium', shortName: 'Sodium', unit: 'mg', isPrimary: true, displayOrder: 6, decimals: 0 },
  { id: 'sugar_total', name: 'Total Sugar', shortName: 'Sugar', unit: 'g', isPrimary: false, displayOrder: 10, decimals: 1 },
  { id: 'sugar_added', name: 'Added Sugar', shortName: 'Added Sugar', unit: 'g', isPrimary: false, displayOrder: 11, decimals: 1 },
  { id: 'sat_fat', name: 'Saturated Fat', shortName: 'Sat Fat', unit: 'g', isPrimary: false, displayOrder: 12, decimals: 1 },
  { id: 'trans_fat', name: 'Trans Fat', shortName: 'Trans Fat', unit: 'g', isPrimary: false, displayOrder: 13, decimals: 1 },
  { id: 'cholesterol', name: 'Cholesterol', shortName: 'Chol.', unit: 'mg', isPrimary: false, displayOrder: 14, decimals: 0 },
  { id: 'potassium', name: 'Potassium', shortName: 'Potassium', unit: 'mg', isPrimary: false, displayOrder: 15, decimals: 0 },
  { id: 'calcium', name: 'Calcium', shortName: 'Calcium', unit: 'mg', isPrimary: false, displayOrder: 16, decimals: 0 },
  { id: 'iron', name: 'Iron', shortName: 'Iron', unit: 'mg', isPrimary: false, displayOrder: 17, decimals: 1 },
  { id: 'vitamin_d', name: 'Vitamin D', shortName: 'Vit D', unit: 'mcg', isPrimary: false, displayOrder: 18, decimals: 1 },
  { id: 'vitamin_c', name: 'Vitamin C', shortName: 'Vit C', unit: 'mg', isPrimary: false, displayOrder: 19, decimals: 1 },
  { id: 'vitamin_a', name: 'Vitamin A', shortName: 'Vit A', unit: 'mcg', isPrimary: false, displayOrder: 20, decimals: 0 },
];

export const NUTRIENT_MAP = new Map(DEFAULT_NUTRIENTS.map((n) => [n.id, n]));

export function formatNutrientValue(
  value: number | null | undefined,
  decimals = 1
): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return '—';
  }
  const factor = Math.pow(10, decimals);
  const rounded = Math.round((value + Number.EPSILON) * factor) / factor;
  if (decimals === 0) {
    return Math.round(rounded).toLocaleString();
  }
  // Drop trailing ".0" for cleaner display
  return Number.isInteger(rounded) ? rounded.toLocaleString() : rounded.toFixed(decimals);
}

export function formatCsvNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return '';
  }
  // Preserve decimal precision cleanly without floating-point noise (e.g. 0.30000000000000004)
  const rounded = Math.round((value + Number.EPSILON) * 10000) / 10000;
  return String(rounded);
}
