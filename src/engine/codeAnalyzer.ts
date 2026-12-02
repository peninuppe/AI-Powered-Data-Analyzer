import type { CodeAnalysisResult, CodeOperationMatch } from './types.ts';

const ALLOWED_CODE_EXTENSIONS = new Set([
  '.py',
  '.ipynb',
  '.r',
  '.rmd',
  '.js',
  '.ts',
  '.jsx',
  '.tsx',
  '.sql',
  '.txt',
]);

export function validateSourceCodeFile(content: string, fileName: string): { valid: boolean; error?: string } {
  const lower = fileName.toLowerCase();
  const dotIdx = lower.lastIndexOf('.');
  const ext = dotIdx >= 0 ? lower.slice(dotIdx) : '';
  if (!ALLOWED_CODE_EXTENSIONS.has(ext)) {
    return {
      valid: false,
      error: `Unsupported source code format "${ext || 'unknown'}". Upload a .py, .ipynb, .R, .js, .ts, or .sql file.`,
    };
  }
  if (!content.trim()) {
    return { valid: false, error: `"${fileName}" is empty.` };
  }
  if (ext === '.ipynb') {
    try {
      const parsed = JSON.parse(content.replace(/^\uFEFF/, '').trim());
      if (!parsed || !Array.isArray(parsed.cells)) {
        return { valid: false, error: `"${fileName}" is not a valid Jupyter Notebook (.ipynb) JSON structure.` };
      }
    } catch {
      return { valid: false, error: `"${fileName}" could not be parsed as valid JSON (.ipynb).` };
    }
  }
  return { valid: true };
}

function extractNotebookCode(rawContent: string): string {
  try {
    const nb = JSON.parse(rawContent.replace(/^\uFEFF/, '').trim());
    if (!Array.isArray(nb.cells)) return rawContent;
    const codeBlocks: string[] = [];
    for (const cell of nb.cells) {
      if (cell.cell_type === 'code' && cell.source) {
        const text = Array.isArray(cell.source) ? cell.source.join('') : String(cell.source);
        if (text.trim()) codeBlocks.push(text);
      }
    }
    return codeBlocks.join('\n\n');
  } catch {
    return rawContent;
  }
}

