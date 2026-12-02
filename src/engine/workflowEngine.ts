import { compareRawAndCleaned } from './cleaningEngine.ts';
import { analyzeSourceCode } from './codeAnalyzer.ts';
import { parseCsvDataset } from './csvParser.ts';
import {
  computeCorrelationMatrix,
  computeDescriptiveStats,
  computeFrequencyDistributions,
  computeGroupByAnalysis,
  computeHistogram,
  computeLinearRegression,
  computeTimeTrend,
  formatPExpression,
  runChiSquareTest,
  runOneWayAnova,
  runWelchTTest,
} from './statsEngine.ts';
import type {
  FullAnalysisReport,
  GroupByAnalysisResult,
  HistogramData,
  HypothesisTestResult,
  RegressionResult,
  StructuredFinding,
  TimeTrendResult,
  VisualizationSpec,
  WorkflowStage,
} from './types.ts';

function isIdentifierColumn(name: string): boolean {
  return /^(id|.*_id|row_id|record_id|index|order_id|patient_id|transaction_id|sku)$/i.test(name.trim());
}

function deriveProjectTitle(sourceFileName: string, cleanedFileName: string): string {
  const base = cleanedFileName
    .replace(/\.csv$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\b(cleaned|clean|final|processed)\b/gi, '')
    .trim();
  if (base.length >= 3) {
    return `${base.replace(/\b\w/g, (c) => c.toUpperCase())} Analytical Report`;
  }
  const srcBase = sourceFileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
  return `${srcBase.replace(/\b\w/g, (c) => c.toUpperCase())} Analytical Report`;
}

export interface AnalyzeWorkflowInput {
  sourceCode: string;
  sourceFileName: string;
  rawCsv: string;
  rawFileName: string;
  cleanedCsv: string;
  cleanedFileName: string;
}

