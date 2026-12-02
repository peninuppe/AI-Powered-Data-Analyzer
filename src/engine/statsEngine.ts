import { isMissingValue, parseNumericValue, quantileSorted } from './csvParser.ts';
import type {
  CorrelationMatrixResult,
  DescriptiveStatRow,
  FrequencyDistributionResult,
  GroupByAnalysisResult,
  HistogramData,
  HypothesisTestResult,
  ParsedDataset,
  RegressionResult,
  TimeTrendResult,
} from './types.ts';

// --- Special Mathematical Functions for Accurate Statistical P-Values ---

function logGamma(z: number): number {
  // Lanczos approximation (g=7, n=9)
  const p = [
    0.99999999999980993,
    676.5203681218851,
    -1259.1392167224028,
    771.32342877765313,
    -176.61502916214059,
    12.507343278686905,
    -0.13857109526572012,
    9.9843695780195716e-6,
    1.5056327351493116e-7,
  ];
  if (z < 0.5) {
    return Math.log(Math.PI / Math.sin(Math.PI * z)) - logGamma(1 - z);
  }
  const zz = z - 1;
  let x = p[0];
  for (let i = 1; i < p.length; i++) {
    x += p[i] / (zz + i);
  }
  const t = zz + 7.5;
  return 0.5 * Math.log(2 * Math.PI) + (zz + 0.5) * Math.log(t) - t + Math.log(x);
}

function betacf(a: number, b: number, x: number): number {
  const MAXIT = 200;
  const EPS = 3.0e-12;
  const FPMIN = 1.0e-30;
  const qab = a + b;
  const qap = a + 1.0;
  const qam = a - 1.0;
  let c = 1.0;
  let d = 1.0 - (qab * x) / qap;
  if (Math.abs(d) < FPMIN) d = FPMIN;
  d = 1.0 / d;
  let h = d;
  for (let m = 1; m <= MAXIT; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1.0 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1.0 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1.0 / d;
    h *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1.0 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1.0 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1.0 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1.0) < EPS) break;
  }
  return h;
}

export function regularizedIncompleteBeta(a: number, b: number, x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(
    logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x)
  );
  if (x < (a + 1) / (a + b + 2)) {
    return (bt * betacf(a, b, x)) / a;
  }
  return 1 - (bt * betacf(b, a, 1 - x)) / b;
}

/** Two-tailed p-value from Student's t-distribution */
export function tDistributionTwoTailedP(tAbs: number, df: number): number {
  if (!Number.isFinite(tAbs) || df <= 0) return 1;
  if (tAbs === 0) return 1;
  const x = df / (df + tAbs * tAbs);
  const p = regularizedIncompleteBeta(df / 2, 0.5, x);
  return Math.max(0, Math.min(1, p));
}

/** Upper-tail p-value from Snedecor's F-distribution */
export function fDistributionUpperP(fVal: number, df1: number, df2: number): number {
  if (!Number.isFinite(fVal) || fVal <= 0 || df1 <= 0 || df2 <= 0) return 1;
  const x = df2 / (df2 + df1 * fVal);
  const p = regularizedIncompleteBeta(df2 / 2, df1 / 2, x);
  return Math.max(0, Math.min(1, p));
}

/** Upper-tail p-value from Chi-Square distribution via regularized upper incomplete gamma */
export function chiSquareUpperP(chi2: number, df: number): number {
  if (!Number.isFinite(chi2) || chi2 <= 0 || df <= 0) return 1;
  const a = df / 2;
  const x = chi2 / 2;
  const gln = logGamma(a);

  if (x < a + 1) {
    // Series representation for P(a, x), return Q = 1 - P
    let ap = a;
    let sum = 1 / a;
    let del = sum;
    for (let n = 1; n <= 200; n++) {
      ap += 1;
      del *= x / ap;
      sum += del;
      if (Math.abs(del) < Math.abs(sum) * 1e-12) break;
    }
    const pLower = sum * Math.exp(-x + a * Math.log(x) - gln);
    return Math.max(0, Math.min(1, 1 - pLower));
  }

  // Continued fraction for Q(a, x)
  let b = x + 1 - a;
  let c = 1e30;
  let d = 1 / b;
  let h = d;
  for (let i = 1; i <= 200; i++) {
    const an = -i * (i - a);
    b += 2;
    d = an * d + b;
    if (Math.abs(d) < 1e-30) d = 1e-30;
    c = b + an / c;
    if (Math.abs(c) < 1e-30) c = 1e-30;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < 1e-12) break;
  }
  const qUpper = Math.exp(-x + a * Math.log(x) - gln) * h;
  return Math.max(0, Math.min(1, qUpper));
}

