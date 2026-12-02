import Papa from 'papaparse';
import { isDateLike, isMissingValue, parseNumericValue, quantileSorted } from './csvParser.ts';
import type {
  CleaningComparisonResult,
  CodeAnalysisResult,
  ColumnDiff,
  ColumnKind,
  ParsedDataset,
  ReproducedCleaningResult,
} from './types.ts';

function normalizeKey(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function compareRawAndCleaned(
  raw: ParsedDataset,
  cleaned: ParsedDataset,
  code: CodeAnalysisResult
): CleaningComparisonResult {
  const rawColMap = new Map(raw.columns.map((c) => [c.name, c]));
  const cleanedColMap = new Map(cleaned.columns.map((c) => [c.name, c]));

  const rawSet = new Set(raw.headers);
  const cleanedSet = new Set(cleaned.headers);

  const rawOnly = raw.headers.filter((h) => !cleanedSet.has(h));
  const cleanedOnly = cleaned.headers.filter((h) => !rawSet.has(h));

  // Detect probable column renames by normalized name match
  const renamedColumns: Array<{ from: string; to: string }> = [];
  const matchedRawOnly = new Set<string>();
  const matchedCleanedOnly = new Set<string>();

  for (const rCol of rawOnly) {
    const rKey = normalizeKey(rCol);
    const match = cleanedOnly.find((cCol) => !matchedCleanedOnly.has(cCol) && normalizeKey(cCol) === rKey);
    if (match) {
      renamedColumns.push({ from: rCol, to: match });
      matchedRawOnly.add(rCol);
      matchedCleanedOnly.add(match);
    }
  }

  const removedColumns = rawOnly.filter((c) => !matchedRawOnly.has(c));
  const addedColumns = cleanedOnly.filter((c) => !matchedCleanedOnly.has(c));

  const dtypeChanges: Array<{ column: string; from: ColumnKind; to: ColumnKind }> = [];
  const columnDiffs: ColumnDiff[] = [];

  // Shared columns
  for (const colName of raw.headers) {
    const rawProfile = rawColMap.get(colName)!;
    const renamedEntry = renamedColumns.find((r) => r.from === colName);
    const targetName = renamedEntry ? renamedEntry.to : colName;

    if (!cleanedColMap.has(targetName)) {
      columnDiffs.push({
        column: colName,
        status: 'removed',
        rawType: rawProfile.kind,
        rawMissing: rawProfile.missingCount,
        cleanedMissing: 0,
        rawUnique: rawProfile.uniqueCount,
        cleanedUnique: 0,
        rawOutliers: rawProfile.outlierCount,
        cleanedOutliers: 0,
        notes: ['Column present in raw dataset and removed during cleaning.'],
      });
      continue;
    }

    const cleanedProfile = cleanedColMap.get(targetName)!;
    const notes: string[] = [];

    if (renamedEntry) {
      notes.push(`Renamed from "${renamedEntry.from}" to "${renamedEntry.to}".`);
    }
    if (rawProfile.kind !== cleanedProfile.kind) {
      dtypeChanges.push({ column: targetName, from: rawProfile.kind, to: cleanedProfile.kind });
      notes.push(`Data type converted from ${rawProfile.kind} to ${cleanedProfile.kind}.`);
    }
    if (rawProfile.missingCount > cleanedProfile.missingCount) {
      const resolved = rawProfile.missingCount - cleanedProfile.missingCount;
      notes.push(`Resolved ${resolved} missing value${resolved === 1 ? '' : 's'} (${rawProfile.missingCount} -> ${cleanedProfile.missingCount}).`);
    }
    if (rawProfile.hasCurrencyOrSymbolFormatting && !cleanedProfile.hasCurrencyOrSymbolFormatting) {
      notes.push('Stripped currency/symbol formatting into clean numeric values.');
    }
    if (rawProfile.hasWhitespaceIssues && !cleanedProfile.hasWhitespaceIssues) {
      notes.push('Trimmed leading/trailing or repeated whitespace.');
    }
    if (rawProfile.hasInconsistentCasing && !cleanedProfile.hasInconsistentCasing) {
      notes.push('Standardized categorical letter casing.');
    }
    if (rawProfile.outlierCount > cleanedProfile.outlierCount) {
      notes.push(`Reduced IQR outliers from ${rawProfile.outlierCount} to ${cleanedProfile.outlierCount}.`);
    }

    const status: ColumnDiff['status'] = renamedEntry
      ? 'renamed'
      : notes.length > 0
        ? 'modified'
        : 'preserved';

    columnDiffs.push({
      column: targetName,
      status,
      rawType: rawProfile.kind,
      cleanedType: cleanedProfile.kind,
      rawMissing: rawProfile.missingCount,
      cleanedMissing: cleanedProfile.missingCount,
      rawUnique: rawProfile.uniqueCount,
      cleanedUnique: cleanedProfile.uniqueCount,
      rawOutliers: rawProfile.outlierCount,
      cleanedOutliers: cleanedProfile.outlierCount,
      notes: notes.length > 0 ? notes : ['Preserved without structural changes.'],
    });
  }

  // Added / derived columns
  for (const colName of addedColumns) {
    const cleanedProfile = cleanedColMap.get(colName)!;
    columnDiffs.push({
      column: colName,
      status: 'added',
      cleanedType: cleanedProfile.kind,
      rawMissing: 0,
      cleanedMissing: cleanedProfile.missingCount,
      rawUnique: 0,
      cleanedUnique: cleanedProfile.uniqueCount,
      rawOutliers: 0,
      cleanedOutliers: cleanedProfile.outlierCount,
      notes: [`Derived or engineered ${cleanedProfile.kind} column introduced in the cleaned dataset.`],
    });
  }

  const rowsDelta = cleaned.rowCount - raw.rowCount;
  const columnsDelta = cleaned.columnCount - raw.columnCount;
  const missingCellsResolved = Math.max(0, raw.totalMissingCells - cleaned.totalMissingCells);
  const duplicatesRemoved = Math.max(0, raw.duplicateRowCount - cleaned.duplicateRowCount);

  // Assemble evidence-backed steps (never invent steps without code or empirical data support)
  const identifiedSteps: CleaningComparisonResult['identifiedSteps'] = [];

  if (duplicatesRemoved > 0 || code.detectedCapabilities.dropDuplicates) {
    identifiedSteps.push({
      step: 'Duplicate Record Deduplication',
      category: 'Deduplication',
      sourceSupport:
        duplicatesRemoved > 0 && code.detectedCapabilities.dropDuplicates
          ? 'code-and-data'
          : duplicatesRemoved > 0
            ? 'data-observed'
            : 'code-declared',
      detail:
        duplicatesRemoved > 0
          ? `Removed ${duplicatesRemoved} exact duplicate record${duplicatesRemoved === 1 ? '' : 's'} (${raw.duplicateRowCount} -> ${cleaned.duplicateRowCount}).`
          : 'Deduplication call detected in source code; 0 duplicate rows existed in the raw sample.',
    });
  }

  if (missingCellsResolved > 0 || code.detectedCapabilities.handleMissing) {
    const hadDrop = code.cleaningOperations.some((op) => op.id === 'drop-missing');
    const hadImpute = code.cleaningOperations.some((op) => op.id === 'impute-missing');
    const methodText =
      hadDrop && hadImpute
        ? 'Combined null-row deletion and statistical imputation'
        : hadImpute
          ? 'Statistical imputation (median/mean/mode fill)'
          : hadDrop
            ? 'Listwise deletion of incomplete rows'
            : 'Missing value resolution observed across datasets';
    identifiedSteps.push({
      step: 'Missing Value Handling',
      category: 'Completeness',
      sourceSupport:
        missingCellsResolved > 0 && code.detectedCapabilities.handleMissing
          ? 'code-and-data'
          : missingCellsResolved > 0
            ? 'data-observed'
            : 'code-declared',
      detail: `${methodText}: reduced missing cells from ${raw.totalMissingCells} to ${cleaned.totalMissingCells} (${missingCellsResolved} resolved).`,
    });
  }

  const hadStringCleaningInData = columnDiffs.some((d) =>
    d.notes.some(
      (n) =>
        n.includes('whitespace') ||
        n.includes('casing') ||
        n.includes('currency/symbol')
    )
  );
  if (hadStringCleaningInData || code.detectedCapabilities.stringNormalization) {
    identifiedSteps.push({
      step: 'Text, Symbol & Category Standardization',
      category: 'Standardization',
      sourceSupport:
        hadStringCleaningInData && code.detectedCapabilities.stringNormalization
          ? 'code-and-data'
          : hadStringCleaningInData
            ? 'data-observed'
            : 'code-declared',
      detail: 'Trimmed whitespace, normalized category casing, and removed non-numeric symbols (such as currency signs or commas).',
    });
  }

  if (dtypeChanges.length > 0 || code.detectedCapabilities.typeConversion) {
    identifiedSteps.push({
      step: 'Data Type Parsing & Conversion',
      category: 'Schema',
      sourceSupport:
        dtypeChanges.length > 0 && code.detectedCapabilities.typeConversion
          ? 'code-and-data'
          : dtypeChanges.length > 0
            ? 'data-observed'
            : 'code-declared',
      detail:
        dtypeChanges.length > 0
          ? `Converted ${dtypeChanges.length} column${dtypeChanges.length === 1 ? '' : 's'}: ${dtypeChanges.map((d) => `${d.column} (${d.from} -> ${d.to})`).join(', ')}.`
          : 'Explicit type conversion calls detected in source code.',
    });
  }

  if (removedColumns.length > 0 || renamedColumns.length > 0) {
    const parts: string[] = [];
    if (removedColumns.length > 0) parts.push(`removed [${removedColumns.join(', ')}]`);
    if (renamedColumns.length > 0) {
      parts.push(`renamed [${renamedColumns.map((r) => `${r.from} -> ${r.to}`).join(', ')}]`);
    }
    identifiedSteps.push({
      step: 'Schema Pruning & Column Renaming',
      category: 'Schema',
      sourceSupport: code.cleaningOperations.some((op) => op.id === 'column-drop-rename')
        ? 'code-and-data'
        : 'data-observed',
      detail: `Modified dataset schema: ${parts.join('; ')}.`,
    });
  }

  const totalRawOutliers = columnDiffs.reduce((s, d) => s + d.rawOutliers, 0);
  const totalCleanedOutliers = columnDiffs.reduce((s, d) => s + d.cleanedOutliers, 0);
  if (totalRawOutliers > totalCleanedOutliers || code.detectedCapabilities.outlierAnalysis) {
    identifiedSteps.push({
      step: 'Outlier Filtering',
      category: 'Distribution',
      sourceSupport:
        totalRawOutliers > totalCleanedOutliers && code.detectedCapabilities.outlierAnalysis
          ? 'code-and-data'
          : totalRawOutliers > totalCleanedOutliers
            ? 'data-observed'
            : 'code-declared',
      detail: `Tukey IQR extreme observations changed from ${totalRawOutliers} in raw data to ${totalCleanedOutliers} in cleaned data.`,
    });
  }

  if (addedColumns.length > 0 || code.detectedCapabilities.featureEngineering) {
    identifiedSteps.push({
      step: 'Derived Feature Creation',
      category: 'Feature Engineering',
      sourceSupport:
        addedColumns.length > 0 && code.detectedCapabilities.featureEngineering
          ? 'code-and-data'
          : addedColumns.length > 0
            ? 'data-observed'
            : 'code-declared',
      detail:
        addedColumns.length > 0
          ? `Created ${addedColumns.length} derived column${addedColumns.length === 1 ? '' : 's'}: ${addedColumns.join(', ')}.`
          : 'Feature engineering expressions detected in source code.',
    });
  }

  return {
    originalRows: raw.rowCount,
    finalRows: cleaned.rowCount,
    rowsDelta,
    originalColumns: raw.columnCount,
    finalColumns: cleaned.columnCount,
    columnsDelta,
    rawMissingCells: raw.totalMissingCells,
    cleanedMissingCells: cleaned.totalMissingCells,
    missingCellsResolved,
    rawDuplicates: raw.duplicateRowCount,
    cleanedDuplicates: cleaned.duplicateRowCount,
    duplicatesRemoved,
    removedColumns,
    addedColumns,
    renamedColumns,
    dtypeChanges,
    columnDiffs,
    identifiedSteps,
  };
}

/**
 * Reproduces the identified cleaning pipeline on any compatible raw CSV dataset,
 * strictly applying only operations supported by the analyzed source code and comparison.
 */
export function executeReproducibleCleaning(
  targetRaw: ParsedDataset,
  comparison: CleaningComparisonResult,
  code: CodeAnalysisResult,
  referenceCleaned?: ParsedDataset
): ReproducedCleaningResult {
  const operationsApplied: string[] = [];

  // Deep copy rows
  let headers = [...targetRaw.headers];
  let rows = targetRaw.rows.map((r) => ({ ...r }));

  // 1. Rename columns if observed
  if (comparison.renamedColumns.length > 0) {
    const renameMap = new Map(comparison.renamedColumns.map((r) => [r.from, r.to]));
    headers = headers.map((h) => renameMap.get(h) ?? h);
    rows = rows.map((row) => {
      const next: Record<string, string> = {};
      for (const [k, v] of Object.entries(row)) {
        next[renameMap.get(k) ?? k] = v;
      }
      return next;
    });
    operationsApplied.push(
      `Renamed ${comparison.renamedColumns.length} column${comparison.renamedColumns.length === 1 ? '' : 's'} (${comparison.renamedColumns.map((r) => `${r.from} -> ${r.to}`).join(', ')}).`
    );
  }

  // 2. Drop removed columns
  const removedSet = new Set(comparison.removedColumns);
  const droppedNow = headers.filter((h) => removedSet.has(h));
  if (droppedNow.length > 0) {
    headers = headers.filter((h) => !removedSet.has(h));
    rows = rows.map((row) => {
      const next: Record<string, string> = {};
      for (const h of headers) next[h] = row[h] ?? '';
      return next;
    });
    operationsApplied.push(`Removed ${droppedNow.length} unused column${droppedNow.length === 1 ? '' : 's'} (${droppedNow.join(', ')}).`);
  }

  // 3. String normalization & currency/numeric stripping
  const shouldNormalizeStrings =
    code.detectedCapabilities.stringNormalization ||
    comparison.columnDiffs.some((d) =>
      d.notes.some((n) => n.includes('whitespace') || n.includes('casing') || n.includes('currency/symbol'))
    );

  if (shouldNormalizeStrings) {
    const targetNumericCols = new Set(
      comparison.columnDiffs.filter((d) => d.cleanedType === 'numeric').map((d) => d.column)
    );
    const targetDateCols = new Set(
      comparison.columnDiffs.filter((d) => d.cleanedType === 'date').map((d) => d.column)
    );
    const targetCategoricalCols = new Set(
      comparison.columnDiffs
        .filter((d) => d.cleanedType === 'categorical' && d.notes.some((n) => n.includes('casing')))
        .map((d) => d.column)
    );

    // Build canonical casing lookup from referenceCleaned if available
    const canonicalCaseMap = new Map<string, Map<string, string>>();
    if (referenceCleaned) {
      for (const col of targetCategoricalCols) {
        const lookup = new Map<string, string>();
        for (const row of referenceCleaned.rows) {
          const val = (row[col] ?? '').trim();
          if (val) lookup.set(val.toLowerCase(), val);
        }
        canonicalCaseMap.set(col, lookup);
      }
    }

    rows = rows.map((row) => {
      const next = { ...row };
      for (const h of headers) {
        const rawVal = next[h] ?? '';
        if (isMissingValue(rawVal)) {
          next[h] = '';
          continue;
        }
        let cleanedVal = rawVal.trim().replace(/\s{2,}/g, ' ');
        if (targetNumericCols.has(h)) {
          const parsed = parseNumericValue(cleanedVal);
          if (parsed !== null) {
            cleanedVal = String(parsed);
          }
        } else if (targetDateCols.has(h) && isDateLike(cleanedVal)) {
          const dt = new Date(cleanedVal);
          if (!Number.isNaN(dt.getTime())) {
            cleanedVal = dt.toISOString().slice(0, 10);
          }
        } else if (targetCategoricalCols.has(h)) {
          const lookup = canonicalCaseMap.get(h);
          if (lookup && lookup.has(cleanedVal.toLowerCase())) {
            cleanedVal = lookup.get(cleanedVal.toLowerCase())!;
          } else {
            // Default Title Case for normalized categories
            cleanedVal = cleanedVal
              .toLowerCase()
              .replace(/\b\w/g, (ch) => ch.toUpperCase());
          }
        }
        next[h] = cleanedVal;
      }
      return next;
    });
    operationsApplied.push('Standardized whitespace, category casing, date formats, and numeric formatting.');
  }

  // 4. Deduplicate exact rows
  if (code.detectedCapabilities.dropDuplicates || comparison.duplicatesRemoved > 0) {
    const before = rows.length;
    const seen = new Set<string>();
    const deduped: Record<string, string>[] = [];
    for (const row of rows) {
      const sig = headers.map((h) => row[h] ?? '').join('\u001F');
      if (!seen.has(sig)) {
        seen.add(sig);
        deduped.push(row);
      }
    }
    rows = deduped;
    operationsApplied.push(`Removed ${before - rows.length} duplicate row${before - rows.length === 1 ? '' : 's'}.`);
  }

  // 5. Missing value handling (drop vs impute based on code)
  const codeHasDrop = code.cleaningOperations.some((op) => op.id === 'drop-missing');
  const codeHasImpute = code.cleaningOperations.some((op) => op.id === 'impute-missing');
  const prefersMean = /\bfillna\s*\([^)]*\.mean\s*\(/i.test(code.extractedSource);

  if (codeHasImpute || (!codeHasDrop && comparison.missingCellsResolved > 0)) {
    let imputedCells = 0;
    for (const h of headers) {
      const diff = comparison.columnDiffs.find((d) => d.column === h);
      const isNum = diff?.cleanedType === 'numeric';

      if (isNum) {
        const vals = rows
          .map((r) => parseNumericValue(r[h]))
          .filter((v): v is number => v !== null)
          .sort((a, b) => a - b);
        if (vals.length === 0) continue;
        const fillVal = prefersMean
          ? vals.reduce((s, v) => s + v, 0) / vals.length
          : quantileSorted(vals, 0.5);
        const rounded = Math.round(fillVal * 100) / 100;
        for (const row of rows) {
          if (isMissingValue(row[h])) {
            row[h] = String(rounded);
            imputedCells++;
          }
        }
      } else {
        // Mode imputation for non-numeric columns if code imputes them
        if (codeHasImpute && !codeHasDrop) {
          const counts = new Map<string, number>();
          for (const row of rows) {
            const v = (row[h] ?? '').trim();
            if (!isMissingValue(v)) counts.set(v, (counts.get(v) ?? 0) + 1);
          }
          let topVal = '';
          let topCount = 0;
          for (const [k, c] of counts.entries()) {
            if (c > topCount) {
              topCount = c;
              topVal = k;
            }
          }
          if (topVal) {
            for (const row of rows) {
              if (isMissingValue(row[h])) {
                row[h] = topVal;
                imputedCells++;
              }
            }
          }
        }
      }
    }
    if (imputedCells > 0) {
      operationsApplied.push(
        `Imputed ${imputedCells} missing cell${imputedCells === 1 ? '' : 's'} using ${prefersMean ? 'column mean' : 'column median'} / mode.`
      );
    }
  }

  if (codeHasDrop) {
    const before = rows.length;
    rows = rows.filter((row) => headers.every((h) => !isMissingValue(row[h])));
    if (before !== rows.length) {
      operationsApplied.push(`Dropped ${before - rows.length} row${before - rows.length === 1 ? '' : 's'} with remaining missing values.`);
    }
  }

  // 6. Outlier filtering (Tukey IQR) if explicitly in code & observed in diff
  const codeFiltersOutliers = code.cleaningOperations.some((op) => op.id === 'outlier-filtering');
  const dataReducedOutliers = comparison.columnDiffs.some((d) => d.rawOutliers > d.cleanedOutliers);
  if (codeFiltersOutliers && dataReducedOutliers) {
    const outlierCols = comparison.columnDiffs
      .filter((d) => d.cleanedType === 'numeric' && d.rawOutliers > d.cleanedOutliers)
      .map((d) => d.column);
    const before = rows.length;
    for (const col of outlierCols) {
      const vals = rows
        .map((r) => parseNumericValue(r[col]))
        .filter((v): v is number => v !== null)
        .sort((a, b) => a - b);
      if (vals.length < 4) continue;
      const q1 = quantileSorted(vals, 0.25);
      const q3 = quantileSorted(vals, 0.75);
      const iqr = q3 - q1;
      if (iqr === 0) continue;
      const low = q1 - 1.5 * iqr;
      const high = q3 + 1.5 * iqr;
      rows = rows.filter((r) => {
        const v = parseNumericValue(r[col]);
        return v === null || (v >= low && v <= high);
      });
    }
    if (before !== rows.length) {
      operationsApplied.push(`Filtered ${before - rows.length} IQR outlier row${before - rows.length === 1 ? '' : 's'} across [${outlierCols.join(', ')}].`);
    }
  }

  // Compute remaining diagnostics
  let remainingMissingCells = 0;
  const sigSet = new Set<string>();
  let remainingDuplicates = 0;
  for (const row of rows) {
    const sig = headers.map((h) => row[h] ?? '').join('\u001F');
    if (sigSet.has(sig)) remainingDuplicates++;
    else sigSet.add(sig);
    for (const h of headers) {
      if (isMissingValue(row[h])) remainingMissingCells++;
    }
  }

  // Compare against referenceCleaned if same workflow
  let comparisonToUploadedCleaned: ReproducedCleaningResult['comparisonToUploadedCleaned'];
  if (referenceCleaned) {
    const sharedCols = headers.filter((h) => referenceCleaned.headers.includes(h));
    const colMatchPct =
      referenceCleaned.headers.length > 0
        ? (sharedCols.length / referenceCleaned.headers.length) * 100
        : 0;
    const minRows = Math.min(rows.length, referenceCleaned.rowCount);
    let matchedCells = 0;
    let totalCells = minRows * sharedCols.length;
    for (let i = 0; i < minRows; i++) {
      for (const col of sharedCols) {
        const a = (rows[i][col] ?? '').trim();
        const b = (referenceCleaned.rows[i][col] ?? '').trim();
        const numA = parseNumericValue(a);
        const numB = parseNumericValue(b);
        if (a === b) {
          matchedCells++;
        } else if (numA !== null && numB !== null && Math.abs(numA - numB) <= 0.05) {
          matchedCells++;
        }
      }
    }
    const cellMatchPct = totalCells > 0 ? (matchedCells / totalCells) * 100 : 0;
    const rowDelta = rows.length - referenceCleaned.rowCount;
    const derivedNote =
      comparison.addedColumns.length > 0
        ? ` (${comparison.addedColumns.length} engineered column${comparison.addedColumns.length === 1 ? '' : 's'} in cleaned CSV evaluated separately)`
        : '';
    comparisonToUploadedCleaned = {
      rowCountMatch: rowDelta === 0,
      columnMatchPct: Math.round(colMatchPct * 10) / 10,
      cellMatchPct: Math.round(cellMatchPct * 10) / 10,
      rowDelta,
      matchedColumns: sharedCols,
      summary: `Reproduced ${rows.length} rows vs. ${referenceCleaned.rowCount} uploaded cleaned rows; ${cellMatchPct.toFixed(1)}% cell agreement across ${sharedCols.length} shared columns${derivedNote}.`,
    };
  }

  const cleanedCsvText = Papa.unparse({ fields: headers, data: rows });

  return {
    reproducedRows: rows.length,
    reproducedColumns: headers.length,
    remainingMissingCells,
    remainingDuplicates,
    operationsApplied:
      operationsApplied.length > 0
        ? operationsApplied
        : ['Dataset already matched the cleaned schema; no destructive modifications required.'],
    comparisonToUploadedCleaned,
    previewHeaders: headers,
    previewRows: rows.slice(0, 12),
    cleanedCsvText,
  };
}