function detectLanguage(fileName: string, code: string): string {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.py')) return 'Python';
  if (lower.endsWith('.ipynb')) return 'Python (Jupyter Notebook)';
  if (lower.endsWith('.r') || lower.endsWith('.rmd')) return 'R';
  if (lower.endsWith('.sql')) return 'SQL';
  if (lower.endsWith('.ts') || lower.endsWith('.tsx')) return 'TypeScript';
  if (lower.endsWith('.js') || lower.endsWith('.jsx')) return 'JavaScript';
  if (/\bimport\s+pandas\b|\bdef\s+\w+\(/.test(code)) return 'Python';
  if (/\blibrary\s*\(/.test(code)) return 'R';
  return 'Script';
}

function extractLibraries(code: string, language: string): string[] {
  const libs = new Set<string>();
  const lines = code.split(/\r?\n/);

  for (const line of lines) {
    const trimmed = line.trim();
    if (language.startsWith('Python')) {
      const imp = trimmed.match(/^import\s+([a-zA-Z0-9_.,\s]+)/);
      if (imp) {
        for (const part of imp[1].split(',')) {
          const name = part.trim().split(/\s+as\s+/)[0].split('.')[0].trim();
          if (name) libs.add(name);
        }
      }
      const frm = trimmed.match(/^from\s+([a-zA-Z0-9_.]+)\s+import\s+/);
      if (frm) {
        libs.add(frm[1].split('.')[0]);
      }
    } else if (language === 'R') {
      const rLib = trimmed.match(/(?:library|require)\s*\(\s*["']?([a-zA-Z0-9_.]+)["']?\s*\)/);
      if (rLib) libs.add(rLib[1]);
    } else if (language === 'JavaScript' || language === 'TypeScript') {
      const esm = trimmed.match(/from\s+['"]([^'"]+)['"]/);
      if (esm) libs.add(esm[1]);
      const cjs = trimmed.match(/require\s*\(\s*['"]([^'"]+)['"]\s*\)/);
      if (cjs) libs.add(cjs[1]);
    }
  }
  return Array.from(libs);
}

function extractFunctions(code: string, language: string): string[] {
  const fns = new Set<string>();
  const lines = code.split(/\r?\n/);
  for (const line of lines) {
    if (language.startsWith('Python')) {
      const m = line.match(/^\s*def\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*\(/);
      if (m) fns.add(m[1]);
    } else if (language === 'R') {
      const m = line.match(/^\s*([a-zA-Z_.][a-zA-Z0-9_.]*)\s*(?:<-|=)\s*function\s*\(/);
      if (m) fns.add(m[1]);
    } else if (language === 'JavaScript' || language === 'TypeScript') {
      const m = line.match(/(?:function\s+([a-zA-Z_][a-zA-Z0-9_]*)|(?:const|let)\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*=\s*(?:async\s*)?\()/);
      if (m && (m[1] || m[2])) fns.add(m[1] || m[2]);
    }
  }
  return Array.from(fns);
}

interface PatternRule {
  id: string;
  category: CodeOperationMatch['category'];
  label: string;
  technique: string;
  regex: RegExp;
  evidence: string;
}

const PATTERN_RULES: PatternRule[] = [
  // Cleaning
  {
    id: 'drop-duplicates',
    category: 'cleaning',
    label: 'Duplicate Record Removal',
    technique: 'Exact or subset deduplication',
    regex: /\b(?:drop_duplicates|distinct|unique|duplicated)\s*\(|\bSELECT\s+DISTINCT\b/i,
    evidence: 'Detected duplicate filtering call in source code',
  },
  {
    id: 'drop-missing',
    category: 'cleaning',
    label: 'Missing Row / Column Dropping',
    technique: 'Listwise deletion of null entries',
    regex: /\b(?:dropna|na\.omit|drop_na|complete\.cases)\s*\(|\bIS\s+NOT\s+NULL\b/i,
    evidence: 'Detected explicit null-dropping instruction',
  },
  {
    id: 'impute-missing',
    category: 'cleaning',
    label: 'Missing Value Imputation',
    technique: 'Statistical or constant null filling',
    regex: /\b(?:fillna|SimpleImputer|KNNImputer|replace_na|coalesce|interpolate)\s*\(/i,
    evidence: 'Detected missing-value imputation routine',
  },
  {
    id: 'outlier-filtering',
    category: 'cleaning',
    label: 'Outlier Detection & Filtering',
    technique: 'IQR fence or Z-score filtering',
    regex: /(?:\bquantile\s*\(\s*0?\.(?:25|75)|\biqr\b|\bzscore\b|\bclip\s*\(|1\.5\s*\*\s*iqr)/i,
    evidence: 'Detected IQR or Z-score outlier boundary filtering',
  },
  {
    id: 'string-normalization',
    category: 'cleaning',
    label: 'String & Category Standardization',
    technique: 'Whitespace trimming, casing normalization, symbol stripping',
    regex: /(?:\.str\.(?:strip|lower|upper|title|replace)|\b(?:str_trim|tolower|toupper|TRIM|LOWER|UPPER)\s*\()/i,
    evidence: 'Detected string trimming, casing, or regex replacement',
  },
  {
    id: 'column-drop-rename',
    category: 'cleaning',
    label: 'Column Removal / Renaming',
    technique: 'Schema pruning or column standardization',
    regex: /(?:\.drop\s*\(|\.rename\s*\(|\bselect\s*\(\s*-|\bcolnames\s*\(|\bdf\.columns\s*=)/i,
    evidence: 'Detected explicit column dropping or renaming',
  },

  // Preprocessing
  {
    id: 'dtype-conversion',
    category: 'preprocessing',
    label: 'Data Type Conversion',
    technique: 'Numeric or datetime parsing/casting',
    regex: /\b(?:to_numeric|to_datetime|astype|as\.numeric|as\.Date|parseFloat|CAST|strptime)\s*\(/i,
    evidence: 'Detected explicit type casting or date parsing',
  },
  {
    id: 'feature-engineering',
    category: 'preprocessing',
    label: 'Derived Feature Engineering',
    technique: 'Calculated columns, ratios, or binning',
    regex: /(?:\bpd\.q?cut\s*\(|\bnp\.where\s*\(|\bmutate\s*\(|\bCASE\s+WHEN\b|\bassign\s*\(|\blambda\s+\w+:)/i,
    evidence: 'Detected derived column computation or discretization',
  },
  {
    id: 'scaling-encoding',
    category: 'preprocessing',
    label: 'Scaling / Categorical Encoding',
    technique: 'Standardization, normalization, or one-hot encoding',
    regex: /\b(?:StandardScaler|MinMaxScaler|RobustScaler|OneHotEncoder|LabelEncoder|get_dummies)\b/i,
    evidence: 'Detected feature scaling or categorical encoding',
  },

  // Statistics
  {
    id: 'descriptive-stats',
    category: 'statistics',
    label: 'Descriptive Statistics',
    technique: 'Central tendency and dispersion metrics',
    regex: /(?:\.(?:describe|mean|median|mode|std|var)\s*\(|\b(?:summary|quantile)\s*\()/i,
    evidence: 'Detected descriptive summary statistics calls',
  },
  {
    id: 'correlation',
    category: 'statistics',
    label: 'Correlation Analysis',
    technique: 'Pearson or Spearman correlation coefficients',
    regex: /(?:\.corr\s*\(|\b(?:pearsonr|spearmanr|cor|corrcoef)\s*\()/i,
    evidence: 'Detected pairwise correlation computation',
  },
  {
    id: 'hypothesis-ttest',
    category: 'statistics',
    label: 'Two-Sample T-Test',
    technique: 'Student or Welch independent t-test',
    regex: /\b(?:ttest_ind|ttest_1samp|ttest_rel|t\.test)\s*\(/i,
    evidence: 'Detected t-test hypothesis testing routine',
  },
  {
    id: 'hypothesis-anova',
    category: 'statistics',
    label: 'One-Way ANOVA F-Test',
    technique: 'Between-group variance analysis',
    regex: /\b(?:f_oneway|anova_lm|aov|oneway\.test)\s*\(/i,
    evidence: 'Detected ANOVA group variance test',
  },
  {
    id: 'hypothesis-chisq',
    category: 'statistics',
    label: 'Chi-Square Test of Independence',
    technique: 'Categorical contingency table test',
    regex: /\b(?:chi2_contingency|chisquare|chisq\.test|crosstab)\s*\(/i,
    evidence: 'Detected Chi-Square contingency test',
  },

  // Analysis
  {
    id: 'frequency-dist',
    category: 'analysis',
    label: 'Frequency Distribution Analysis',
    technique: 'Category counts and relative proportions',
    regex: /(?:\b(?:value_counts|table|count)\s*\(|\bGROUP\s+BY\b.*\bCOUNT\s*\()/i,
    evidence: 'Detected categorical frequency tabulation',
  },
  {
    id: 'groupby-agg',
    category: 'analysis',
    label: 'Group-Wise Aggregation',
    technique: 'Segmented metric comparison across groups',
    regex: /(?:\b(?:groupby|pivot_table|group_by|aggregate)\s*\(|\bGROUP\s+BY\b)/i,
    evidence: 'Detected group-wise aggregation or pivot operation',
  },
  {
    id: 'regression-trend',
    category: 'analysis',
    label: 'Regression & Trend Modeling',
    technique: 'Ordinary least squares linear fit or temporal trend',
    regex: /\b(?:LinearRegression|linregress|polyfit|OLS|lm|rolling|resample|regplot)\s*\(/i,
    evidence: 'Detected linear regression or rolling/temporal trend analysis',
  },

  // Visualizations
  {
    id: 'viz-bar',
    category: 'visualization',
    label: 'Bar Chart Visualization',
    technique: 'Categorical or grouped bar comparison',
    regex: /(?:\b(?:barplot|bar|geom_bar|geom_col|px\.bar)\s*\(|kind\s*=\s*['"]bar['"])/i,
    evidence: 'Detected bar chart generation call',
  },
  {
    id: 'viz-hist',
    category: 'visualization',
    label: 'Histogram / Distribution Plot',
    technique: 'Numeric distribution binning',
    regex: /(?:\b(?:histplot|distplot|kdeplot|geom_histogram|px\.histogram)\s*\(|\.hist\s*\(|kind\s*=\s*['"]hist['"])/i,
    evidence: 'Detected histogram / distribution visualization call',
  },
  {
    id: 'viz-scatter',
    category: 'visualization',
    label: 'Scatter / Regression Plot',
    technique: 'Bivariate relationship plotting',
    regex: /\b(?:scatterplot|scatter|regplot|lmplot|geom_point|px\.scatter)\s*\(/i,
    evidence: 'Detected scatter plot generation call',
  },
  {
    id: 'viz-line',
    category: 'visualization',
    label: 'Line / Trend Chart',
    technique: 'Temporal or sequential series line chart',
    regex: /(?:\b(?:lineplot|geom_line|px\.line)\s*\(|plt\.plot\s*\(|kind\s*=\s*['"]line['"])/i,
    evidence: 'Detected line/trend plot call',
  },
  {
    id: 'viz-heatmap',
    category: 'visualization',
    label: 'Correlation Heatmap',
    technique: 'Matrix intensity visualization',
    regex: /\b(?:heatmap|matshow|imshow|px\.imshow|corrplot)\s*\(/i,
    evidence: 'Detected heatmap / correlation matrix plot',
  },
  {
    id: 'viz-box',
    category: 'visualization',
    label: 'Box / Outlier Plot',
    technique: 'Quartile and outlier distribution summary',
    regex: /\b(?:boxplot|violinplot|geom_boxplot|px\.box)\s*\(/i,
    evidence: 'Detected box or violin plot call',
  },
  {
    id: 'viz-pie',
    category: 'visualization',
    label: 'Proportion / Pie Chart',
    technique: 'Share-of-total composition chart',
    regex: /(?:\.pie\s*\(|px\.pie\s*\(|kind\s*=\s*['"]pie['"])/i,
    evidence: 'Detected pie/proportion chart call',
  },

  // Outputs
  {
    id: 'output-csv',
    category: 'output',
    label: 'Cleaned Dataset Export',
    technique: 'Writing processed dataframe to CSV',
    regex: /\b(?:to_csv|write\.csv|write_csv)\s*\(/i,
    evidence: 'Detected cleaned CSV export instruction',
  },
  {
    id: 'output-report',
    category: 'output',
    label: 'Figure / Report Output',
    technique: 'Saving rendered figures or summary reports',
    regex: /\b(?:savefig|to_excel|to_json|ggsave|ReportLab)\b/i,
    evidence: 'Detected figure or report export instruction',
  },
];

export function analyzeSourceCode(
  rawContent: string,
  fileName: string,
  knownColumns: string[] = []
): CodeAnalysisResult {
  const validation = validateSourceCodeFile(rawContent, fileName);
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  const extractedSource = fileName.toLowerCase().endsWith('.ipynb')
    ? extractNotebookCode(rawContent)
    : rawContent;

  const language = detectLanguage(fileName, extractedSource);
  const lines = extractedSource.split(/\r?\n/);
  const libraries = extractLibraries(extractedSource, language);
  const functions = extractFunctions(extractedSource, language);

  const matchesById = new Map<string, CodeOperationMatch>();
  const sequenceEvents: Array<{ firstLine: number; label: string }> = [];

  for (const rule of PATTERN_RULES) {
    const matchedLines: number[] = [];
    const snippets: string[] = [];
    lines.forEach((line, idx) => {
      const stripped = line.trim();
      if (!stripped || stripped.startsWith('#') || stripped.startsWith('//') || stripped.startsWith('--')) {
        return;
      }
      if (rule.regex.test(stripped)) {
        matchedLines.push(idx + 1);
        if (snippets.length < 3) {
          snippets.push(stripped.length > 110 ? `${stripped.slice(0, 107)}...` : stripped);
        }
      }
    });

    if (matchedLines.length > 0) {
      matchesById.set(rule.id, {
        id: rule.id,
        category: rule.category,
        label: rule.label,
        technique: rule.technique,
        lineNumbers: matchedLines,
        snippets,
        evidence: rule.evidence,
      });
      sequenceEvents.push({ firstLine: matchedLines[0], label: `${rule.label} (line ${matchedLines[0]})` });
    }
  }

  // Detect column names referenced inside the source code
  const referencedColumns = knownColumns.filter((col) => {
    const escaped = col.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const colRegex = new RegExp(`['"\`]${escaped}['"\`]|\\.${escaped}\\b`, 'i');
    return colRegex.test(extractedSource);
  });

  const allMatches = Array.from(matchesById.values());
  const cleaningOperations = allMatches.filter((m) => m.category === 'cleaning');
  const preprocessingOperations = allMatches.filter((m) => m.category === 'preprocessing');
  const statisticalOperations = allMatches.filter((m) => m.category === 'statistics');
  const analyticalOperations = allMatches.filter((m) => m.category === 'analysis');
  const visualizationOperations = allMatches.filter((m) => m.category === 'visualization');
  const outputOperations = allMatches.filter((m) => m.category === 'output');

  const has = (id: string) => matchesById.has(id);

  const detectedCharts: CodeAnalysisResult['detectedCharts'] = [];
  if (has('viz-bar')) detectedCharts.push('bar');
  if (has('viz-hist')) detectedCharts.push('histogram');
  if (has('viz-scatter')) detectedCharts.push('scatter');
  if (has('viz-line')) detectedCharts.push('line');
  if (has('viz-heatmap')) detectedCharts.push('heatmap');
  if (has('viz-box')) detectedCharts.push('box');
  if (has('viz-pie')) detectedCharts.push('pie');

  sequenceEvents.sort((a, b) => a.firstLine - b.firstLine);

  return {
    fileName,
    language,
    lineCount: lines.length,
    extractedSource,
    libraries,
    functions,
    cleaningOperations,
    preprocessingOperations,
    statisticalOperations,
    analyticalOperations,
    visualizationOperations,
    outputOperations,
    referencedColumns,
    detectedCapabilities: {
      descriptiveStats: has('descriptive-stats'),
      frequencyDistribution: has('frequency-dist'),
      groupByAnalysis: has('groupby-agg'),
      correlationAnalysis: has('correlation'),
      hypothesisTesting: has('hypothesis-ttest') || has('hypothesis-anova') || has('hypothesis-chisq'),
      regressionOrTrend: has('regression-trend'),
      outlierAnalysis: has('outlier-filtering') || has('viz-box'),
      dropDuplicates: has('drop-duplicates'),
      handleMissing: has('drop-missing') || has('impute-missing'),
      typeConversion: has('dtype-conversion'),
      stringNormalization: has('string-normalization'),
      featureEngineering: has('feature-engineering'),
      scalingOrEncoding: has('scaling-encoding'),
    },
    detectedCharts,
    executionSequence: sequenceEvents.map((e) => e.label),
  };
}