// --- Core Helpers ---

function extractNumericArray(dataset: ParsedDataset, col: string): number[] {
  const arr: number[] = [];
  for (const row of dataset.rows) {
    const v = parseNumericValue(row[col]);
    if (v !== null) arr.push(v);
  }
  return arr;
}

export function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((acc, v) => acc + v, 0) / values.length;
}

export function sampleVariance(values: number[]): number {
  if (values.length < 2) return 0;
  const m = mean(values);
  let sumSq = 0;
  for (const v of values) {
    const d = v - m;
    sumSq += d * d;
  }
  return sumSq / (values.length - 1);
}

export function sampleStdDev(values: number[]): number {
  return Math.sqrt(sampleVariance(values));
}

function computeMode(values: number[]): number | null {
  if (values.length === 0) return null;
  const freq = new Map<number, number>();
  let maxFreq = 0;
  let modeVal: number | null = null;
  for (const v of values) {
    const key = Math.round(v * 10000) / 10000;
    const next = (freq.get(key) ?? 0) + 1;
    freq.set(key, next);
    if (next > maxFreq) {
      maxFreq = next;
      modeVal = key;
    }
  }
  return maxFreq > 1 ? modeVal : null;
}

function computeSkewness(values: number[], m: number, sd: number): number {
  if (values.length < 3 || sd === 0) return 0;
  const n = values.length;
  let sumCube = 0;
  for (const v of values) {
    sumCube += Math.pow((v - m) / sd, 3);
  }
  return (n / ((n - 1) * (n - 2))) * sumCube;
}

function assignRanks(values: number[]): number[] {
  const indexed = values.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v);
  const ranks = new Array<number>(values.length);
  let i = 0;
  while (i < indexed.length) {
    let j = i;
    while (j + 1 < indexed.length && indexed[j + 1].v === indexed[i].v) {
      j++;
    }
    const avgRank = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) {
      ranks[indexed[k].i] = avgRank;
    }
    i = j + 1;
  }
  return ranks;
}

export function pearsonCorrelation(x: number[], y: number[]): { r: number; pValue: number; n: number } {
  const n = Math.min(x.length, y.length);
  if (n < 3) return { r: 0, pValue: 1, n };
  const mx = mean(x);
  const my = mean(y);
  let num = 0;
  let dx2 = 0;
  let dy2 = 0;
  for (let i = 0; i < n; i++) {
    const dx = x[i] - mx;
    const dy = y[i] - my;
    num += dx * dy;
    dx2 += dx * dx;
    dy2 += dy * dy;
  }
  const denom = Math.sqrt(dx2 * dy2);
  if (denom === 0) return { r: 0, pValue: 1, n };
  const r = Math.max(-1, Math.min(1, num / denom));
  if (Math.abs(r) >= 1) return { r, pValue: 0, n };
  const tStat = Math.abs(r) * Math.sqrt((n - 2) / (1 - r * r));
  const pValue = tDistributionTwoTailedP(tStat, n - 2);
  return { r, pValue, n };
}

export function spearmanCorrelation(x: number[], y: number[]): number {
  const n = Math.min(x.length, y.length);
  if (n < 3) return 0;
  const rx = assignRanks(x.slice(0, n));
  const ry = assignRanks(y.slice(0, n));
  return pearsonCorrelation(rx, ry).r;
}

// --- Public Analytical Procedures ---

export function computeDescriptiveStats(dataset: ParsedDataset): DescriptiveStatRow[] {
  const numericCols = dataset.columns.filter((c) => c.kind === 'numeric');
  const results: DescriptiveStatRow[] = [];

  for (const col of numericCols) {
    const values = extractNumericArray(dataset, col.name);
    if (values.length === 0) continue;
    const sorted = [...values].sort((a, b) => a - b);
    const m = mean(values);
    const med = quantileSorted(sorted, 0.5);
    const q1 = quantileSorted(sorted, 0.25);
    const q3 = quantileSorted(sorted, 0.75);
    const iqr = q3 - q1;
    const variance = sampleVariance(values);
    const sd = Math.sqrt(variance);
    const low = q1 - 1.5 * iqr;
    const high = q3 + 1.5 * iqr;
    const outlierCount = iqr > 0 ? sorted.filter((v) => v < low || v > high).length : 0;

    results.push({
      column: col.name,
      count: values.length,
      missing: col.missingCount,
      mean: m,
      median: med,
      mode: computeMode(values),
      min: sorted[0],
      q1,
      q3,
      iqr,
      max: sorted[sorted.length - 1],
      stdDev: sd,
      variance,
      skewness: computeSkewness(values, m, sd),
      outlierCount,
    });
  }

  return results;
}

