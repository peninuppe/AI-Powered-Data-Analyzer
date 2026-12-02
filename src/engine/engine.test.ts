import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCsvDataset, validateCsvContent } from './csvParser';
import { analyzeSourceCode, validateSourceCodeFile } from './codeAnalyzer';
import { compareRawAndCleaned, executeReproducibleCleaning } from './cleaningEngine';
import {
  chiSquareUpperP,
  computeDescriptiveStats,
  computeLinearRegression,
  fDistributionUpperP,
  pearsonCorrelation,
  runChiSquareTest,
  runOneWayAnova,
  runWelchTTest,
  tDistributionTwoTailedP,
} from './statsEngine';
import { runFullWorkflowAnalysis } from './workflowEngine';
import { SAMPLE_BUNDLES } from './sampleBundles';

test('CSV validation rejects empty and single-line files', () => {
  assert.equal(validateCsvContent('', 'empty.csv').valid, false);
  assert.equal(validateCsvContent('col1,col2\n', 'header_only.csv').valid, false);
  assert.equal(validateCsvContent('col1,col2\n1,2\n3,4', 'valid.csv').valid, true);
});

test('Source code validation rejects unsupported extensions and malformed notebooks', () => {
  assert.equal(validateSourceCodeFile('binary', 'photo.png').valid, false);
  assert.equal(validateSourceCodeFile('{bad json', 'broken.ipynb').valid, false);
  assert.equal(validateSourceCodeFile('import pandas as pd\ndf.describe()', 'script.py').valid, true);
});

test('Statistical p-value distributions match textbook benchmarks', () => {
  // t = 2.228 with df = 10 has two-tailed p ≈ 0.05
  const pT = tDistributionTwoTailedP(2.2281, 10);
  assert.ok(Math.abs(pT - 0.05) < 0.002, `Expected ~0.05, got ${pT}`);

  // F = 3.885 with df1 = 2, df2 = 12 has upper-tail p ≈ 0.05
  const pF = fDistributionUpperP(3.8853, 2, 12);
  assert.ok(Math.abs(pF - 0.05) < 0.002, `Expected ~0.05, got ${pF}`);

  // Chi-Square = 5.991 with df = 2 has upper-tail p ≈ 0.05
  const pChi = chiSquareUpperP(5.9915, 2);
  assert.ok(Math.abs(pChi - 0.05) < 0.002, `Expected ~0.05, got ${pChi}`);
});

test('Pearson correlation and OLS regression compute exact linear fits', () => {
  const xs = [1, 2, 3, 4, 5, 6];
  const ys = [3, 5, 7, 9, 11, 13]; // y = 2x + 1
  const corr = pearsonCorrelation(xs, ys);
  assert.ok(Math.abs(corr.r - 1) < 1e-9);
  assert.equal(corr.pValue, 0);

  const ds = parseCsvDataset('x,y\n1,3\n2,5\n3,7\n4,9\n5,11\n6,13', 'linear.csv');
  const reg = computeLinearRegression(ds, 'x', 'y');
  assert.ok(reg !== null);
  assert.ok(Math.abs(reg.slope - 2) < 1e-9);
  assert.ok(Math.abs(reg.intercept - 1) < 1e-9);
  assert.ok(Math.abs(reg.rSquared - 1) < 1e-9);
});

