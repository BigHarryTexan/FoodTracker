/* Hybrid Portion Units & Strict Conversions (FR-006, FR-007) */

import type { ConversionStatus, FoodRecord, PortionRecord } from './types';

export type UnitKind = 'weight' | 'volume' | 'count' | 'everyday';

export const GRAMS_PER_UNIT: Record<string, number> = {
  g: 1,
  mg: 0.001,
  oz: 28.349523125,
  lb: 453.59237,
};

export const ML_PER_UNIT: Record<string, number> = {
  ml: 1,
  l: 1000,
  tsp: 4.92892159375,
  tbsp: 14.78676478125,
  'fl oz': 29.5735295625,
  cup: 236.5882365,
};

const UNIT_ALIASES: Record<string, string> = {
  g: 'g',
  gm: 'g',
  gms: 'g',
  gram: 'g',
  grams: 'g',
  mg: 'mg',
  milligram: 'mg',
  milligrams: 'mg',
  oz: 'oz',
  ounce: 'oz',
  ounces: 'oz',
  lb: 'lb',
  lbs: 'lb',
  pound: 'lb',
  pounds: 'lb',
  ml: 'ml',
  milliliter: 'ml',
  milliliters: 'ml',
  millilitre: 'ml',
  millilitres: 'ml',
  l: 'l',
  liter: 'l',
  liters: 'l',
  litre: 'l',
  litres: 'l',
  'fl oz': 'fl oz',
  floz: 'fl oz',
  'fluid oz': 'fl oz',
  'fluid ounce': 'fl oz',
  'fluid ounces': 'fl oz',
  cup: 'cup',
  cups: 'cup',
  c: 'cup',
  tbsp: 'tbsp',
  tbs: 'tbsp',
  tablespoon: 'tbsp',
  tablespoons: 'tbsp',
  tsp: 'tsp',
  teaspoon: 'tsp',
  teaspoons: 'tsp',
  piece: 'piece',
  pieces: 'piece',
  pc: 'piece',
  pcs: 'piece',
  slice: 'slice',
  slices: 'slice',
  serving: 'serving',
  servings: 'serving',
  srv: 'serving',
  package: 'package',
  packages: 'package',
  pkg: 'package',
  pack: 'package',
  packs: 'package',
  bag: 'package',
  bags: 'package',
  can: 'package',
  cans: 'package',
  bottle: 'package',
  bottles: 'package',
  box: 'package',
  container: 'package',
  handful: 'handful',
  handfuls: 'handful',
  bowl: 'bowl',
  bowls: 'bowl',
  'small serving': 'small serving',
  'medium serving': 'medium serving',
  'large serving': 'large serving',
  'half package': 'half package',
  'whole package': 'whole package',
};

export const PRECISE_UNITS = [
  'g',
  'oz',
  'ml',
  'fl oz',
  'cup',
  'tbsp',
  'tsp',
  'piece',
  'serving',
  'package',
] as const;

export const EVERYDAY_UNITS = [
  'handful',
  'slice',
  'bowl',
  'small serving',
  'medium serving',
  'large serving',
  'half package',
  'whole package',
] as const;

export function normalizeUnit(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/\./g, '')
    .replace(/\s+/g, ' ');
  return UNIT_ALIASES[cleaned] ?? cleaned;
}

export function getUnitKind(unit: string): UnitKind {
  const norm = normalizeUnit(unit);
  if (norm in GRAMS_PER_UNIT) return 'weight';
  if (norm in ML_PER_UNIT) return 'volume';
  if ((EVERYDAY_UNITS as readonly string[]).includes(norm)) return 'everyday';
  return 'count';
}

export function isApproximateUnit(unit: string): boolean {
  const norm = normalizeUnit(unit);
  return (
    norm === 'handful' ||
    norm === 'bowl' ||
    norm === 'small serving' ||
    norm === 'medium serving' ||
    norm === 'large serving'
  );
}

export function convertWeight(amount: number, fromUnit: string, toUnit: string): number | null {
  const from = normalizeUnit(fromUnit);
  const to = normalizeUnit(toUnit);
  const f = GRAMS_PER_UNIT[from];
  const t = GRAMS_PER_UNIT[to];
  if (!f || !t) return null;
  return (amount * f) / t;
}

export function convertVolume(amount: number, fromUnit: string, toUnit: string): number | null {
  const from = normalizeUnit(fromUnit);
  const to = normalizeUnit(toUnit);
  const f = ML_PER_UNIT[from];
  const t = ML_PER_UNIT[to];
  if (!f || !t) return null;
  return (amount * f) / t;
}

export interface PortionConversionResult {
  scaleFactor: number | null;
  normalizedAmount: number | null;
  normalizedUnit: string | null;
  conversionStatus: ConversionStatus;
  isApproximate: boolean;
}

/**
 * Resolves how a consumed quantity + unit scales against a food's defined serving size.
 * STRICT RULE: Never assume density across foods. Never invent missing weights.
 */
