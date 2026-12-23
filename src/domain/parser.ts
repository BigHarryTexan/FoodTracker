/* Deterministic Natural-Language Text Parser (FR-001, FR-002) — No LLM, Zero Network */

import type { FoodWithDetails, MealCategory } from './types';
import { normalizeUnit } from './units';

export interface ParsedFoodLine {
  rawLine: string;
  mealCategory: MealCategory | null;
  quantity: number | null;
  unit: string | null;
  foodQuery: string;
  matchedFood: FoodWithDetails | null;
  candidateMatches: FoodWithDetails[];
  matchConfidence: 'exact' | 'alias' | 'partial' | 'ambiguous' | 'none';
  issues: string[];
}

export interface ParsedEntryResult {
  rawText: string;
  headerMealCategory: MealCategory | null;
  lines: ParsedFoodLine[];
}

const UNICODE_FRACTIONS: Record<string, string> = {
  '½': '1/2',
  '¼': '1/4',
  '¾': '3/4',
  '⅓': '1/3',
  '⅔': '2/3',
  '⅛': '1/8',
  '⅜': '3/8',
  '⅝': '5/8',
  '⅞': '7/8',
};

const WORD_NUMBERS: Record<string, number> = {
  a: 1,
  an: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  half: 0.5,
  quarter: 0.25,
  whole: 1,
};

const KNOWN_UNIT_TOKENS = [
  'fluid ounces',
  'fluid ounce',
  'fluid oz',
  'small serving',
  'medium serving',
  'large serving',
  'half package',
  'whole package',
  'fl oz',
  'floz',
  'tablespoons',
  'tablespoon',
  'teaspoons',
  'teaspoon',
  'milliliters',
  'milliliter',
  'millilitres',
  'millilitre',
  'milligrams',
  'milligram',
  'packages',
  'package',
  'handfuls',
  'handful',
  'servings',
  'serving',
  'ounces',
  'ounce',
  'pounds',
  'pound',
  'pieces',
  'piece',
  'slices',
  'slice',
  'grams',
  'gram',
  'liters',
  'liter',
  'litres',
  'litre',
  'bowls',
  'bowl',
  'cups',
  'cup',
  'tbsp',
  'tbs',
  'tsp',
  'pkg',
  'packs',
  'pack',
  'bags',
  'bag',
  'cans',
  'can',
  'bottles',
  'bottle',
  'box',
  'container',
  'pcs',
  'pc',
  'lbs',
  'lb',
  'gms',
  'gm',
  'oz',
  'ml',
  'mg',
  'srv',
  'g',
  'l',
];

const MEAL_HEADERS: Record<string, MealCategory> = {
  breakfast: 'breakfast',
  lunch: 'lunch',
  dinner: 'dinner',
  snack: 'snack',
  snacks: 'snack',
  uncategorized: 'uncategorized',
};

function replaceUnicodeFractions(text: string): string {
  let out = text;
  for (const [glyph, ascii] of Object.entries(UNICODE_FRACTIONS)) {
    out = out.replaceAll(glyph, ` ${ascii} `);
  }
  return out.replace(/\s+/g, ' ').trim();
}

function parseFractionOrNumber(token: string): number | null {
  const trimmed = token.trim();
  if (/^\d+\/\d+$/.test(trimmed)) {
    const [num, den] = trimmed.split('/').map(Number);
    if (den === 0) return null;
    return num / den;
  }
  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    const val = Number(trimmed);
    return Number.isFinite(val) ? val : null;
  }
  const lower = trimmed.toLowerCase();
  if (lower in WORD_NUMBERS) {
    return WORD_NUMBERS[lower];
  }
  return null;
}