export function runFullWorkflowAnalysis(input: AnalyzeWorkflowInput): FullAnalysisReport {
  // 1. Parse Raw & Cleaned CSV datasets
  const rawDataset = parseCsvDataset(input.rawCsv, input.rawFileName);
  const cleanedDataset = parseCsvDataset(input.cleanedCsv, input.cleanedFileName);

  // 2. Inspect Source Code using union of known columns
  const allColumns = Array.from(new Set([...rawDataset.headers, ...cleanedDataset.headers]));
  const codeAnalysis = analyzeSourceCode(input.sourceCode, input.sourceFileName, allColumns);

  // 3. Compare Raw vs Cleaned datasets
  const cleaningComparison = compareRawAndCleaned(rawDataset, cleanedDataset, codeAnalysis);

  // 4. Determine which analytical procedures are supported by the uploaded source code & dataset
  const caps = codeAnalysis.detectedCapabilities;
  const hasAnyCodeAnalytics =
    caps.descriptiveStats ||
    caps.frequencyDistribution ||
    caps.groupByAnalysis ||
    caps.correlationAnalysis ||
    caps.hypothesisTesting ||
    caps.regressionOrTrend;

  // If the uploaded code is purely a cleaning script with no analytics calls, still run descriptive & frequency summaries
  // so the user gets verifiable numerical baselines, while clearly documenting what came from the code.
  const runDescriptive = caps.descriptiveStats || !hasAnyCodeAnalytics;
  const runFrequency = caps.frequencyDistribution || !hasAnyCodeAnalytics;
  const runGroupBy = caps.groupByAnalysis;
  const runCorrelation = caps.correlationAnalysis;
  const runHypothesis = caps.hypothesisTesting;
  const runRegression = caps.regressionOrTrend;

  const numericCols = cleanedDataset.columns
    .filter((c) => c.kind === 'numeric' && !isIdentifierColumn(c.name))
    .map((c) => c.name);
  const categoricalCols = cleanedDataset.columns
    .filter((c) => (c.kind === 'categorical' || c.kind === 'boolean') && c.uniqueCount >= 2 && c.uniqueCount <= 15)
    .map((c) => c.name);
  const dateCols = cleanedDataset.columns.filter((c) => c.kind === 'date').map((c) => c.name);

  // Prioritize columns explicitly referenced in analytical/statistical lines of the source code
  const codeLines = codeAnalysis.extractedSource.split(/\r?\n/);
  const scoreColumnRelevance = (col: string): number => {
    const escaped = col.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const colRegex = new RegExp(`['"\`]${escaped}['"\`]|\\.${escaped}\\b`, 'i');
    let score = 0;
    for (const line of codeLines) {
      if (!colRegex.test(line)) continue;
      score += 1;
      if (/\b(?:groupby|ttest_ind|f_oneway|linregress|barplot|histplot|lineplot|regplot)\b/i.test(line)) {
        score += 5;
      }
    }
    return score;
  };

  const prioritize = (cols: string[]) =>
    [...cols].sort((a, b) => scoreColumnRelevance(b) - scoreColumnRelevance(a));

  const orderedNumeric = prioritize(numericCols);
  const orderedCategorical = prioritize(categoricalCols);
  const orderedDates = prioritize(dateCols);

  const analysesExecuted: string[] = [];

  // Execute Descriptive Statistics
  const descriptiveStats = runDescriptive ? computeDescriptiveStats(cleanedDataset) : [];
  if (descriptiveStats.length > 0) analysesExecuted.push('Descriptive Statistics');

  // Execute Frequency Distributions
  const frequencyDistributions = runFrequency ? computeFrequencyDistributions(cleanedDataset) : [];
  if (frequencyDistributions.length > 0) analysesExecuted.push('Frequency Distributions');

  // Execute Group-Wise Aggregations
  const groupByAnalyses: GroupByAnalysisResult[] = [];
  if (runGroupBy && orderedCategorical.length > 0 && orderedNumeric.length > 0) {
    const catSubset = orderedCategorical.slice(0, 3);
    const numSubset = orderedNumeric.slice(0, 2);
    for (const gCol of catSubset) {
      for (const mCol of numSubset) {
        const res = computeGroupByAnalysis(cleanedDataset, gCol, mCol);
        if (res) groupByAnalyses.push(res);
      }
    }
    if (groupByAnalyses.length > 0) analysesExecuted.push('Group-Wise Aggregation');
  }

  // Execute Correlation Analysis
  const correlationMatrix = runCorrelation ? computeCorrelationMatrix(cleanedDataset) : null;
  if (correlationMatrix) analysesExecuted.push('Correlation Matrix (Pearson & Spearman)');

  // Execute Hypothesis Tests (strictly matched to test types found in source code)
  const hypothesisTests: HypothesisTestResult[] = [];
  if (runHypothesis) {
    const hasTTest = codeAnalysis.statisticalOperations.some((op) => op.id === 'hypothesis-ttest');
    const hasAnova = codeAnalysis.statisticalOperations.some((op) => op.id === 'hypothesis-anova');
    const hasChiSq = codeAnalysis.statisticalOperations.some((op) => op.id === 'hypothesis-chisq');

    if (hasTTest && orderedNumeric.length > 0) {
      const binaryCats = orderedCategorical.filter((c) => {
        const prof = cleanedDataset.columns.find((p) => p.name === c);
        return prof && prof.uniqueCount === 2;
      });
      for (const bCat of binaryCats.slice(0, 2)) {
        const tRes = runWelchTTest(cleanedDataset, bCat, orderedNumeric[0]);
        if (tRes) hypothesisTests.push(tRes);
      }
    }

    if (hasAnova && orderedNumeric.length > 0) {
      const multiCats = orderedCategorical.filter((c) => {
        const prof = cleanedDataset.columns.find((p) => p.name === c);
        return prof && prof.uniqueCount >= 3 && prof.uniqueCount <= 10;
      });
      for (const mCat of multiCats.slice(0, 2)) {
        for (const metricCol of orderedNumeric.slice(0, 2)) {
          const aRes = runOneWayAnova(cleanedDataset, mCat, metricCol);
          if (aRes) hypothesisTests.push(aRes);
        }
      }
    }

    if (hasChiSq && orderedCategorical.length >= 2) {
      const chiRes = runChiSquareTest(cleanedDataset, orderedCategorical[0], orderedCategorical[1]);
      if (chiRes) hypothesisTests.push(chiRes);
    }

    if (hypothesisTests.length > 0) analysesExecuted.push('Statistical Hypothesis Testing');
  }

  // Execute OLS Regression & Time Trends
  const regressions: RegressionResult[] = [];
  const timeTrends: TimeTrendResult[] = [];
  if (runRegression) {
    if (orderedNumeric.length >= 2) {
      // Pick strongest correlated pair if correlationMatrix available, else first two prioritized numeric cols
      let pairA = orderedNumeric[0];
      let pairB = orderedNumeric[1];
      const corrCheck = correlationMatrix ?? computeCorrelationMatrix(cleanedDataset);
      if (corrCheck && corrCheck.strongestPairs.length > 0) {
        pairA = corrCheck.strongestPairs[0].colA;
        pairB = corrCheck.strongestPairs[0].colB;
      }
      const reg = computeLinearRegression(cleanedDataset, pairA, pairB);
      if (reg) regressions.push(reg);
    }
    if (orderedDates.length > 0 && orderedNumeric.length > 0) {
      const trend = computeTimeTrend(cleanedDataset, orderedDates[0], orderedNumeric[0]);
      if (trend) timeTrends.push(trend);
    }
    if (regressions.length > 0 || timeTrends.length > 0) {
      analysesExecuted.push('Regression & Trend Modeling');
    }
  } else if (codeAnalysis.detectedCharts.includes('line') && orderedDates.length > 0 && orderedNumeric.length > 0) {
    const trend = computeTimeTrend(cleanedDataset, orderedDates[0], orderedNumeric[0]);
    if (trend) timeTrends.push(trend);
  }

  // Compute Histograms for prioritized numeric columns if histogram/distribution or descriptive stats exist
  const histograms: HistogramData[] = [];
  if (codeAnalysis.detectedCharts.includes('histogram') || descriptiveStats.length > 0) {
    for (const col of orderedNumeric.slice(0, 3)) {
      const h = computeHistogram(cleanedDataset, col);
      if (h) histograms.push(h);
    }
  }

  // 5. Select ONLY relevant Visualizations grounded in code + actual data
  const visualizations: VisualizationSpec[] = [];
  const requestedCharts = new Set(codeAnalysis.detectedCharts);

  if (cleaningComparison.rawMissingCells > 0 || cleaningComparison.duplicatesRemoved > 0) {
    visualizations.push({
      id: 'viz-cleaning-diff',
      type: 'cleaning_comparison',
      title: 'Data Quality Before vs. After Cleaning',
      subtitle: 'Comparison of missing values per column between raw and cleaned datasets',
      xLabel: 'Column',
      yLabel: 'Missing Value Count',
      sourceReason: 'Derived from Raw vs. Cleaned dataset comparison',
      columnRefs: cleaningComparison.columnDiffs
        .filter((d) => d.rawMissing > 0 || d.cleanedMissing > 0)
        .map((d) => d.column),
    });
  }

  if (groupByAnalyses.length > 0 && (requestedCharts.has('bar') || requestedCharts.size === 0 || runGroupBy)) {
    const primaryGroup = groupByAnalyses[0];
    visualizations.push({
      id: 'viz-group-bar',
      type: 'bar',
      title: `Mean ${primaryGroup.metricColumn} by ${primaryGroup.groupColumn}`,
      subtitle: `Group-wise average comparison across ${primaryGroup.groups.length} categories`,
      xLabel: primaryGroup.groupColumn,
      yLabel: `Mean ${primaryGroup.metricColumn}`,
      sourceReason: requestedCharts.has('bar')
        ? 'Matched bar chart call and groupby aggregation in source code'
        : 'Selected to visualize groupby aggregation detected in source code',
      columnRefs: [primaryGroup.groupColumn, primaryGroup.metricColumn],
    });
  }

  if (histograms.length > 0 && (requestedCharts.has('histogram') || requestedCharts.has('box') || requestedCharts.size === 0)) {
    const h = histograms[0];
    visualizations.push({
      id: 'viz-distribution-hist',
      type: 'histogram',
      title: `Distribution of ${h.column}`,
      subtitle: `Frequency histogram across ${h.bins.length} intervals (n = ${cleanedDataset.rowCount})`,
      xLabel: h.column,
      yLabel: 'Record Count',
      sourceReason: requestedCharts.has('histogram')
        ? 'Matched histogram/distribution plot in source code'
        : 'Selected to illustrate numeric distribution from descriptive statistics',
      columnRefs: [h.column],
    });
  }

  if (correlationMatrix && (requestedCharts.has('heatmap') || runCorrelation)) {
    visualizations.push({
      id: 'viz-corr-heatmap',
      type: 'heatmap',
      title: 'Pairwise Pearson Correlation Matrix',
      subtitle: `Correlation coefficients across ${correlationMatrix.columns.length} numerical features`,
      xLabel: 'Feature',
      yLabel: 'Feature',
      sourceReason: requestedCharts.has('heatmap')
        ? 'Matched correlation heatmap call in source code'
        : 'Selected to visualize correlation analysis detected in source code',
      columnRefs: correlationMatrix.columns,
    });
  }

  if (regressions.length > 0 && (requestedCharts.has('scatter') || runRegression)) {
    const reg = regressions[0];
    visualizations.push({
      id: 'viz-regression-scatter',
      type: 'scatter',
      title: `${reg.yColumn} vs. ${reg.xColumn} (OLS Linear Fit)`,
      subtitle: `R² = ${reg.rSquared.toFixed(3)}, r = ${reg.pearsonR.toFixed(3)}, ${formatPExpression(reg.pValue)}`,
      xLabel: reg.xColumn,
      yLabel: reg.yColumn,
      sourceReason: requestedCharts.has('scatter')
        ? 'Matched scatter / regression plot call in source code'
        : 'Selected to display OLS linear regression model',
      columnRefs: [reg.xColumn, reg.yColumn],
    });
  }

  if (timeTrends.length > 0 && (requestedCharts.has('line') || timeTrends.length > 0)) {
    const tr = timeTrends[0];
    visualizations.push({
      id: 'viz-time-line',
      type: 'line',
      title: `${tr.metricColumn} Trend over ${tr.dateColumn}`,
      subtitle: `${tr.points.length} chronological periods (${tr.pctChange >= 0 ? '+' : ''}${tr.pctChange.toFixed(1)}% change)`,
      xLabel: tr.dateColumn,
      yLabel: `Mean ${tr.metricColumn}`,
      sourceReason: requestedCharts.has('line')
        ? 'Matched line / temporal trend plot in source code'
        : 'Selected to visualize temporal progression detected in dataset',
      columnRefs: [tr.dateColumn, tr.metricColumn],
    });
  }

  if (frequencyDistributions.length > 0 && (requestedCharts.has('pie') || visualizations.length < 3)) {
    const freq = frequencyDistributions[0];
    visualizations.push({
      id: 'viz-freq-pie',
      type: 'pie',
      title: `Composition of ${freq.column}`,
      subtitle: `Share of records across ${freq.uniqueCount} distinct categories`,
      xLabel: freq.column,
      yLabel: 'Share (%)',
      sourceReason: requestedCharts.has('pie')
        ? 'Matched pie/proportion plot in source code'
        : 'Selected to summarize categorical frequency distribution',
      columnRefs: [freq.column],
    });
  }

  // 6. Build Reconstructed 7-Stage Workflow Summary
  const workflowStages: WorkflowStage[] = [
    {
      index: 1,
      name: 'Raw Dataset Ingestion',
      status: 'verified',
      summary: `Ingested "${rawDataset.fileName}" with ${rawDataset.rowCount.toLocaleString()} rows and ${rawDataset.columnCount} columns.`,
      metrics: [
        `${rawDataset.totalMissingCells} missing cells`,
        `${rawDataset.duplicateRowCount} duplicate rows`,
      ],
    },
    {
      index: 2,
      name: 'Source Code Inspection',
      status: 'verified',
      summary: `Analyzed "${codeAnalysis.fileName}" (${codeAnalysis.language}, ${codeAnalysis.lineCount} lines) using ${codeAnalysis.libraries.length > 0 ? codeAnalysis.libraries.join(', ') : 'standard script syntax'}.`,
      metrics: [
        `${codeAnalysis.cleaningOperations.length + codeAnalysis.preprocessingOperations.length} cleaning/prep routines`,
        `${codeAnalysis.statisticalOperations.length + codeAnalysis.analyticalOperations.length} analytical routines`,
      ],
    },
    {
      index: 3,
      name: 'Data Cleaning & Preprocessing',
      status: cleaningComparison.identifiedSteps.length > 0 ? 'verified' : 'partial',
      summary: `Reconciled ${cleaningComparison.identifiedSteps.length} transformation step${cleaningComparison.identifiedSteps.length === 1 ? '' : 's'} between raw and cleaned files.`,
      metrics: [
        `${cleaningComparison.missingCellsResolved} missing cells resolved`,
        `${cleaningComparison.duplicatesRemoved} duplicates removed`,
      ],
    },
    {
      index: 4,
      name: 'Cleaned Dataset Verification',
      status: 'verified',
      summary: `Verified "${cleanedDataset.fileName}" with ${cleanedDataset.rowCount.toLocaleString()} rows and ${cleanedDataset.columnCount} columns (${cleanedDataset.missingRate.toFixed(2)}% missing rate).`,
      metrics: [
        `${cleaningComparison.addedColumns.length} derived feature${cleaningComparison.addedColumns.length === 1 ? '' : 's'}`,
        `${cleaningComparison.dtypeChanges.length} type conversion${cleaningComparison.dtypeChanges.length === 1 ? '' : 's'}`,
      ],
    },
    {
      index: 5,
      name: 'Dynamic Statistical Analysis',
      status: analysesExecuted.length > 0 ? 'verified' : 'partial',
      summary: `Executed ${analysesExecuted.length} analytical module${analysesExecuted.length === 1 ? '' : 's'}: ${analysesExecuted.join(', ')}.`,
      metrics: [
        `${descriptiveStats.length} numeric profiles`,
        `${hypothesisTests.length} hypothesis test${hypothesisTests.length === 1 ? '' : 's'}`,
      ],
    },
    {
      index: 6,
      name: 'Visualizations & Findings',
      status: visualizations.length > 0 ? 'verified' : 'partial',
      summary: `Generated ${visualizations.length} interactive visualization${visualizations.length === 1 ? '' : 's'} matched to source code and computed outputs.`,
      metrics: [`${visualizations.length} charts rendered`],
    },
    {
      index: 7,
      name: 'PDF Report Compilation',
      status: 'verified',
      summary: 'All 12 report sections, numerical tables, and high-DPI chart canvases are ready for PDF export.',
      metrics: ['12 structured sections', 'Paginated vector + canvas PDF'],
    },
  ];

  // 7. Build 8-Part Structured Findings strictly from calculated results
  const structuredFindings: StructuredFinding[] = [];

  // Finding 1: Data Cleaning & Integrity Audit
  structuredFindings.push({
    id: 'finding-cleaning',
    analysisName: 'Data Cleaning & Quality Reconciliation',
    objective: 'Quantify all structural, schema, completeness, and formatting transformations between the raw and cleaned datasets.',
    methodology: 'Row-level deduplication audit, column-wise missingness comparison, type inference diff, and cross-referencing against cleaning calls detected in the uploaded source code.',
    calculationPerformed: `ΔRows = ${cleanedDataset.rowCount} - ${rawDataset.rowCount} (${cleaningComparison.rowsDelta >= 0 ? '+' : ''}${cleaningComparison.rowsDelta}); ΔMissing = ${cleanedDataset.totalMissingCells} - ${rawDataset.totalMissingCells} (-${cleaningComparison.missingCellsResolved}); ΔDuplicates = -${cleaningComparison.duplicatesRemoved}.`,
    numericalResults: [
      { label: 'Original Rows -> Final Rows', value: `${rawDataset.rowCount} -> ${cleanedDataset.rowCount}` },
      { label: 'Original Columns -> Final Columns', value: `${rawDataset.columnCount} -> ${cleanedDataset.columnCount}` },
      { label: 'Missing Cells Resolved', value: `${cleaningComparison.missingCellsResolved} (${rawDataset.totalMissingCells} -> ${cleanedDataset.totalMissingCells})` },
      { label: 'Duplicate Records Removed', value: `${cleaningComparison.duplicatesRemoved}` },
      { label: 'Data Type Conversions', value: `${cleaningComparison.dtypeChanges.length}` },
      { label: 'Derived Columns Added', value: cleaningComparison.addedColumns.length > 0 ? cleaningComparison.addedColumns.join(', ') : 'None' },
    ],
    visualizationId: visualizations.find((v) => v.type === 'cleaning_comparison')?.id,
    visualizationSummary:
      cleaningComparison.rawMissingCells > 0
        ? 'Grouped bar comparison displays per-column missing counts before and after cleaning.'
        : 'No missing values were present in the raw dataset; schema and row counts were reconciled directly.',
    interpretation:
      cleaningComparison.cleanedMissingCells === 0 && cleaningComparison.cleanedDuplicates === 0
        ? `The cleaning workflow eliminated all ${cleaningComparison.rawMissingCells} missing values and ${cleaningComparison.rawDuplicates} duplicate rows, producing a complete ${cleanedDataset.rowCount}-row analysis table.`
        : `The cleaning workflow resolved ${cleaningComparison.missingCellsResolved} missing cells and ${cleaningComparison.duplicatesRemoved} duplicates; ${cleaningComparison.cleanedMissingCells} missing cells remain in the cleaned dataset.`,
    observations: [
      ...cleaningComparison.identifiedSteps.slice(0, 4).map((s) => `${s.step}: ${s.detail}`),
      cleaningComparison.removedColumns.length > 0
        ? `Removed columns not carried into analysis: ${cleaningComparison.removedColumns.join(', ')}.`
        : 'No columns from the raw dataset were dropped during cleaning.',
    ],
  });

  // Finding 2: Descriptive Statistics
  if (descriptiveStats.length > 0) {
    const lead = descriptiveStats[0];
    const skewedCols = descriptiveStats.filter((d) => Math.abs(d.skewness) >= 0.75);
    structuredFindings.push({
      id: 'finding-descriptive',
      analysisName: 'Descriptive Statistics & Distribution Profile',
      objective: 'Establish central tendency, dispersion, quartile boundaries, and distribution shape across cleaned numeric variables.',
      methodology: 'Computed sample mean, median, mode, min/max, quartiles (Q1, Q3, IQR), unbiased sample standard deviation, variance, adjusted Fisher-Pearson skewness, and Tukey 1.5×IQR outlier counts.',
      calculationPerformed: `Evaluated ${descriptiveStats.length} numeric feature${descriptiveStats.length === 1 ? '' : 's'} across n = ${cleanedDataset.rowCount} cleaned records.`,
      numericalResults: descriptiveStats.slice(0, 4).map((d) => ({
        label: d.column,
        value: `Mean ${d.mean.toFixed(2)} | Median ${d.median.toFixed(2)} | SD ${d.stdDev.toFixed(2)} | Range [${d.min.toFixed(2)}, ${d.max.toFixed(2)}]`,
      })),
      visualizationId: visualizations.find((v) => v.type === 'histogram')?.id,
      visualizationSummary: `Histogram of "${lead.column}" illustrates empirical value concentration and spread across computed intervals.`,
      interpretation: `For the primary numeric variable "${lead.column}", the mean is ${lead.mean.toFixed(2)} and the median is ${lead.median.toFixed(2)} (SD = ${lead.stdDev.toFixed(2)}, IQR = ${lead.iqr.toFixed(2)}). ${
        Math.abs(lead.skewness) < 0.5
          ? 'The distribution is approximately symmetric around its center.'
          : lead.skewness > 0
            ? `The distribution shows positive right skew (${lead.skewness.toFixed(2)}), with upper values pulling the mean above the median.`
            : `The distribution shows negative left skew (${lead.skewness.toFixed(2)}), with lower values pulling the mean below the median.`
      }`,
      observations: [
        skewedCols.length > 0
          ? `Notable distributional skewness (|skew| ≥ 0.75) observed in: ${skewedCols.map((c) => `${c.column} (${c.skewness.toFixed(2)})`).join(', ')}.`
          : 'All profiled numeric variables show low-to-moderate skewness (|skew| < 0.75).',
        descriptiveStats.some((d) => d.outlierCount > 0)
          ? `Remaining Tukey IQR outliers detected in: ${descriptiveStats
              .filter((d) => d.outlierCount > 0)
              .map((d) => `${d.column} (${d.outlierCount})`)
              .join(', ')}.`
          : 'Zero Tukey 1.5×IQR outliers remain across the cleaned numerical features.',
      ],
    });
  }

  // Finding 3: Group-Wise Aggregation
  if (groupByAnalyses.length > 0) {
    const primary = groupByAnalyses[0];
    const topGroup = primary.groups[0];
    const bottomGroup = primary.groups[primary.groups.length - 1];
    const spreadPct =
      bottomGroup.mean !== 0
        ? ((topGroup.mean - bottomGroup.mean) / Math.abs(bottomGroup.mean)) * 100
        : 0;

    structuredFindings.push({
      id: 'finding-groupby',
      analysisName: `Group-Wise Comparison: ${primary.metricColumn} by ${primary.groupColumn}`,
      objective: `Evaluate differences in "${primary.metricColumn}" across distinct "${primary.groupColumn}" segments.`,
      methodology: `Partitioned cleaned records by "${primary.groupColumn}" and calculated group count, mean, median, total sum, minimum, maximum, and sample standard deviation.`,
      calculationPerformed: `Aggregated ${primary.groups.reduce((s, g) => s + g.count, 0)} valid observations across ${primary.groups.length} groups.`,
      numericalResults: primary.groups.slice(0, 6).map((g) => ({
        label: `${g.group} (n = ${g.count})`,
        value: `Mean ${g.mean.toFixed(2)} | Median ${g.median.toFixed(2)} | SD ${g.stdDev.toFixed(2)}`,
      })),
      visualizationId: visualizations.find((v) => v.type === 'bar')?.id,
      visualizationSummary: `Bar chart compares mean "${primary.metricColumn}" across all "${primary.groupColumn}" groups.`,
      interpretation: `"${topGroup.group}" recorded the highest average "${primary.metricColumn}" (${topGroup.mean.toFixed(2)}, n = ${topGroup.count}), whereas "${bottomGroup.group}" recorded the lowest (${bottomGroup.mean.toFixed(2)}, n = ${bottomGroup.count})—a spread of ${(topGroup.mean - bottomGroup.mean).toFixed(2)} (${spreadPct >= 0 ? '+' : ''}${spreadPct.toFixed(1)}%). Descriptive group differences should only be treated as statistically significant when confirmed by a hypothesis test.`,
      observations: [
        `Total summed "${primary.metricColumn}" across "${topGroup.group}" reached ${topGroup.sum.toFixed(2)}.`,
        `Largest within-group variability (SD) was observed in "${[...primary.groups].sort((a, b) => b.stdDev - a.stdDev)[0].group}" (SD = ${[...primary.groups].sort((a, b) => b.stdDev - a.stdDev)[0].stdDev.toFixed(2)}).`,
      ],
    });
  }

  // Finding 4: Correlation Analysis
  if (correlationMatrix && correlationMatrix.strongestPairs.length > 0) {
    const top = correlationMatrix.strongestPairs[0];
    const sigCount = correlationMatrix.strongestPairs.filter((p) => p.significant).length;
    const strengthWord =
      Math.abs(top.pearson) >= 0.7
        ? 'strong'
        : Math.abs(top.pearson) >= 0.4
          ? 'moderate'
          : Math.abs(top.pearson) >= 0.2
            ? 'weak'
            : 'negligible';

    structuredFindings.push({
      id: 'finding-correlation',
      analysisName: 'Pairwise Correlation Analysis',
      objective: 'Measure linear (Pearson r) and monotonic (Spearman ρ) associations between cleaned numerical variables.',
      methodology: 'Computed complete pairwise Pearson and rank-order Spearman correlation matrices with two-tailed Student-t significance tests (α = 0.05).',
      calculationPerformed: `Evaluated ${correlationMatrix.strongestPairs.length} unique variable pairs across ${correlationMatrix.columns.length} numerical features.`,
      numericalResults: correlationMatrix.strongestPairs.slice(0, 5).map((p) => ({
        label: `${p.colA} ↔ ${p.colB}`,
        value: `r = ${p.pearson.toFixed(3)}, ρ = ${p.spearman.toFixed(3)}, ${formatPExpression(p.pValue)} (${p.significant ? 'p < 0.05' : 'n.s.'})`,
      })),
      visualizationId: visualizations.find((v) => v.type === 'heatmap')?.id,
      visualizationSummary: 'Color-scaled correlation heatmap maps positive and negative linear associations across all numeric pairs.',
      interpretation: `The strongest linear relationship is between "${top.colA}" and "${top.colB}" (${strengthWord} ${top.pearson >= 0 ? 'positive' : 'negative'} correlation, r = ${top.pearson.toFixed(3)}, Spearman ρ = ${top.spearman.toFixed(3)}, n = ${top.n}, ${formatPExpression(top.pValue)}). ${
        top.significant
          ? 'This correlation is statistically significant at α = 0.05, though correlation alone does not establish causation.'
          : 'This correlation is not statistically significant at α = 0.05.'
      }`,
      observations: [
        `${sigCount} of ${correlationMatrix.strongestPairs.length} variable pairs reached statistical significance (p < 0.05).`,
        Math.abs(top.pearson - top.spearman) > 0.15
          ? `A divergence between Pearson (${top.pearson.toFixed(3)}) and Spearman (${top.spearman.toFixed(3)}) suggests non-linearity or leverage points.`
          : `Close agreement between Pearson (${top.pearson.toFixed(3)}) and Spearman (${top.spearman.toFixed(3)}) indicates a consistent monotonic relationship.`,
      ],
    });
  }

  // Finding 5: Hypothesis Tests
  if (hypothesisTests.length > 0) {
    const sigTests = hypothesisTests.filter((t) => t.significant);
    structuredFindings.push({
      id: 'finding-hypothesis',
      analysisName: 'Inferential Hypothesis Testing',
      objective: 'Test whether observed differences or associations across groups exceed random sampling variation at α = 0.05.',
      methodology: `Executed inferential tests matching source code calls (${Array.from(new Set(hypothesisTests.map((t) => t.testType.replace(/_/g, ' ')))).join(', ')}) with exact regularized beta/gamma p-value evaluation.`,
      calculationPerformed: `Completed ${hypothesisTests.length} formal hypothesis test${hypothesisTests.length === 1 ? '' : 's'} at significance level α = 0.05.`,
      numericalResults: hypothesisTests.map((t) => ({
        label: t.title,
        value: `${t.statisticName}(${t.degreesOfFreedom}) = ${t.statisticValue.toFixed(3)}, ${formatPExpression(t.pValue)} (${t.significant ? 'Significant' : 'Not Significant'})`,
      })),
      visualizationSummary: 'Group distributions and mean comparisons in the Visualizations module correspond to the tested cohorts.',
      interpretation:
        sigTests.length > 0
          ? `${sigTests.length} of ${hypothesisTests.length} formal hypothesis test${hypothesisTests.length === 1 ? '' : 's'} rejected the null hypothesis at α = 0.05. ${hypothesisTests[0].conclusion}`
          : `None of the ${hypothesisTests.length} executed hypothesis test${hypothesisTests.length === 1 ? '' : 's'} reached statistical significance at α = 0.05; observed group variations cannot be distinguished from sampling noise.`,
      observations: hypothesisTests.map((t) => t.conclusion),
    });
  }

  // Finding 6: Regression & Time Trend
  if (regressions.length > 0) {
    const reg = regressions[0];
    structuredFindings.push({
      id: 'finding-regression',
      analysisName: `Linear Regression Model: ${reg.yColumn} ~ ${reg.xColumn}`,
      objective: `Quantify the linear rate of change and explained variance of "${reg.yColumn}" as a function of "${reg.xColumn}".`,
      methodology: 'Ordinary Least Squares (OLS) simple linear regression with coefficient of determination (R²), residual RMSE, and slope significance test.',
      calculationPerformed: `Fitted y = ${reg.slope.toFixed(4)}x + ${reg.intercept.toFixed(4)} on n = ${reg.n} paired observations.`,
      numericalResults: [
        { label: 'Regression Equation', value: `${reg.yColumn} = ${reg.slope.toFixed(3)} × ${reg.xColumn} ${reg.intercept >= 0 ? '+' : '-'} ${Math.abs(reg.intercept).toFixed(3)}` },
        { label: 'Explained Variance (R²)', value: `${(reg.rSquared * 100).toFixed(1)}% (R² = ${reg.rSquared.toFixed(4)})` },
        { label: 'Pearson r / p-value', value: `r = ${reg.pearsonR.toFixed(3)}, ${formatPExpression(reg.pValue)}` },
        { label: 'Residual Error (RMSE)', value: reg.rmse.toFixed(3) },
      ],
      visualizationId: visualizations.find((v) => v.type === 'scatter')?.id,
      visualizationSummary: `Scatter plot overlays the fitted OLS regression line across ${reg.n} observations.`,
      interpretation: `Each +1 unit increase in "${reg.xColumn}" is associated with an average change of ${reg.slope >= 0 ? '+' : ''}${reg.slope.toFixed(3)} in "${reg.yColumn}". The model explains ${(reg.rSquared * 100).toFixed(1)}% of total variance (RMSE = ${reg.rmse.toFixed(2)}), and the linear slope is ${reg.significant ? 'statistically significant (p < 0.05)' : 'not statistically significant (p ≥ 0.05)'}.`,
      observations: [
        reg.rSquared >= 0.5
          ? `High explanatory power (R² = ${reg.rSquared.toFixed(3)}) indicates "${reg.xColumn}" is a primary linear predictor of "${reg.yColumn}".`
          : `Moderate-to-low R² (${reg.rSquared.toFixed(3)}) indicates additional factors outside "${reg.xColumn}" drive variance in "${reg.yColumn}".`,
        ...(timeTrends.length > 0
          ? [
              `Chronological trend on "${timeTrends[0].metricColumn}" over "${timeTrends[0].dateColumn}" moved ${timeTrends[0].direction} (${timeTrends[0].pctChange >= 0 ? '+' : ''}${timeTrends[0].pctChange.toFixed(1)}% from ${timeTrends[0].points[0].period} to ${timeTrends[0].points[timeTrends[0].points.length - 1].period}).`,
            ]
          : []),
      ],
    });
  }

  // Executive Conclusion grounded strictly in actual results
  const conclusionParts: string[] = [
    `The reconstructed workflow from "${codeAnalysis.fileName}" (${codeAnalysis.language}) transformed "${rawDataset.fileName}" (${rawDataset.rowCount} rows × ${rawDataset.columnCount} columns) into "${cleanedDataset.fileName}" (${cleanedDataset.rowCount} rows × ${cleanedDataset.columnCount} columns), resolving ${cleaningComparison.missingCellsResolved} missing value${cleaningComparison.missingCellsResolved === 1 ? '' : 's'} and removing ${cleaningComparison.duplicatesRemoved} duplicate record${cleaningComparison.duplicatesRemoved === 1 ? '' : 's'}.`,
  ];

  if (hypothesisTests.length > 0) {
    const sigTests = hypothesisTests.filter((t) => t.significant);
    conclusionParts.push(
      `Inferential testing identified ${sigTests.length} statistically significant result${sigTests.length === 1 ? '' : 's'} out of ${hypothesisTests.length} test${hypothesisTests.length === 1 ? '' : 's'} at α = 0.05.`
    );
  }
  if (correlationMatrix && correlationMatrix.strongestPairs.length > 0) {
    const top = correlationMatrix.strongestPairs[0];
    conclusionParts.push(
      `Among numerical features, "${top.colA}" and "${top.colB}" exhibited the strongest linear association (r = ${top.pearson.toFixed(3)}, ${formatPExpression(top.pValue)}).`
    );
  }
  if (regressions.length > 0) {
    const reg = regressions[0];
    conclusionParts.push(
      `Linear modeling of "${reg.yColumn}" against "${reg.xColumn}" accounted for ${(reg.rSquared * 100).toFixed(1)}% of variance (RMSE = ${reg.rmse.toFixed(2)}).`
    );
  }

  return {
    generatedAt: new Date().toISOString(),
    projectTitle: deriveProjectTitle(input.sourceFileName, input.cleanedFileName),
    files: {
      sourceFileName: input.sourceFileName,
      rawFileName: input.rawFileName,
      cleanedFileName: input.cleanedFileName,
    },
    rawDataset,
    cleanedDataset,
    codeAnalysis,
    cleaningComparison,
    workflowStages,
    analysesExecuted,
    descriptiveStats,
    frequencyDistributions,
    groupByAnalyses,
    correlationMatrix,
    hypothesisTests,
    regressions,
    timeTrends,
    histograms,
    visualizations,
    structuredFindings,
    executiveConclusion: conclusionParts.join(' '),
  };
}
