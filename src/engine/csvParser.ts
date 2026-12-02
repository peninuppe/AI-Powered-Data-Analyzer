import Papa from 'papaparse';
import type { ColumnKind, ColumnProfile, ParsedDataset } from './types.ts';

const MISSING_TOKENS = new Set([
  '',
  'na',
  'n/a',
  'null',
  'none',
  'nan',
  'nil',
  'missing',
  'undefined',
  '-',
  '--',
  '?',
]);

const BOOLEAN_TOKENS = new Set(['true', 'false', 'yes', 'no', 'y', 'n', '0', '1']);

const CURRENCY_OR_NUMERIC_REGEX = /^[+-]?[$€£¥]?\s*\d{1,3}(?:,\d{3})*(?:\.\d+)?%?$|^[-+]?[$€£¥]?\s*\d+(?:\.\d+)?%?$/;
const STRICT_NUMBER_REGEX = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;
const DATE_REGEX =
  /^(?:\d{4}[-/]\d{1,2}[-/]\d{1,2}(?:[T\s]\d{1,2}:\d{2}(?::\d{2})?)?|\d{1,2}[-/]\d{1,2}[-/]\d{2,4}|[A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4})$/;

export function isMissingValue(raw: unknown): boolean {
  if (raw === null || raw === undefined) return true;
  const trimmed = String(raw).trim().toLowerCase();
  return MISSING_TOKENS.has(trimmed);
}

export function parseNumericValue(raw: unknown): number | null {
  if (isMissingValue(raw)) return null;
  const s = String(raw).trim();
  if (STRICT_NUMBER_REGEX.test(s)) {
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  }
  if (CURRENCY_OR_NUMERIC_REGEX.test(s)) {
    const stripped = s.replace(/[$€£¥,\s%]/g, '');
    if (!stripped) return null;
    const n = Number(stripped);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

export function isDateLike(raw: string): boolean {
  const s = raw.trim();
  if (!DATE_REGEX.test(s)) return false;
  const parsed = Date.parse(s);
  return !Number.isNaN(parsed);
}

function computeIqrOutlierCount(values: number[]): number {
  if (values.length < 4) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const q1 = quantileSorted(sorted, 0.25);
  const q3 = quantileSorted(sorted, 0.75);
  const iqr = q3 - q1;
  if (iqr === 0) return 0;
  const low = q1 - 1.5 * iqr;
  const high = q3 + 1.5 * iqr;
  let count = 0;
  for (const v of sorted) {
    if (v < low || v > high) count++;
  }
  return count;
}

export function quantileSorted(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0];
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sorted[base + 1] !== undefined) {
    return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  }
  return sorted[base];
}

export function validateCsvContent(csvText: string, fileName: string): { valid: boolean; error?: string } {
  const trimmed = csvText.replace(/^\uFEFF/, '').trim();
  if (!trimmed) {
    return { valid: false, error: `"${fileName}" is empty. Upload a CSV file containing headers and data rows.` };
  }
  const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    return {
      valid: false,
      error: `"${fileName}" must include a header row and at least one data row.`,
    };
  }
  const parsed = Papa.parse<Record<string, string>>(trimmed, {
    header: true,
    skipEmptyLines: true,
  });
  const fields = parsed.meta.fields?.filter((f) => f.trim().length > 0) ?? [];
  if (fields.length < 1) {
    return {
      valid: false,
      error: `"${fileName}" has no recognizable column headers.`,
    };
  }
  if (parsed.data.length === 0) {
    return {
      valid: false,
      error: `"${fileName}" contains headers but no parseable rows.`,
    };
  }
  return { valid: true };
}

