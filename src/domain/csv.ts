/* Excel-Compatible CSV Export (FR-016) — UTF-8 BOM + Formula-Injection Protection */

import { getLocalTimeString } from './dates';
import { formatCsvNumber } from './nutrients';
import type { EntryWithSnapshots } from './types';

export const CSV_HEADERS = [
  'Entry ID',
  'Date',
  'Time',
  'Meal Category',
  'Food Name',
  'Brand',
  'Quantity',
  'Unit',
  'Calories',
  'Protein',
  'Carbohydrates',
  'Fat',
  'Fiber',
  'Sodium',
  'Verification Status',
  'Completeness Indicators',
  'Archived Status',
] as const;

/**
 * Safely escapes a CSV cell per RFC 4180 and neutralizes spreadsheet formula injection
 * when text begins with =, +, -, @, tab, or carriage return.
 */
export function escapeCsvCell(value: string | number | boolean | null | undefined, isNumeric = false): string {
  if (value === null || value === undefined) return '';
  let str = String(value);
  if (!isNumeric && /^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export interface CsvExportOptions {
  startDateKey?: string;
  endDateKey?: string;
  includeArchived?: boolean;
  includeBom?: boolean;
}

export function generateEntriesCsv(
  entries: EntryWithSnapshots[],
  options: CsvExportOptions = {}
): string {
  const { startDateKey, endDateKey, includeArchived = false, includeBom = true } = options;

  const filtered = entries
    .filter(({ entry }) => {
      if (!includeArchived && entry.isArchived) return false;
      if (startDateKey && entry.dateKey < startDateKey) return false;
      if (endDateKey && entry.dateKey > endDateKey) return false;
      return true;
    })
    .sort((a, b) => a.entry.consumedAt.localeCompare(b.entry.consumedAt));

  const lines: string[] = [CSV_HEADERS.map((h) => escapeCsvCell(h)).join(',')];

  for (const { entry, nutrients } of filtered) {
    const completenessParts: string[] = [entry.completenessStatus];
    if (entry.conversionStatus === 'unconverted') completenessParts.push('unconverted_portion');
    if (entry.isApproximate) completenessParts.push('approximate');
    if (entry.missingNutrientIds.length > 0) {
      completenessParts.push(`missing:${entry.missingNutrientIds.join('|')}`);
    }

    const row = [
      escapeCsvCell(entry.id),
      escapeCsvCell(entry.dateKey),
      escapeCsvCell(getLocalTimeString(entry.consumedAt)),
      escapeCsvCell(entry.mealCategory),
      escapeCsvCell(entry.foodNameSnapshot),
      escapeCsvCell(entry.brandSnapshot),
      escapeCsvCell(formatCsvNumber(entry.consumedQuantity), true),
      escapeCsvCell(entry.consumedUnit),
      escapeCsvCell(formatCsvNumber(nutrients.calories?.amount), true),
      escapeCsvCell(formatCsvNumber(nutrients.protein?.amount), true),
      escapeCsvCell(formatCsvNumber(nutrients.carbs?.amount), true),
      escapeCsvCell(formatCsvNumber(nutrients.fat?.amount), true),
      escapeCsvCell(formatCsvNumber(nutrients.fiber?.amount), true),
      escapeCsvCell(formatCsvNumber(nutrients.sodium?.amount), true),
      escapeCsvCell(entry.verificationStatusSnapshot),
      escapeCsvCell(completenessParts.join('; ')),
      escapeCsvCell(entry.isArchived ? 'archived' : 'active'),
    ];
    lines.push(row.join(','));
  }

  const content = lines.join('\r\n');
  return includeBom ? `\uFEFF${content}` : content;
}