export function computeFrequencyDistributions(dataset: ParsedDataset): FrequencyDistributionResult[] {
  const catCols = dataset.columns.filter(
    (c) => (c.kind === 'categorical' || c.kind === 'boolean') && c.uniqueCount >= 2 && c.uniqueCount <= 25
  );

  return catCols.map((col) => {
    const counts = new Map<string, number>();
    let totalNonNull = 0;
    for (const row of dataset.rows) {
      const val = (row[col.name] ?? '').trim();
      if (isMissingValue(val)) continue;
      totalNonNull++;
      counts.set(val, (counts.get(val) ?? 0) + 1);
    }
    const items = Array.from(counts.entries())
      .map(([value, count]) => ({
        value,
        count,
        percentage: totalNonNull > 0 ? (count / totalNonNull) * 100 : 0,
      }))
      .sort((a, b) => b.count - a.count);

    return {
      column: col.name,
      totalNonNull,
      uniqueCount: items.length,
      items,
    };
  });
}

export function computeGroupByAnalysis(
  dataset: ParsedDataset,
  groupColumn: string,
  metricColumn: string
): GroupByAnalysisResult | null {
  const buckets = new Map<string, number[]>();
  for (const row of dataset.rows) {
    const g = (row[groupColumn] ?? '').trim();
    const m = parseNumericValue(row[metricColumn]);
    if (isMissingValue(g) || m === null) continue;
    if (!buckets.has(g)) buckets.set(g, []);
    buckets.get(g)!.push(m);
  }
  if (buckets.size < 2) return null;

  const groups = Array.from(buckets.entries())
    .map(([group, vals]) => {
      const sorted = [...vals].sort((a, b) => a - b);
      return {
        group,
        count: vals.length,
        mean: mean(vals),
        median: quantileSorted(sorted, 0.5),
        sum: vals.reduce((s, v) => s + v, 0),
        min: sorted[0],
        max: sorted[sorted.length - 1],
        stdDev: sampleStdDev(vals),
      };
    })
    .sort((a, b) => b.mean - a.mean);

  return { groupColumn, metricColumn, groups };
}

export function computeCorrelationMatrix(dataset: ParsedDataset): CorrelationMatrixResult | null {
  const numericCols = dataset.columns
    .filter((c) => c.kind === 'numeric' && !/^(id|.*_id|row_id|index|patient_id|order_id)$/i.test(c.name))
    .map((c) => c.name);

  if (numericCols.length < 2) return null;
  const cols = numericCols.slice(0, 10);
  const k = cols.length;

  const pearson: number[][] = Array.from({ length: k }, () => new Array(k).fill(1));
  const spearman: number[][] = Array.from({ length: k }, () => new Array(k).fill(1));
  const pValues: number[][] = Array.from({ length: k }, () => new Array(k).fill(0));
  const strongestPairs: CorrelationMatrixResult['strongestPairs'] = [];

  for (let i = 0; i < k; i++) {
    for (let j = i + 1; j < k; j++) {
      const xs: number[] = [];
      const ys: number[] = [];
      for (const row of dataset.rows) {
        const vx = parseNumericValue(row[cols[i]]);
        const vy = parseNumericValue(row[cols[j]]);
        if (vx !== null && vy !== null) {
          xs.push(vx);
          ys.push(vy);
        }
      }
      const pRes = pearsonCorrelation(xs, ys);
      const sVal = spearmanCorrelation(xs, ys);
      pearson[i][j] = pearson[j][i] = pRes.r;
      spearman[i][j] = spearman[j][i] = sVal;
      pValues[i][j] = pValues[j][i] = pRes.pValue;

      strongestPairs.push({
        colA: cols[i],
        colB: cols[j],
        pearson: pRes.r,
        spearman: sVal,
        pValue: pRes.pValue,
        n: pRes.n,
        significant: pRes.pValue < 0.05 && pRes.n >= 3,
      });
    }
  }

  strongestPairs.sort((a, b) => Math.abs(b.pearson) - Math.abs(a.pearson));

  return {
    columns: cols,
    pearson,
    spearman,
    pValues,
    strongestPairs,
  };
}