function parseLeadingQuantity(input: string): {
  quantity: number | null;
  unitHint: string | null;
  rest: string;
} {
  let s = replaceUnicodeFractions(input);

  // Special everyday phrase patterns at start
  const halfPkgMatch = s.match(/^(half(?:\s+of)?(?:\s+a)?\s+(?:package|pkg|pack|bag|can|bottle|box|container))\b\s*(.*)$/i);
  if (halfPkgMatch) {
    return { quantity: 0.5, unitHint: 'package', rest: halfPkgMatch[2].trim() };
  }
  const wholePkgMatch = s.match(/^(whole|entire|full)\s+(?:a\s+)?(package|pkg|pack|bag|can|bottle|box|container)\b\s*(.*)$/i);
  if (wholePkgMatch) {
    return { quantity: 1, unitHint: 'package', rest: wholePkgMatch[3].trim() };
  }

  // Mixed number: e.g. "1 1/2 cups rice"
  const mixedMatch = s.match(/^(\d+)\s+(\d+\/\d+)\b\s*(.*)$/);
  if (mixedMatch) {
    const whole = Number(mixedMatch[1]);
    const frac = parseFractionOrNumber(mixedMatch[2]);
    if (frac !== null) {
      return { quantity: whole + frac, unitHint: null, rest: mixedMatch[3].trim() };
    }
  }

  // Fraction or decimal: "0.5 oz", "1/2 cup", "3 oz", "1.5 cups"
  const numMatch = s.match(/^(\d+(?:\.\d+)?|\d+\/\d+)\s*([a-zA-Z].*)?$/);
  if (numMatch) {
    const val = parseFractionOrNumber(numMatch[1]);
    if (val !== null) {
      return { quantity: val, unitHint: null, rest: (numMatch[2] ?? '').trim() };
    }
  }

  // Number word: "one tortilla", "half a tortilla", "a banana", "two slices cheese"
  const wordMatch = s.match(/^([a-zA-Z]+)(?:\s+of)?(?:\s+a|\s+an)?\s+(.+)$/i);
  if (wordMatch) {
    const word = wordMatch[1].toLowerCase();
    if (word in WORD_NUMBERS) {
      return { quantity: WORD_NUMBERS[word], unitHint: null, rest: wordMatch[2].trim() };
    }
  }

  return { quantity: null, unitHint: null, rest: s };
}

function parseLeadingUnit(rest: string): { unit: string | null; foodQuery: string } {
  const lower = rest.toLowerCase();
  for (const token of KNOWN_UNIT_TOKENS) {
    const regex = new RegExp(`^${token.replace(/\s+/g, '\\s+')}\\.?(?:\\s+of\\b)?\\s*(.*)$`, 'i');
    if (lower.startsWith(token)) {
      const m = rest.match(regex);
      if (m) {
        return { unit: normalizeUnit(token), foodQuery: (m[1] ?? '').trim() };
      }
    }
  }
  return { unit: null, foodQuery: rest.trim() };
}

