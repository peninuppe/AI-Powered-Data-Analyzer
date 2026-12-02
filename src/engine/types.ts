export type ColumnKind = 'numeric' | 'date' | 'boolean' | 'categorical' | 'text';

export interface ParsedDataset {
  fileName: string;
  headers: string[];
  rows: Record<string, string>[];
  rowCount: number;
  columnCount: number;
  duplicateRowCount: number;
  totalMissingCells: number;
  missingRate: number;
  columns: ColumnProfile[];
  qualityIssues: string[];
}

export interface ColumnProfile {
  name: string;
  kind: ColumnKind;
  nonNullCount: number;
  missingCount: number;
  missingPct: number;
  uniqueCount: number;
  sampleValues: string[];
  hasWhitespaceIssues: boolean;
  hasInconsistentCasing: boolean;
  hasCurrencyOrSymbolFormatting: boolean;
  outlierCount: number;
  numericMin?: number;
  numericMax?: number;
  numericMean?: number;
}

export interface CodeOperationMatch {
  id: string;
  category: 'cleaning' | 'preprocessing' | 'analysis' | 'statistics' | 'visualization' | 'output';
  label: string;
  technique: string;
  lineNumbers: number[];
  snippets: string[];
  evidence: string;
}

export interface CodeAnalysisResult {
  fileName: string;
  language: string;
  lineCount: number;
  extractedSource: string;
  libraries: string[];
  functions: string[];
  cleaningOperations: CodeOperationMatch[];
  preprocessingOperations: CodeOperationMatch[];
  statisticalOperations: CodeOperationMatch[];
  analyticalOperations: CodeOperationMatch[];
  visualizationOperations: CodeOperationMatch[];
  outputOperations: CodeOperationMatch[];
  referencedColumns: string[];
  detectedCapabilities: {
    descriptiveStats: boolean;
    frequencyDistribution: boolean;
    groupByAnalysis: boolean;
    correlationAnalysis: boolean;
    hypothesisTesting: boolean;
    regressionOrTrend: boolean;
    outlierAnalysis: boolean;
    dropDuplicates: boolean;
    handleMissing: boolean;
    typeConversion: boolean;
    stringNormalization: boolean;
    featureEngineering: boolean;
    scalingOrEncoding: boolean;
  };
  detectedCharts: Array<'bar' | 'histogram' | 'scatter' | 'line' | 'heatmap' | 'box' | 'pie'>;
  executionSequence: string[];
}

export interface ColumnDiff {
  column: string;
  status: 'preserved' | 'removed' | 'added' | 'modified' | 'renamed';
  rawType?: ColumnKind;
  cleanedType?: ColumnKind;
  rawMissing: number;
  cleanedMissing: number;
  rawUnique: number;
  cleanedUnique: number;
  rawOutliers: number;
  cleanedOutliers: number;
  notes: string[];
}

export interface CleaningComparisonResult {
  originalRows: number;
  finalRows: number;
  rowsDelta: number;
  originalColumns: number;
  finalColumns: number;
  columnsDelta: number;
  rawMissingCells: number;
  cleanedMissingCells: number;
  missingCellsResolved: number;
  rawDuplicates: number;
  cleanedDuplicates: number;
  duplicatesRemoved: number;
  removedColumns: string[];
  addedColumns: string[];
  renamedColumns: Array<{ from: string; to: string }>;
  dtypeChanges: Array<{ column: string; from: ColumnKind; to: ColumnKind }>;
  columnDiffs: ColumnDiff[];
  identifiedSteps: Array<{
    step: string;
    category: string;
    sourceSupport: 'code-and-data' | 'data-observed' | 'code-declared';
    detail: string;
  }>;
}

export interface ReproducedCleaningResult {
  reproducedRows: number;
  reproducedColumns: number;
  remainingMissingCells: number;
  remainingDuplicates: number;
  operationsApplied: string[];
  comparisonToUploadedCleaned?: {
    rowCountMatch: boolean;
    columnMatchPct: number;
    cellMatchPct: number;
    rowDelta: number;
    matchedColumns: string[];
    summary: string;
  };
  previewHeaders: string[];
  previewRows: Record<string, string>[];
  cleanedCsvText: string;
}