export function runWelchTTest(
  dataset: ParsedDataset,
  groupColumn: string,
  metricColumn: string
): HypothesisTestResult | null {
  const buckets = new Map<string, number[]>();
  for (const row of dataset.rows) {
    const g = (row[groupColumn] ?? '').trim();
    const v = parseNumericValue(row[metricColumn]);
    if (isMissingValue(g) || v === null) continue;
    if (!buckets.has(g)) buckets.set(g, []);
    buckets.get(g)!.push(v);
  }
  const entries = Array.from(buckets.entries())
    .filter(([, vals]) => vals.length >= 2)
    .sort((a, b) => b[1].length - a[1].length);

  if (entries.length !== 2) return null;

  const [labelA, a] = entries[0];
  const [labelB, b] = entries[1];
  const mA = mean(a);
  const mB = mean(b);
  const vA = sampleVariance(a);
  const vB = sampleVariance(b);
  const se2 = vA / a.length + vB / b.length;
  if (se2 <= 0) return null;

  const tStat = (mA - mB) / Math.sqrt(se2);
  const dfNum = se2 * se2;
  const dfDen =
    (vA / a.length) ** 2 / (a.length - 1) + (vB / b.length) ** 2 / (b.length - 1);
  const df = dfDen > 0 ? dfNum / dfDen : a.length + b.length - 2;
  const pValue = tDistributionTwoTailedP(Math.abs(tStat), df);
  const significant = pValue < 0.05;

  return {
    id: `ttest-${groupColumn}-${metricColumn}`,
    testType: 'welch_t_test',
    title: `Welch's Two-Sample T-Test: ${metricColumn} by ${groupColumn}`,
    variables: [groupColumn, metricColumn],
    statisticName: 't',
    statisticValue: tStat,
    degreesOfFreedom: df.toFixed(1),
    pValue,
    alpha: 0.05,
    significant,
    sampleSize: a.length + b.length,
    groupSummary: [
      { label: labelA, n: a.length, value: `Mean ${mA.toFixed(2)} (SD ${Math.sqrt(vA).toFixed(2)})` },
      { label: labelB, n: b.length, value: `Mean ${mB.toFixed(2)} (SD ${Math.sqrt(vB).toFixed(2)})` },
    ],
    conclusion: significant
      ? `Statistically significant difference detected in "${metricColumn}" between ${labelA} (M = ${mA.toFixed(2)}) and ${labelB} (M = ${mB.toFixed(2)}), t(${df.toFixed(1)}) = ${tStat.toFixed(3)}, ${formatPExpression(pValue)}.`
      : `No statistically significant difference in "${metricColumn}" between ${labelA} (M = ${mA.toFixed(2)}) and ${labelB} (M = ${mB.toFixed(2)}) at α = 0.05 (t(${df.toFixed(1)}) = ${tStat.toFixed(3)}, ${formatPExpression(pValue)}).`,
  };
}

export function runOneWayAnova(
  dataset: ParsedDataset,
  groupColumn: string,
  metricColumn: string
): HypothesisTestResult | null {
  const buckets = new Map<string, number[]>();
  for (const row of dataset.rows) {
    const g = (row[groupColumn] ?? '').trim();
    const v = parseNumericValue(row[metricColumn]);
    if (isMissingValue(g) || v === null) continue;
    if (!buckets.has(g)) buckets.set(g, []);
    buckets.get(g)!.push(v);
  }
  const groups = Array.from(buckets.entries()).filter(([, vals]) => vals.length >= 2);
  if (groups.length < 3 || groups.length > 12) return null;

  const allValues = groups.flatMap(([, vals]) => vals);
  const grandMean = mean(allValues);
  const k = groups.length;
  const N = allValues.length;
  if (N <= k) return null;

  let ssBetween = 0;
  let ssWithin = 0;
  for (const [, vals] of groups) {
    const gm = mean(vals);
    ssBetween += vals.length * (gm - grandMean) ** 2;
    for (const v of vals) {
      ssWithin += (v - gm) ** 2;
    }
  }
  const df1 = k - 1;
  const df2 = N - k;
  const msBetween = ssBetween / df1;
  const msWithin = ssWithin / df2;
  if (msWithin <= 0) return null;

  const fStat = msBetween / msWithin;
  const pValue = fDistributionUpperP(fStat, df1, df2);
  const significant = pValue < 0.05;

  return {
    id: `anova-${groupColumn}-${metricColumn}`,
    testType: 'one_way_anova',
    title: `One-Way ANOVA: ${metricColumn} across ${groupColumn}`,
    variables: [groupColumn, metricColumn],
    statisticName: 'F',
    statisticValue: fStat,
    degreesOfFreedom: `${df1}, ${df2}`,
    pValue,
    alpha: 0.05,
    significant,
    sampleSize: N,
    groupSummary: groups
      .map(([label, vals]) => ({
        label,
        n: vals.length,
        value: `Mean ${mean(vals).toFixed(2)} (SD ${sampleStdDev(vals).toFixed(2)})`,
      }))
      .sort((a, b) => b.n - a.n),
    conclusion: significant
      ? `Significant variation in "${metricColumn}" exists across "${groupColumn}" groups, F(${df1}, ${df2}) = ${fStat.toFixed(3)}, ${formatPExpression(pValue)}.`
      : `No statistically significant variation in "${metricColumn}" across "${groupColumn}" groups at α = 0.05, F(${df1}, ${df2}) = ${fStat.toFixed(3)}, ${formatPExpression(pValue)}.`,
  };
}

