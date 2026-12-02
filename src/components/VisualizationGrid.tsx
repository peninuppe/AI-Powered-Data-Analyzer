import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Scatter,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { computeHistogram, formatPExpression } from '../engine/statsEngine';
import type { CorrelationMatrixResult, FullAnalysisReport } from '../engine/types';

export type ChartCategoryFilter = 'all' | 'comparisons' | 'distributions' | 'relationships';

interface VisualizationGridProps {
  report: FullAnalysisReport;
  filter?: ChartCategoryFilter;
}

const PALETTE = ['#2563EB', '#0EA5E9', '#0D9488', '#6366F1', '#F59E0B', '#E11D48', '#0284C7'];

const TOOLTIP_STYLE = {
  backgroundColor: '#ffffff',
  borderColor: '#bae6fd',
  borderRadius: '8px',
  fontSize: '12px',
  boxShadow: '0 4px 12px rgba(14, 116, 204, 0.08)',
};

function CorrelationHeatmapCard({
  corr,
  reason,
}: {
  corr: CorrelationMatrixResult;
  reason: string;
}) {
  const [hovered, setHovered] = useState<{ r: number; c: number } | null>(null);
  const cols = corr.columns.slice(0, 8);
  const activeCell = hovered
    ? {
        colA: cols[hovered.r],
        colB: cols[hovered.c],
        r: corr.pearson[hovered.r][hovered.c],
        rho: corr.spearman[hovered.r][hovered.c],
        p: corr.pValues[hovered.r][hovered.c],
      }
    : null;

  return (
    <div className="p-5 rounded-xl border border-sky-200/80 border-t-2 border-t-blue-600 bg-white space-y-4 lg:col-span-2 shadow-[0_1px_2px_rgba(14,116,204,0.05)]">
      <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 border-b border-sky-100 pb-3">
        <div>
          <h3 className="text-base font-semibold text-[#0C244A]">Pairwise Pearson Correlation Heatmap</h3>
          <p className="text-xs text-slate-500 mt-0.5">{reason}</p>
        </div>
        <div className="text-xs font-mono text-blue-800 min-h-[18px]">
          {activeCell ? (
            <span>
              {activeCell.colA} × {activeCell.colB}: r = {activeCell.r.toFixed(3)}, ρ = {activeCell.rho.toFixed(3)},{' '}
              {formatPExpression(activeCell.p)}
            </span>
          ) : (
            <span className="text-slate-500">Hover any cell to inspect exact r, ρ, and p-value</span>
          )}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr>
              <th className="p-2 text-left text-sky-800 font-semibold">Variable</th>
              {cols.map((c) => (
                <th key={c} className="p-2 text-center font-mono font-medium text-[#0F2A56] whitespace-nowrap">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {cols.map((rowCol, rIdx) => (
              <tr key={rowCol}>
                <td className="p-2 font-mono font-medium text-[#0F2A56] whitespace-nowrap">{rowCol}</td>
                {cols.map((colCol, cIdx) => {
                  const val = corr.pearson[rIdx][cIdx];
                  const intensity = Math.min(1, Math.abs(val));
                  const bg =
                    val >= 0
                      ? `rgba(37, 99, 235, ${(0.08 + intensity * 0.84).toFixed(2)})`
                      : `rgba(225, 29, 72, ${(0.08 + intensity * 0.82).toFixed(2)})`;
                  const textColor = intensity > 0.5 ? '#ffffff' : '#0c244a';
                  return (
                    <td
                      key={colCol}
                      onMouseEnter={() => setHovered({ r: rIdx, c: cIdx })}
                      onMouseLeave={() => setHovered(null)}
                      style={{ backgroundColor: bg, color: textColor }}
                      className="p-2.5 text-center font-mono tabular-nums border border-white rounded-xs cursor-default transition-opacity"
                    >
                      {val.toFixed(2)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function getAvailableChartCategories(report: FullAnalysisReport): ChartCategoryFilter[] {
  const specs = new Set(report.visualizations.map((v) => v.type));
  const categories: ChartCategoryFilter[] = ['all'];

  const hasComparisons =
    (specs.has('bar') && report.groupByAnalyses.length > 0) ||
    (specs.has('line') && report.timeTrends.length > 0) ||
    (specs.has('cleaning_comparison') &&
      report.cleaningComparison.columnDiffs.some((d) => d.rawMissing > 0 || d.cleanedMissing > 0));
  const hasDistributions =
    (specs.has('histogram') && report.histograms.length > 0) ||
    (specs.has('pie') && report.frequencyDistributions.length > 0);
  const hasRelationships =
    (specs.has('scatter') && report.regressions.length > 0) ||
    (specs.has('heatmap') && Boolean(report.correlationMatrix));

  if (hasComparisons) categories.push('comparisons');
  if (hasDistributions) categories.push('distributions');
  if (hasRelationships) categories.push('relationships');

  return categories;
}

export function VisualizationGrid({ report, filter = 'all' }: VisualizationGridProps) {
  const numericCols = useMemo(
    () => report.cleanedDataset.columns.filter((c) => c.kind === 'numeric').map((c) => c.name),
    [report.cleanedDataset]
  );

  const [selectedHistCol, setSelectedHistCol] = useState<string>(
    report.histograms[0]?.column ?? numericCols[0] ?? ''
  );
  const [selectedGroupIdx, setSelectedGroupIdx] = useState<number>(0);

  // Sync local selectors when a new report is loaded
  useEffect(() => {
    setSelectedHistCol(report.histograms[0]?.column ?? numericCols[0] ?? '');
    setSelectedGroupIdx(0);
  }, [report.generatedAt, report.histograms, numericCols]);

  const activeHistogram = useMemo(() => {
    if (!selectedHistCol) return report.histograms[0] ?? null;
    return computeHistogram(report.cleanedDataset, selectedHistCol) ?? report.histograms[0] ?? null;
  }, [report.cleanedDataset, report.histograms, selectedHistCol]);

  const activeGroup = report.groupByAnalyses[selectedGroupIdx] ?? report.groupByAnalyses[0] ?? null;

  const missingComparisonData = useMemo(
    () =>
      report.cleaningComparison.columnDiffs
        .filter((d) => d.rawMissing > 0 || d.cleanedMissing > 0)
        .map((d) => ({
          column: d.column,
          rawMissing: d.rawMissing,
          cleanedMissing: d.cleanedMissing,
        })),
    [report.cleaningComparison]
  );

  const primaryRegression = report.regressions[0] ?? null;
  const regressionChartData = useMemo(() => {
    if (!primaryRegression) return [];
    return [...primaryRegression.points]
      .sort((a, b) => a.x - b.x)
      .map((p) => ({
        x: Number(p.x.toFixed(3)),
        y: Number(p.y.toFixed(3)),
        predicted: Number(p.predicted.toFixed(3)),
      }));
  }, [primaryRegression]);

  const primaryTrend = report.timeTrends[0] ?? null;
  const primaryFreq = report.frequencyDistributions[0] ?? null;

  const findSpec = (type: string) => report.visualizations.find((v) => v.type === type);

  const showComparisons = filter === 'all' || filter === 'comparisons';
  const showDistributions = filter === 'all' || filter === 'distributions';
  const showRelationships = filter === 'all' || filter === 'relationships';

  if (report.visualizations.length === 0) {
    return (
      <div className="p-8 rounded-xl border border-sky-200/80 bg-white text-center">
        <p className="text-sm font-medium text-[#0C244A]">No charts generated for this dataset.</p>
        <p className="mt-1 text-xs text-slate-500">
          Ensure your uploaded dataset contains numeric or categorical columns matching your analysis script.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6" data-testid="visualization-grid">
      {/* 1. Group-Wise Bar Chart */}
      {showComparisons && activeGroup && findSpec('bar') && (
        <div className="p-5 rounded-xl border border-sky-200/80 border-t-2 border-t-blue-600 bg-white space-y-3 shadow-[0_1px_2px_rgba(14,116,204,0.05)]">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-base font-semibold text-[#0C244A] truncate">
                Mean {activeGroup.metricColumn} by {activeGroup.groupColumn}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 truncate">{findSpec('bar')?.sourceReason}</p>
            </div>
            {report.groupByAnalyses.length > 1 && (
              <select
                aria-label="Select group comparison"
                value={selectedGroupIdx}
                onChange={(e) => setSelectedGroupIdx(Number(e.target.value))}
                className="px-2.5 py-1 text-xs rounded-md border border-sky-200 bg-sky-50/60 text-blue-900 font-mono shrink-0"
              >
                {report.groupByAnalyses.map((g, idx) => (
                  <option key={`${g.groupColumn}-${g.metricColumn}`} value={idx}>
                    {g.metricColumn} / {g.groupColumn}
                  </option>
                ))}
              </select>
            )}
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={activeGroup.groups} margin={{ top: 12, right: 16, left: 4, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#dbeafe" />
                <XAxis dataKey="group" tick={{ fontSize: 11, fill: '#334155' }} />
                <YAxis tick={{ fontSize: 11, fill: '#334155' }} />
                <Tooltip
                  formatter={(val: unknown) => [Number(val).toFixed(2), `Mean ${activeGroup.metricColumn}`]}
                  contentStyle={TOOLTIP_STYLE}
                />
                <Bar
                  isAnimationActive={false}
                  dataKey="mean"
                  name={`Mean ${activeGroup.metricColumn}`}
                  radius={[4, 4, 0, 0]}
                >
                  {activeGroup.groups.map((entry, idx) => (
                    <Cell key={entry.group} fill={PALETTE[idx % PALETTE.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* 2. Time Series Line Chart */}
      {showComparisons && primaryTrend && findSpec('line') && (
        <div className="p-5 rounded-xl border border-sky-200/80 border-t-2 border-t-teal-500 bg-white space-y-3 shadow-[0_1px_2px_rgba(14,116,204,0.05)]">
          <div>
            <h3 className="text-base font-semibold text-[#0C244A]">
              {primaryTrend.metricColumn} Trend over {primaryTrend.dateColumn}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">{findSpec('line')?.subtitle}</p>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={primaryTrend.points} margin={{ top: 12, right: 16, left: 4, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#dbeafe" />
                <XAxis dataKey="period" tick={{ fontSize: 11, fill: '#334155' }} />
                <YAxis tick={{ fontSize: 11, fill: '#334155' }} />
                <Tooltip
                  formatter={(val: unknown) => [Number(val).toFixed(2), `Mean ${primaryTrend.metricColumn}`]}
                  contentStyle={TOOLTIP_STYLE}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Line
                  isAnimationActive={false}
                  type="monotone"
                  dataKey="mean"
                  name={`Mean ${primaryTrend.metricColumn}`}
                  stroke="#2563eb"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: '#0ea5e9', stroke: '#1d4ed8', strokeWidth: 1.5 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* 3. Distribution Histogram */}
      {showDistributions && activeHistogram && findSpec('histogram') && (
        <div className="p-5 rounded-xl border border-sky-200/80 border-t-2 border-t-sky-500 bg-white space-y-3 shadow-[0_1px_2px_rgba(14,116,204,0.05)]">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-base font-semibold text-[#0C244A] truncate">
                Distribution of {activeHistogram.column}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 truncate">{findSpec('histogram')?.sourceReason}</p>
            </div>
            <select
              aria-label="Select variable for histogram"
              value={selectedHistCol}
              onChange={(e) => setSelectedHistCol(e.target.value)}
              className="px-2.5 py-1 text-xs rounded-md border border-sky-200 bg-sky-50/60 text-blue-900 font-mono shrink-0"
            >
              {numericCols.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={activeHistogram.bins} margin={{ top: 12, right: 16, left: 0, bottom: 24 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#dbeafe" />
                <XAxis
                  dataKey="range"
                  tick={{ fontSize: 10, fill: '#334155' }}
                  angle={-18}
                  textAnchor="end"
                  height={46}
                />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#334155' }} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Bar isAnimationActive={false} dataKey="count" name="Record Count" fill="#0ea5e9" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* 4. Scatter + OLS Linear Fit */}
      {showRelationships && primaryRegression && findSpec('scatter') && (
        <div className="p-5 rounded-xl border border-sky-200/80 border-t-2 border-t-indigo-500 bg-white space-y-3 shadow-[0_1px_2px_rgba(14,116,204,0.05)]">
          <div>
            <h3 className="text-base font-semibold text-[#0C244A]">
              {primaryRegression.yColumn} vs. {primaryRegression.xColumn} (OLS Linear Fit)
            </h3>
            <p className="text-xs text-sky-800/80 mt-0.5 font-mono">
              R² = {primaryRegression.rSquared.toFixed(3)} · r = {primaryRegression.pearsonR.toFixed(3)} ·{' '}
              {formatPExpression(primaryRegression.pValue)}
            </p>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={regressionChartData} margin={{ top: 12, right: 16, left: 4, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#dbeafe" />
                <XAxis
                  dataKey="x"
                  type="number"
                  domain={['auto', 'auto']}
                  name={primaryRegression.xColumn}
                  tick={{ fontSize: 11, fill: '#334155' }}
                />
                <YAxis
                  type="number"
                  domain={['auto', 'auto']}
                  name={primaryRegression.yColumn}
                  tick={{ fontSize: 11, fill: '#334155' }}
                />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Scatter isAnimationActive={false} dataKey="y" name="Observed" fill="#2563eb" />
                <Line
                  isAnimationActive={false}
                  type="monotone"
                  dataKey="predicted"
                  name="OLS Trendline"
                  stroke="#e11d48"
                  strokeWidth={2.2}
                  dot={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* 5. Missing Values Before vs After Cleaning */}
      {showComparisons && missingComparisonData.length > 0 && findSpec('cleaning_comparison') && (
        <div className="p-5 rounded-xl border border-sky-200/80 border-t-2 border-t-amber-500 bg-white space-y-3 shadow-[0_1px_2px_rgba(14,116,204,0.05)]">
          <div>
            <h3 className="text-base font-semibold text-[#0C244A]">
              Missing Values: Raw vs. Cleaned Dataset
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {findSpec('cleaning_comparison')?.sourceReason}
            </p>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={missingComparisonData} margin={{ top: 12, right: 16, left: 0, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#dbeafe" />
                <XAxis dataKey="column" tick={{ fontSize: 11, fill: '#334155' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#334155' }} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar isAnimationActive={false} dataKey="rawMissing" name="Raw CSV Missing" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                <Bar isAnimationActive={false} dataKey="cleanedMissing" name="Cleaned CSV Missing" fill="#0d9488" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* 6. Composition Pie Chart */}
      {showDistributions && primaryFreq && findSpec('pie') && (
        <div className="p-5 rounded-xl border border-sky-200/80 border-t-2 border-t-cyan-500 bg-white space-y-3 shadow-[0_1px_2px_rgba(14,116,204,0.05)]">
          <div>
            <h3 className="text-base font-semibold text-[#0C244A]">Composition of {primaryFreq.column}</h3>
            <p className="text-xs text-slate-500 mt-0.5">{findSpec('pie')?.sourceReason}</p>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  isAnimationActive={false}
                  data={primaryFreq.items}
                  dataKey="count"
                  nameKey="value"
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={92}
                  paddingAngle={2}
                  label={({ name, percent }) => `${name} (${((percent ?? 0) * 100).toFixed(0)}%)`}
                >
                  {primaryFreq.items.map((item, idx) => (
                    <Cell key={item.value} fill={PALETTE[idx % PALETTE.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={TOOLTIP_STYLE} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* 7. Pairwise Correlation Heatmap */}
      {showRelationships && report.correlationMatrix && findSpec('heatmap') && (
        <CorrelationHeatmapCard
          corr={report.correlationMatrix}
          reason={findSpec('heatmap')?.sourceReason ?? 'Derived from correlation analysis'}
        />
      )}
    </div>
  );
}