export interface DescriptiveStatRow {
  column: string;
  count: number;
  missing: number;
  mean: number;
  median: number;
  mode: number | null;
  min: number;
  q1: number;
  q3: number;
  iqr: number;
  max: number;
  stdDev: number;
  variance: number;
  skewness: number;
  outlierCount: number;
}

export interface FrequencyDistributionResult {
  column: string;
  totalNonNull: number;
  uniqueCount: number;
  items: Array<{
    value: string;
    count: number;
    percentage: number;
  }>;
}

export interface GroupByAnalysisResult {
  groupColumn: string;
  metricColumn: string;
  groups: Array<{
    group: string;
    count: number;
    mean: number;
    median: number;
    sum: number;
    min: number;
    max: number;
    stdDev: number;
  }>;
}

export interface CorrelationMatrixResult {
  columns: string[];
  pearson: number[][];
  spearman: number[][];
  pValues: number[][];
  strongestPairs: Array<{
    colA: string;
    colB: string;
    pearson: number;
    spearman: number;
    pValue: number;
    n: number;
    significant: boolean;
  }>;
}

export interface HypothesisTestResult {
  id: string;
  testType: 'welch_t_test' | 'one_way_anova' | 'chi_square' | 'pearson_significance';
  title: string;
  variables: string[];
  statisticName: string;
  statisticValue: number;
  degreesOfFreedom: string;
  pValue: number;
  alpha: number;
  significant: boolean;
  sampleSize: number;
  groupSummary: Array<{ label: string; n: number; value: string }>;
  conclusion: string;
}

export interface RegressionResult {
  xColumn: string;
  yColumn: string;
  n: number;
  slope: number;
  intercept: number;
  rSquared: number;
  pearsonR: number;
  pValue: number;
  rmse: number;
  significant: boolean;
  points: Array<{ x: number; y: number; predicted: number }>;
}

export interface TimeTrendResult {
  dateColumn: string;
  metricColumn: string;
  points: Array<{
    period: string;
    mean: number;
    sum: number;
    count: number;
  }>;
  direction: 'upward' | 'downward' | 'flat';
  pctChange: number;
}

export interface HistogramData {
  column: string;
  bins: Array<{
    range: string;
    start: number;
    end: number;
    count: number;
  }>;
}

export interface VisualizationSpec {
  id: string;
  type: 'bar' | 'histogram' | 'scatter' | 'line' | 'heatmap' | 'box' | 'pie' | 'cleaning_comparison';
  title: string;
  subtitle: string;
  xLabel: string;
  yLabel: string;
  sourceReason: string;
  columnRefs: string[];
}

export interface StructuredFinding {
  id: string;
  analysisName: string;
  objective: string;
  methodology: string;
  calculationPerformed: string;
  numericalResults: Array<{ label: string; value: string }>;
  visualizationId?: string;
  visualizationSummary: string;
  interpretation: string;
  observations: string[];
}

export interface WorkflowStage {
  index: number;
  name: string;
  status: 'verified' | 'partial' | 'not-detected';
  summary: string;
  metrics: string[];
}

export interface FullAnalysisReport {
  generatedAt: string;
  projectTitle: string;
  files: {
    sourceFileName: string;
    rawFileName: string;
    cleanedFileName: string;
  };
  rawDataset: ParsedDataset;
  cleanedDataset: ParsedDataset;
  codeAnalysis: CodeAnalysisResult;
  cleaningComparison: CleaningComparisonResult;
  workflowStages: WorkflowStage[];
  analysesExecuted: string[];
  descriptiveStats: DescriptiveStatRow[];
  frequencyDistributions: FrequencyDistributionResult[];
  groupByAnalyses: GroupByAnalysisResult[];
  correlationMatrix: CorrelationMatrixResult | null;
  hypothesisTests: HypothesisTestResult[];
  regressions: RegressionResult[];
  timeTrends: TimeTrendResult[];
  histograms: HistogramData[];
  visualizations: VisualizationSpec[];
  structuredFindings: StructuredFinding[];
  executiveConclusion: string;
}

export interface AiDeepAuditResult {
  workflowSummary: string;
  cleaningVerificationNotes: string[];
  methodologicalStrengths: string[];
  potentialCaveats: string[];
  recommendedChecks: string[];
}