export function runChiSquareTest(
  dataset: ParsedDataset,
  colA: string,
  colB: string
): HypothesisTestResult | null {
  const rowKeys = new Set<string>();
  const colKeys = new Set<string>();
  const counts = new Map<string, number>();
  let total = 0;

  for (const row of dataset.rows) {
    const a = (row[colA] ?? '').trim();
    const b = (row[colB] ?? '').trim();
    if (isMissingValue(a) || isMissingValue(b)) continue;
    rowKeys.add(a);
    colKeys.add(b);
    const key = `${a}\u001F${b}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
    total++;
  }

  const rList = Array.from(rowKeys);
  const cList = Array.from(colKeys);
  if (rList.length < 2 || cList.length < 2 || rList.length > 10 || cList.length > 10 || total < 10) {
    return null;
  }

  const rowTotals = rList.map((r) =>
    cList.reduce((sum, c) => sum + (counts.get(`${r}\u001F${c}`) ?? 0), 0)
  );
  const colTotals = cList.map((c) =>
    rList.reduce((sum, r) => sum + (counts.get(`${r}\u001F${c}`) ?? 0), 0)
  );

  let chi2 = 0;
  for (let i = 0; i < rList.length; i++) {
    for (let j = 0; j < cList.length; j++) {
      const obs = counts.get(`${rList[i]}\u001F${cList[j]}`) ?? 0;
      const exp = (rowTotals[i] * colTotals[j]) / total;
      if (exp > 0) {
        chi2 += ((obs - exp) ** 2) / exp;
      }
    }
  }

  const df = (rList.length - 1) * (cList.length - 1);
  const pValue = chiSquareUpperP(chi2, df);
  const significant = pValue < 0.05;

  return {
    id: `chisq-${colA}-${colB}`,
    testType: 'chi_square',
    title: `Chi-Square Test of Independence: ${colA} vs ${colB}`,
    variables: [colA, colB],
    statisticName: 'χ²',
    statisticValue: chi2,
    degreesOfFreedom: String(df),
    pValue,
    alpha: 0.05,
    significant,
    sampleSize: total,
    groupSummary: rList.map((r, idx) => ({
      label: r,
      n: rowTotals[idx],
      value: `${((rowTotals[idx] / total) * 100).toFixed(1)}% of total`,
    })),
    conclusion: significant
      ? `A statistically significant association exists between "${colA}" and "${colB}", χ²(${df}) = ${chi2.toFixed(3)}, ${formatPExpression(pValue)}.`
      : `No statistically significant association found between "${colA}" and "${colB}" at α = 0.05, χ²(${df}) = ${chi2.toFixed(3)}, ${formatPExpression(pValue)}.`,
  };
}

export function computeLinearRegression(
  dataset: ParsedDataset,
  xColumn: string,
  yColumn: string
): RegressionResult | null {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const row of dataset.rows) {
    const x = parseNumericValue(row[xColumn]);
    const y = parseNumericValue(row[yColumn]);
    if (x !== null && y !== null) {
      xs.push(x);
      ys.push(y);
    }
  }
  const n = xs.length;
  if (n < 3) return null;

  const mx = mean(xs);
  const my = mean(ys);
  let sxy = 0;
  let sxx = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx;
    sxy += dx * (ys[i] - my);
    sxx += dx * dx;
  }
  if (sxx === 0) return null;

  const slope = sxy / sxx;
  const intercept = my - slope * mx;
  const corr = pearsonCorrelation(xs, ys);
  const rSquared = corr.r * corr.r;

  let sse = 0;
  const points = xs.map((x, i) => {
    const predicted = slope * x + intercept;
    sse += (ys[i] - predicted) ** 2;
    return { x, y: ys[i], predicted };
  });

  const rmse = Math.sqrt(sse / n);

  return {
    xColumn,
    yColumn,
    n,
    slope,
    intercept,
    rSquared,
    pearsonR: corr.r,
    pValue: corr.pValue,
    rmse,
    significant: corr.pValue < 0.05,
    points: points.slice(0, 250),
  };
}

export function computeTimeTrend(
  dataset: ParsedDataset,
  dateColumn: string,
  metricColumn: string
): TimeTrendResult | null {
  const parsedPairs: Array<{ ts: number; key: string; val: number }> = [];
  for (const row of dataset.rows) {
    const rawDate = (row[dateColumn] ?? '').trim();
    const val = parseNumericValue(row[metricColumn]);
    if (!rawDate || val === null) continue;
    const dt = Date.parse(rawDate);
    if (Number.isNaN(dt)) continue;
    const d = new Date(dt);
    // Group by YYYY-MM for cleaner trend series if span > 45 days, else YYYY-MM-DD
    parsedPairs.push({ ts: dt, key: d.toISOString().slice(0, 10), val });
  }
  if (parsedPairs.length < 3) return null;
  parsedPairs.sort((a, b) => a.ts - b.ts);

  const spanDays = (parsedPairs[parsedPairs.length - 1].ts - parsedPairs[0].ts) / (1000 * 86400);
  const useMonthly = spanDays > 45;

  const buckets = new Map<string, number[]>();
  for (const item of parsedPairs) {
    const period = useMonthly ? item.key.slice(0, 7) : item.key;
    if (!buckets.has(period)) buckets.set(period, []);
    buckets.get(period)!.push(item.val);
  }

  const points = Array.from(buckets.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([period, vals]) => ({
      period,
      mean: mean(vals),
      sum: vals.reduce((s, v) => s + v, 0),
      count: vals.length,
    }));

  if (points.length < 2) return null;
  const first = points[0].mean;
  const last = points[points.length - 1].mean;
  const pctChange = first !== 0 ? ((last - first) / Math.abs(first)) * 100 : 0;
  const direction = pctChange > 2 ? 'upward' : pctChange < -2 ? 'downward' : 'flat';

  return {
    dateColumn,
    metricColumn,
    points,
    direction,
    pctChange,
  };
}

export function computeHistogram(dataset: ParsedDataset, column: string, maxBins = 10): HistogramData | null {
  const vals = extractNumericArray(dataset, column);
  if (vals.length < 3) return null;
  const minVal = Math.min(...vals);
  const maxVal = Math.max(...vals);
  if (minVal === maxVal) {
    return {
      column,
      bins: [{ range: `${minVal.toFixed(1)}`, start: minVal, end: maxVal, count: vals.length }],
    };
  }
  const binCount = Math.max(4, Math.min(maxBins, Math.ceil(Math.log2(vals.length) + 1)));
  const width = (maxVal - minVal) / binCount;
  const bins = Array.from({ length: binCount }, (_, idx) => {
    const start = minVal + idx * width;
    const end = idx === binCount - 1 ? maxVal : start + width;
    return {
      range: `${formatCompact(start)}–${formatCompact(end)}`,
      start,
      end,
      count: 0,
    };
  });

  for (const v of vals) {
    let idx = Math.floor((v - minVal) / width);
    if (idx >= binCount) idx = binCount - 1;
    if (idx < 0) idx = 0;
    bins[idx].count++;
  }

  return { column, bins };
}

export function formatPValue(p: number): string {
  if (p < 0.0001) return '< 0.0001';
  return p.toFixed(4);
}

export function formatPExpression(p: number): string {
  if (p < 0.0001) return 'p < 0.0001';
  return `p = ${p.toFixed(4)}`;
}

function formatCompact(n: number): string {
  if (Math.abs(n) >= 1000) return `${(n / 1000).toFixed(1)}k`;
  if (Number.isInteger(n)) return String(n);
  return n.toFixed(1);
}