export function parseCsvDataset(csvText: string, fileName: string): ParsedDataset {
  const cleanText = csvText.replace(/^\uFEFF/, '').trim();
  const validation = validateCsvContent(cleanText, fileName);
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  const parsed = Papa.parse<Record<string, string>>(cleanText, {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: (header) => header.trim(),
  });

  const headers = (parsed.meta.fields ?? []).map((h) => h.trim()).filter((h) => h.length > 0);
  const rows: Record<string, string>[] = parsed.data.map((row) => {
    const normalized: Record<string, string> = {};
    for (const h of headers) {
      const val = row[h];
      normalized[h] = val === undefined || val === null ? '' : String(val);
    }
    return normalized;
  });

  const rowCount = rows.length;
  const columnCount = headers.length;

  // Duplicate detection on exact canonical row signature
  const seenSignatures = new Set<string>();
  let duplicateRowCount = 0;
  for (const row of rows) {
    const sig = headers.map((h) => row[h] ?? '').join('\u001F');
    if (seenSignatures.has(sig)) {
      duplicateRowCount++;
    } else {
      seenSignatures.add(sig);
    }
  }

  let totalMissingCells = 0;
  const qualityIssues: string[] = [];
  const columns: ColumnProfile[] = [];

  for (const header of headers) {
    let missingCount = 0;
    let strictNumericCount = 0;
    let formattedNumericCount = 0;
    let dateCount = 0;
    let booleanCount = 0;
    let hasWhitespaceIssues = false;
    let hasCurrencyOrSymbolFormatting = false;

    const nonNullValues: string[] = [];
    const numericValues: number[] = [];
    const uniqueRaw = new Set<string>();
    const lowerToOriginals = new Map<string, Set<string>>();

    for (const row of rows) {
      const rawVal = row[header] ?? '';
      if (isMissingValue(rawVal)) {
        missingCount++;
        continue;
      }
      if (rawVal !== rawVal.trim() || /\s{2,}/.test(rawVal)) {
        hasWhitespaceIssues = true;
      }
      const trimmed = rawVal.trim();
      nonNullValues.push(trimmed);
      uniqueRaw.add(trimmed);

      const lower = trimmed.toLowerCase();
      if (!lowerToOriginals.has(lower)) {
        lowerToOriginals.set(lower, new Set());
      }
      lowerToOriginals.get(lower)!.add(trimmed);

      if (BOOLEAN_TOKENS.has(lower)) {
        booleanCount++;
      }

      if (STRICT_NUMBER_REGEX.test(trimmed)) {
        strictNumericCount++;
        const n = Number(trimmed);
        if (Number.isFinite(n)) numericValues.push(n);
      } else if (CURRENCY_OR_NUMERIC_REGEX.test(trimmed)) {
        formattedNumericCount++;
        hasCurrencyOrSymbolFormatting = true;
        const n = parseNumericValue(trimmed);
        if (n !== null) numericValues.push(n);
      } else if (isDateLike(trimmed)) {
        dateCount++;
      }
    }

    totalMissingCells += missingCount;
    const nonNullCount = nonNullValues.length;
    const missingPct = rowCount > 0 ? (missingCount / rowCount) * 100 : 0;

    // Infer column kind
    let kind: ColumnKind = 'text';
    if (nonNullCount > 0) {
      const strictNumRatio = strictNumericCount / nonNullCount;
      const anyNumRatio = (strictNumericCount + formattedNumericCount) / nonNullCount;
      const dateRatio = dateCount / nonNullCount;
      const boolRatio = booleanCount / nonNullCount;

      if (strictNumRatio >= 0.85) {
        // Distinguish 0/1 boolean vs continuous numeric
        const uniqueLower = new Set(nonNullValues.map((v) => v.toLowerCase()));
        if (
          uniqueLower.size <= 2 &&
          [...uniqueLower].every((v) => v === '0' || v === '1') &&
          /^(is_|has_|flag|active|churn|outcome|converted|success)/i.test(header)
        ) {
          kind = 'boolean';
        } else {
          kind = 'numeric';
        }
      } else if (anyNumRatio >= 0.85) {
        // Formatted currency/percentage strings — still numeric-formatted text if mixed,
        // mark as 'text' when uncleaned currency symbols are present so dtype conversion shows up!
        kind = hasCurrencyOrSymbolFormatting && strictNumRatio < 0.5 ? 'text' : 'numeric';
      } else if (dateRatio >= 0.85) {
        kind = 'date';
      } else if (boolRatio >= 0.9 && uniqueRaw.size <= 2) {
        kind = 'boolean';
      } else if (uniqueRaw.size <= Math.max(20, Math.floor(nonNullCount * 0.35))) {
        kind = 'categorical';
      } else {
        kind = 'text';
      }
    }

    let hasInconsistentCasing = false;
    if (kind === 'categorical' || kind === 'text') {
      for (const variants of lowerToOriginals.values()) {
        if (variants.size > 1) {
          hasInconsistentCasing = true;
          break;
        }
      }
    }

    const outlierCount = kind === 'numeric' ? computeIqrOutlierCount(numericValues) : 0;
    const numericMin = kind === 'numeric' && numericValues.length > 0 ? Math.min(...numericValues) : undefined;
    const numericMax = kind === 'numeric' && numericValues.length > 0 ? Math.max(...numericValues) : undefined;
    const numericMean =
      kind === 'numeric' && numericValues.length > 0
        ? numericValues.reduce((acc, v) => acc + v, 0) / numericValues.length
        : undefined;

    if (missingCount > 0) {
      qualityIssues.push(`Column "${header}" contains ${missingCount} missing value${missingCount === 1 ? '' : 's'} (${missingPct.toFixed(1)}%).`);
    }
    if (hasWhitespaceIssues) {
      qualityIssues.push(`Column "${header}" has leading, trailing, or repeated whitespace.`);
    }
    if (hasInconsistentCasing) {
      qualityIssues.push(`Column "${header}" has inconsistent letter casing across identical categories.`);
    }
    if (hasCurrencyOrSymbolFormatting) {
      qualityIssues.push(`Column "${header}" stores numeric values with currency/percent symbols or thousands separators.`);
    }
    if (outlierCount > 0) {
      qualityIssues.push(`Column "${header}" has ${outlierCount} Tukey IQR statistical outlier${outlierCount === 1 ? '' : 's'}.`);
    }

    columns.push({
      name: header,
      kind,
      nonNullCount,
      missingCount,
      missingPct,
      uniqueCount: uniqueRaw.size,
      sampleValues: Array.from(uniqueRaw).slice(0, 5),
      hasWhitespaceIssues,
      hasInconsistentCasing,
      hasCurrencyOrSymbolFormatting,
      outlierCount,
      numericMin,
      numericMax,
      numericMean,
    });
  }

  if (duplicateRowCount > 0) {
    qualityIssues.unshift(
      `Dataset contains ${duplicateRowCount} exact duplicate record${duplicateRowCount === 1 ? '' : 's'}.`
    );
  }

  const totalCells = rowCount * columnCount;
  const missingRate = totalCells > 0 ? (totalMissingCells / totalCells) * 100 : 0;

  return {
    fileName,
    headers,
    rows,
    rowCount,
    columnCount,
    duplicateRowCount,
    totalMissingCells,
    missingRate,
    columns,
    qualityIssues,
  };
}