test('Retail Sales bundle reconstructs cleaning, Welch t-test, regression, and visualizations accurately', () => {
  const retail = SAMPLE_BUNDLES[0];
  const report = runFullWorkflowAnalysis({
    sourceCode: retail.sourceCode,
    sourceFileName: retail.sourceFileName,
    rawCsv: retail.rawCsv,
    rawFileName: retail.rawFileName,
    cleanedCsv: retail.cleanedCsv,
    cleanedFileName: retail.cleanedFileName,
  });

  // Check cleaning diff
  assert.equal(report.cleaningComparison.originalRows, 34);
  assert.equal(report.cleaningComparison.finalRows, 32);
  assert.equal(report.cleaningComparison.duplicatesRemoved, 2);
  assert.equal(report.cleaningComparison.missingCellsResolved, 4);
  assert.deepEqual(report.cleaningComparison.removedColumns, ['internal_notes']);
  assert.deepEqual(report.cleaningComparison.addedColumns, ['net_margin_pct']);

  // Check code inspection
  assert.equal(report.codeAnalysis.language, 'Python');
  assert.ok(report.codeAnalysis.libraries.includes('pandas'));
  assert.ok(report.codeAnalysis.detectedCapabilities.hypothesisTesting);
  assert.ok(report.codeAnalysis.detectedCapabilities.regressionOrTrend);

  // Check Welch t-test (Online revenue is substantially higher than In-Store)
  const tTest = report.hypothesisTests.find((t) => t.testType === 'welch_t_test');
  assert.ok(tTest !== undefined, 'Expected Welch t-test to run');
  assert.equal(tTest.significant, true);
  assert.ok(tTest.pValue < 0.001);

  // Check reproducible cleaning execution
  const repro = executeReproducibleCleaning(
    report.rawDataset,
    report.cleaningComparison,
    report.codeAnalysis,
    report.cleanedDataset
  );
  assert.equal(repro.reproducedRows, 32);
  assert.equal(repro.remainingDuplicates, 0);
  assert.equal(repro.remainingMissingCells, 0);
  assert.ok((repro.comparisonToUploadedCleaned?.cellMatchPct ?? 0) >= 90);
});

test('Clinical Cohort bundle executes ANOVA, Chi-Square, and IQR outlier removal', () => {
  const clinical = SAMPLE_BUNDLES[1];
  const report = runFullWorkflowAnalysis({
    sourceCode: clinical.sourceCode,
    sourceFileName: clinical.sourceFileName,
    rawCsv: clinical.rawCsv,
    rawFileName: clinical.rawFileName,
    cleanedCsv: clinical.cleanedCsv,
    cleanedFileName: clinical.cleanedFileName,
  });

  assert.equal(report.cleaningComparison.originalRows, 31);
  assert.equal(report.cleaningComparison.finalRows, 27);
  assert.equal(report.cleaningComparison.duplicatesRemoved, 1);

  const anova = report.hypothesisTests.find((t) => t.testType === 'one_way_anova');
  assert.ok(anova !== undefined, 'Expected One-Way ANOVA to run');
  assert.equal(anova.significant, true);
  assert.ok(anova.pValue < 0.0001);

  const chiSq = report.hypothesisTests.find((t) => t.testType === 'chi_square');
  assert.ok(chiSq !== undefined, 'Expected Chi-Square test to run');
  assert.equal(chiSq.significant, true);

  // Ensure findings and descriptive stats are populated dynamically
  assert.ok(report.descriptiveStats.length >= 4);
  assert.ok(report.structuredFindings.length >= 4);
  assert.ok(report.visualizations.length >= 4);
});

test('Jupyter notebook (.ipynb) source code extraction parses Python cells cleanly (including UTF-8 BOM)', () => {
  const notebookJson =
    '\uFEFF' +
    JSON.stringify({
      cells: [
        { cell_type: 'markdown', source: ['# Analysis'] },
        { cell_type: 'code', source: ['import pandas as pd\n', 'df = df.drop_duplicates()\n', 'df.describe()\n'] },
      ],
    });
  assert.equal(validateSourceCodeFile(notebookJson, 'study.ipynb').valid, true);
  const res = analyzeSourceCode(notebookJson, 'study.ipynb', ['a', 'b']);
  assert.equal(res.language, 'Python (Jupyter Notebook)');
  assert.ok(res.libraries.includes('pandas'));
  assert.equal(res.detectedCapabilities.dropDuplicates, true);
  assert.equal(res.detectedCapabilities.descriptiveStats, true);
});

test('safeParseJson handles BOM, markdown code fences, and HTML error pages safely', async () => {
  const { safeParseJson } = await import('../utils/jsonUtils');

  const fenced = safeParseJson<{ ok: boolean }>('\uFEFF```json\n{"ok": true}\n```');
  assert.equal(fenced.ok, true);
  if (fenced.ok) assert.equal(fenced.data.ok, true);

  const html = safeParseJson('<!doctype html><html><body>Not found</body></html>');
  assert.equal(html.ok, false);
  if (!html.ok) {
    assert.equal(html.isHtml, true);
    assert.match(html.error, /HTML page instead of JSON/i);
  }
});