function normalizeForMatch(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function matchFoodInLibrary(
  query: string,
  library: FoodWithDetails[]
): {
  matchedFood: FoodWithDetails | null;
  candidateMatches: FoodWithDetails[];
  confidence: 'exact' | 'alias' | 'partial' | 'ambiguous' | 'none';
} {
  const q = normalizeForMatch(query);
  if (!q) {
    return { matchedFood: null, candidateMatches: [], confidence: 'none' };
  }

  // 1. Exact name or "brand name" match
  const exactMatches = library.filter((item) => {
    const nameNorm = normalizeForMatch(item.food.name);
    const brandNorm = normalizeForMatch(item.food.brand);
    const fullNorm = brandNorm ? `${brandNorm} ${nameNorm}` : nameNorm;
    return nameNorm === q || fullNorm === q;
  });
  if (exactMatches.length === 1) {
    return { matchedFood: exactMatches[0], candidateMatches: exactMatches, confidence: 'exact' };
  }
  if (exactMatches.length > 1) {
    return { matchedFood: null, candidateMatches: exactMatches, confidence: 'ambiguous' };
  }

  // 2. Exact alias match
  const aliasMatches = library.filter((item) =>
    item.food.aliases.some((alias) => normalizeForMatch(alias) === q)
  );
  if (aliasMatches.length === 1) {
    return { matchedFood: aliasMatches[0], candidateMatches: aliasMatches, confidence: 'alias' };
  }
  if (aliasMatches.length > 1) {
    return { matchedFood: null, candidateMatches: aliasMatches, confidence: 'ambiguous' };
  }

  // 3. Token / substring match across name, brand, aliases
  const queryTokens = q.split(' ').filter((t) => t.length >= 2);
  const scored: Array<{ item: FoodWithDetails; score: number }> = [];

  for (const item of library) {
    const haystacks = [
      normalizeForMatch(`${item.food.brand} ${item.food.name}`),
      normalizeForMatch(item.food.name),
      ...item.food.aliases.map(normalizeForMatch),
    ];
    let bestScore = 0;
    for (const h of haystacks) {
      if (!h) continue;
      if (h.includes(q)) {
        bestScore = Math.max(bestScore, 80 - Math.min(30, h.length - q.length));
      } else if (q.includes(h) && h.length >= 3) {
        bestScore = Math.max(bestScore, 65);
      } else if (queryTokens.length > 0) {
        const hits = queryTokens.filter((t) => h.includes(t)).length;
        if (hits === queryTokens.length) {
          bestScore = Math.max(bestScore, 60);
        } else if (hits > 0) {
          const ratio = hits / queryTokens.length;
          if (ratio >= 0.5) {
            bestScore = Math.max(bestScore, Math.round(ratio * 50));
          }
        }
      }
    }
    if (bestScore > 0) {
      scored.push({
        item,
        score: bestScore + (item.food.verificationStatus === 'verified' ? 5 : 0),
      });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  if (scored.length === 0) {
    return { matchedFood: null, candidateMatches: [], confidence: 'none' };
  }

  const top = scored[0];
  const close = scored.filter((s) => top.score - s.score <= 8).slice(0, 5);
  if (close.length === 1 && top.score >= 55) {
    return {
      matchedFood: top.item,
      candidateMatches: [top.item],
      confidence: 'partial',
    };
  }
  return {
    matchedFood: null,
    candidateMatches: close.map((s) => s.item),
    confidence: 'ambiguous',
  };
}

export function parseFoodEntryText(
  rawText: string,
  library: FoodWithDetails[]
): ParsedEntryResult {
  const rawLines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  let headerMealCategory: MealCategory | null = null;
  const parsedLines: ParsedFoodLine[] = [];

  for (const originalLine of rawLines) {
    const cleanedLine = originalLine.replace(/^[-*•]\s+/, '').trim();
    if (!cleanedLine) continue;

    // Optional header line like "Lunch:" or "Breakfast:"
    const headerMatch = cleanedLine.match(/^([a-zA-Z]+):\s*(.*)$/);
    if (headerMatch) {
      const cat = MEAL_HEADERS[headerMatch[1].toLowerCase()];
      if (cat) {
        headerMealCategory = cat;
        if (!headerMatch[2].trim()) {
          continue;
        }
        // Inline food right after header, e.g. "Lunch: 1 tortilla"
        const inlineLine = headerMatch[2].trim();
        parsedLines.push(parseSingleLine(inlineLine, originalLine, cat, library));
        continue;
      }
    }

    parsedLines.push(parseSingleLine(cleanedLine, originalLine, headerMealCategory, library));
  }

  return {
    rawText,
    headerMealCategory,
    lines: parsedLines,
  };
}

function parseSingleLine(
  line: string,
  rawLine: string,
  mealCategory: MealCategory | null,
  library: FoodWithDetails[]
): ParsedFoodLine {
  const issues: string[] = [];
  const { quantity, unitHint, rest } = parseLeadingQuantity(line);

  let unit: string | null = unitHint;
  let foodQuery = rest;

  if (!unit) {
    const u = parseLeadingUnit(rest);
    unit = u.unit;
    foodQuery = u.foodQuery;
  }

  // Fallback: if no food query left after unit (e.g. "half a package"), preserve rest as query
  if (!foodQuery && unit) {
    foodQuery = line;
  }

  const match = matchFoodInLibrary(foodQuery || line, library);

  if (quantity === null) {
    issues.push('Quantity not detected — please enter amount.');
  }
  if (!unit && match.matchedFood) {
    // Keep unit null here unless user confirms or food has clear serving unit
    // UI will default the editable unit field to the food's servingUnit for quick confirmation
    issues.push(`Unit not specified — using "${match.matchedFood.food.servingUnit}" pending confirmation.`);
  } else if (!unit) {
    issues.push('Unit not specified.');
  }
  if (match.confidence === 'none') {
    issues.push('Food not found in personal library.');
  } else if (match.confidence === 'ambiguous') {
    issues.push('Multiple library foods match — please pick one.');
  }

  return {
    rawLine,
    mealCategory,
    quantity,
    unit,
    foodQuery: foodQuery || line,
    matchedFood: match.matchedFood,
    candidateMatches: match.candidateMatches,
    matchConfidence: match.confidence,
    issues,
  };
}