export function resolveServingScale(
  food: FoodRecord,
  quantity: number,
  unit: string,
  portions: PortionRecord[] = [],
  explicitPortionId?: string | null
): PortionConversionResult {
  const consumedUnit = normalizeUnit(unit);
  const servingUnit = normalizeUnit(food.servingUnit);
  const approxBase = isApproximateUnit(consumedUnit);

  if (!Number.isFinite(quantity) || quantity <= 0 || !Number.isFinite(food.servingSize) || food.servingSize <= 0) {
    return {
      scaleFactor: null,
      normalizedAmount: null,
      normalizedUnit: null,
      conversionStatus: 'unconverted',
      isApproximate: approxBase,
    };
  }

  // 1. Check explicit custom portion ID first
  if (explicitPortionId) {
    const custom = portions.find((p) => p.id === explicitPortionId);
    if (custom && custom.equivalentAmount !== null && custom.equivalentUnit) {
      const scaledEquiv = (quantity / (custom.quantity || 1)) * custom.equivalentAmount;
      const equivResult = resolveServingScale(food, scaledEquiv, custom.equivalentUnit, []);
      if (equivResult.scaleFactor !== null) {
        return {
          ...equivResult,
          conversionStatus: 'custom',
          isApproximate: custom.isApproximate || approxBase,
        };
      }
    }
  }

  // 2. Match custom portion by unit or label
  const matchedPortion = portions.find(
    (p) =>
      normalizeUnit(p.unit) === consumedUnit ||
      p.label.trim().toLowerCase() === unit.trim().toLowerCase()
  );
  if (matchedPortion && matchedPortion.equivalentAmount !== null && matchedPortion.equivalentUnit) {
    const scaledEquiv = (quantity / (matchedPortion.quantity || 1)) * matchedPortion.equivalentAmount;
    const equivResult = resolveServingScale(food, scaledEquiv, matchedPortion.equivalentUnit, []);
    if (equivResult.scaleFactor !== null) {
      return {
        ...equivResult,
        conversionStatus: 'custom',
        isApproximate: matchedPortion.isApproximate || approxBase,
      };
    }
  }

  // 3. Direct unit match (e.g., "1 tortilla" vs serving "1 tortilla", "1 serving" vs "1 serving")
  if (consumedUnit === servingUnit || consumedUnit === 'serving') {
    const scale = consumedUnit === 'serving' ? quantity : quantity / food.servingSize;
    return {
      scaleFactor: scale,
      normalizedAmount:
        food.servingWeightGrams !== null
          ? scale * food.servingWeightGrams
          : food.servingVolumeMl !== null
            ? scale * food.servingVolumeMl
            : quantity,
      normalizedUnit:
        food.servingWeightGrams !== null
          ? 'g'
          : food.servingVolumeMl !== null
            ? 'ml'
            : consumedUnit,
      conversionStatus: 'direct_serving',
      isApproximate: approxBase,
    };
  }

  // Handle "half package" / "whole package" when food serving unit is package
  if (servingUnit === 'package') {
    if (consumedUnit === 'half package') {
      const scale = (0.5 * quantity) / food.servingSize;
      return {
        scaleFactor: scale,
        normalizedAmount: scale * (food.servingWeightGrams ?? food.servingSize),
        normalizedUnit: food.servingWeightGrams !== null ? 'g' : 'package',
        conversionStatus: 'direct_serving',
        isApproximate: false,
      };
    }
    if (consumedUnit === 'whole package') {
      const scale = quantity / food.servingSize;
      return {
        scaleFactor: scale,
        normalizedAmount: scale * (food.servingWeightGrams ?? food.servingSize),
        normalizedUnit: food.servingWeightGrams !== null ? 'g' : 'package',
        conversionStatus: 'direct_serving',
        isApproximate: false,
      };
    }
  }

  // 4. Weight-to-weight exact conversion
  const consumedGrams = convertWeight(quantity, consumedUnit, 'g');
  if (consumedGrams !== null) {
    if (food.servingWeightGrams !== null && food.servingWeightGrams > 0) {
      return {
        scaleFactor: consumedGrams / food.servingWeightGrams,
        normalizedAmount: consumedGrams,
        normalizedUnit: 'g',
        conversionStatus: 'exact',
        isApproximate: false,
      };
    }
    const servingGrams = convertWeight(food.servingSize, servingUnit, 'g');
    if (servingGrams !== null && servingGrams > 0) {
      return {
        scaleFactor: consumedGrams / servingGrams,
        normalizedAmount: consumedGrams,
        normalizedUnit: 'g',
        conversionStatus: 'exact',
        isApproximate: false,
      };
    }
  }

  // 5. Volume-to-volume exact conversion
  const consumedMl = convertVolume(quantity, consumedUnit, 'ml');
  if (consumedMl !== null) {
    if (food.servingVolumeMl !== null && food.servingVolumeMl > 0) {
      return {
        scaleFactor: consumedMl / food.servingVolumeMl,
        normalizedAmount: consumedMl,
        normalizedUnit: 'ml',
        conversionStatus: 'exact',
        isApproximate: false,
      };
    }
    const servingMl = convertVolume(food.servingSize, servingUnit, 'ml');
    if (servingMl !== null && servingMl > 0) {
      return {
        scaleFactor: consumedMl / servingMl,
        normalizedAmount: consumedMl,
        normalizedUnit: 'ml',
        conversionStatus: 'exact',
        isApproximate: false,
      };
    }
  }

  // 6. Food-specific weight ↔ volume bridge ONLY when BOTH servingWeightGrams and servingVolumeMl are recorded
  if (
    consumedGrams !== null &&
    food.servingWeightGrams !== null &&
    food.servingWeightGrams > 0
  ) {
    return {
      scaleFactor: consumedGrams / food.servingWeightGrams,
      normalizedAmount: consumedGrams,
      normalizedUnit: 'g',
      conversionStatus: 'exact',
      isApproximate: false,
    };
  }
  if (
    consumedMl !== null &&
    food.servingVolumeMl !== null &&
    food.servingVolumeMl > 0
  ) {
    return {
      scaleFactor: consumedMl / food.servingVolumeMl,
      normalizedAmount: consumedMl,
      normalizedUnit: 'ml',
      conversionStatus: 'exact',
      isApproximate: false,
    };
  }

  // 7. Reliable conversion unavailable — preserve description, do NOT invent weights!
  return {
    scaleFactor: null,
    normalizedAmount: null,
    normalizedUnit: null,
    conversionStatus: 'unconverted',
    isApproximate: approxBase,
  };
}
