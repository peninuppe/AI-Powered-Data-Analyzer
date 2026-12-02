import { useMemo, useState } from 'react';
import { computeGroupByAnalysis, formatPValue } from '../engine/statsEngine';
import type { FullAnalysisReport } from '../engine/types';

interface DataAnalysisViewProps {
  report: FullAnalysisReport;
}

type AnalysisTab = 'descriptive' | 'groupby' | 'correlation' | 'hypothesis' | 'regression' | 'frequency';

export function DataAnalysisView({ report }: DataAnalysisViewProps) {
  const allTabs: Array<{ id: AnalysisTab; label: string; count: number }> = [
    { id: 'descriptive', label: 'Descriptive Stats', count: report.descriptiveStats.length },
    { id: 'groupby', label: 'Group-Wise Analysis', count: report.groupByAnalyses.length },
    {
      id: 'correlation',
      label: 'Correlations',
      count: report.correlationMatrix ? report.correlationMatrix.strongestPairs.length : 0,
    },
    { id: 'hypothesis', label: 'Hypothesis Tests', count: report.hypothesisTests.length },
    {
      id: 'regression',
      label: 'Regression & Trend',
      count: report.regressions.length + report.timeTrends.length,
    },
    { id: 'frequency', label: 'Frequencies', count: report.frequencyDistributions.length },
  ];
  const availableTabs = allTabs.filter((t) => t.count > 0 || t.id === 'descriptive');

  const [activeTab, setActiveTab] = useState<AnalysisTab>(availableTabs[0]?.id ?? 'descriptive');
  const [searchQuery, setSearchQuery] = useState('');

  // Dynamic Group-By interactive selector
  const categoricalCols = useMemo(
    () =>
      report.cleanedDataset.columns
        .filter((c) => (c.kind === 'categorical' || c.kind === 'boolean') && c.uniqueCount >= 2 && c.uniqueCount <= 20)
        .map((c) => c.name),
    [report.cleanedDataset]
  );
  const numericCols = useMemo(
    () =>
      report.cleanedDataset.columns
        .filter((c) => c.kind === 'numeric')
        .map((c) => c.name),
    [report.cleanedDataset]
  );

  const [selectedGroupCol, setSelectedGroupCol] = useState<string>(
    report.groupByAnalyses[0]?.groupColumn ?? categoricalCols[0] ?? ''
  );
  const [selectedMetricCol, setSelectedMetricCol] = useState<string>(
    report.groupByAnalyses[0]?.metricColumn ?? numericCols[0] ?? ''
  );

  const dynamicGroupResult = useMemo(() => {
    if (!selectedGroupCol || !selectedMetricCol) return null;
    return computeGroupByAnalysis(report.cleanedDataset, selectedGroupCol, selectedMetricCol);
  }, [report.cleanedDataset, selectedGroupCol, selectedMetricCol]);

  const filteredDescriptive = report.descriptiveStats.filter((r) =>
    r.column.toLowerCase().includes(searchQuery.trim().toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-sky-200/90 bg-gradient-to-r from-[#EAF3FF] via-[#F2F9FF] to-white p-6 shadow-xs">
        <div className="flex flex-wrap items-center gap-2 text-xs text-sky-800/80">
          <span className="font-semibold text-blue-700">Dynamic Engine</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono">{report.files.cleanedFileName}</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">n = {report.cleanedDataset.rowCount.toLocaleString()}</span>
        </div>
        <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-[#0C244A]">Data Analysis Engine</h1>
        <p className="mt-1 text-sm text-slate-600 max-w-3xl">
          Dynamically executed statistical calculations matching procedures identified in{' '}
          <span className="font-mono text-blue-900">{report.files.sourceFileName}</span>. Active modules:{' '}
          {report.analysesExecuted.join(', ')}.
        </p>
      </div>

      {/* Segmented Navigation Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Statistical analysis modules"
          className="flex flex-wrap items-center gap-1 p-1 bg-sky-100/80 border border-sky-200/70 rounded-lg"
        >
          {availableTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                activeTab === tab.id
                  ? 'bg-white text-blue-800 font-semibold shadow-xs'
                  : 'text-blue-900/70 hover:text-blue-950'
              }`}
            >
              {tab.label} ({tab.count})
            </button>
          ))}
        </div>

        {activeTab === 'descriptive' && (
          <div className="flex items-center gap-2">
            <label htmlFor="stats-search" className="sr-only">
              Filter variables
            </label>
            <input
              id="stats-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter variable name..."
              className="px-3 py-1.5 text-xs rounded-lg border border-sky-200 bg-white text-[#0C244A] placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
            />
          </div>
        )}
      </div>

      {/* Descriptive Statistics */}
      {activeTab === 'descriptive' && (
        <div className="rounded-xl border border-sky-200/80 bg-white overflow-x-auto shadow-[0_1px_2px_rgba(14,116,204,0.05)]">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="border-b border-sky-200/80 bg-sky-50/80">
                <th className="px-4 py-2.5 font-semibold text-[#0F2A56]">Variable</th>
                <th className="px-3 py-2.5 font-semibold text-[#0F2A56] text-right">n</th>
                <th className="px-3 py-2.5 font-semibold text-[#0F2A56] text-right">Mean</th>
                <th className="px-3 py-2.5 font-semibold text-[#0F2A56] text-right">Median</th>
                <th className="px-3 py-2.5 font-semibold text-[#0F2A56] text-right">Mode</th>
                <th className="px-3 py-2.5 font-semibold text-[#0F2A56] text-right">Std Dev</th>
                <th className="px-3 py-2.5 font-semibold text-[#0F2A56] text-right">Variance</th>
                <th className="px-3 py-2.5 font-semibold text-[#0F2A56] text-right">Min</th>
                <th className="px-3 py-2.5 font-semibold text-[#0F2A56] text-right">Q1 / Q3</th>
                <th className="px-3 py-2.5 font-semibold text-[#0F2A56] text-right">Max</th>
                <th className="px-3 py-2.5 font-semibold text-[#0F2A56] text-right">Skew</th>
                <th className="px-3 py-2.5 font-semibold text-[#0F2A56] text-right">Outliers</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sky-100">
              {filteredDescriptive.map((row) => (
                <tr key={row.column} className="hover:bg-sky-50/50">
                  <td className="px-4 py-2.5 font-mono font-medium text-[#0C244A] whitespace-nowrap">
                    {row.column}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-right text-slate-700 tabular-nums">{row.count}</td>
                  <td className="px-3 py-2.5 font-mono text-right text-blue-800 font-semibold tabular-nums">
                    {row.mean.toFixed(2)}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-right text-slate-700 tabular-nums">
                    {row.median.toFixed(2)}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-right text-slate-600 tabular-nums">
                    {row.mode !== null ? row.mode.toFixed(2) : '—'}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-right text-slate-700 tabular-nums">
                    {row.stdDev.toFixed(2)}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-right text-slate-600 tabular-nums">
                    {row.variance.toFixed(1)}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-right text-slate-700 tabular-nums">
                    {row.min.toFixed(2)}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-right text-slate-600 tabular-nums whitespace-nowrap">
                    {row.q1.toFixed(1)} / {row.q3.toFixed(1)}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-right text-slate-700 tabular-nums">
                    {row.max.toFixed(2)}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-right text-slate-700 tabular-nums">
                    {row.skewness.toFixed(2)}
                  </td>
                  <td
                    className={`px-3 py-2.5 font-mono text-right tabular-nums ${
                      row.outlierCount > 0 ? 'text-amber-700 font-semibold' : 'text-slate-600'
                    }`}
                  >
                    {row.outlierCount}
                  </td>
                </tr>
              ))}
              {filteredDescriptive.length === 0 && (
                <tr>
                  <td colSpan={12} className="px-4 py-6 text-center text-slate-500">
                    No numerical variables match "{searchQuery}".
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Group-Wise Aggregations */}
      {activeTab === 'groupby' && (
        <div className="space-y-4">
          <div className="p-4 rounded-xl border border-sky-200/80 bg-sky-50/70 flex flex-wrap items-end gap-4">
            <div>
              <label htmlFor="groupby-cat-select" className="block text-xs font-semibold text-[#0F2A56] mb-1">
                Group By Category
              </label>
              <select
                id="groupby-cat-select"
                value={selectedGroupCol}
                onChange={(e) => setSelectedGroupCol(e.target.value)}
                className="px-3 py-1.5 text-xs rounded-lg border border-sky-200 bg-white text-[#0C244A] font-mono focus:outline-none focus:border-blue-600"
              >
                {categoricalCols.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="groupby-metric-select" className="block text-xs font-semibold text-[#0F2A56] mb-1">
                Target Numeric Variable
              </label>
              <select
                id="groupby-metric-select"
                value={selectedMetricCol}
                onChange={(e) => setSelectedMetricCol(e.target.value)}
                className="px-3 py-1.5 text-xs rounded-lg border border-sky-200 bg-white text-[#0C244A] font-mono focus:outline-none focus:border-blue-600"
              >
                {numericCols.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {dynamicGroupResult ? (
            <div className="rounded-xl border border-sky-200/80 bg-white overflow-x-auto shadow-[0_1px_2px_rgba(14,116,204,0.05)]">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-sky-200/80 bg-sky-50/80">
                    <th className="px-4 py-2.5 font-semibold text-[#0F2A56]">{dynamicGroupResult.groupColumn}</th>
                    <th className="px-4 py-2.5 font-semibold text-[#0F2A56] text-right">Count</th>
                    <th className="px-4 py-2.5 font-semibold text-[#0F2A56] text-right">Mean</th>
                    <th className="px-4 py-2.5 font-semibold text-[#0F2A56] text-right">Median</th>
                    <th className="px-4 py-2.5 font-semibold text-[#0F2A56] text-right">Sum</th>
                    <th className="px-4 py-2.5 font-semibold text-[#0F2A56] text-right">Std Dev</th>
                    <th className="px-4 py-2.5 font-semibold text-[#0F2A56] text-right">Min</th>
                    <th className="px-4 py-2.5 font-semibold text-[#0F2A56] text-right">Max</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-sky-100">
                  {dynamicGroupResult.groups.map((g) => (
                    <tr key={g.group} className="hover:bg-sky-50/50">
                      <td className="px-4 py-2.5 font-medium text-[#0C244A]">{g.group}</td>
                      <td className="px-4 py-2.5 font-mono text-right text-slate-700 tabular-nums">{g.count}</td>
                      <td className="px-4 py-2.5 font-mono text-right font-semibold text-blue-800 tabular-nums">
                        {g.mean.toFixed(2)}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-right text-slate-700 tabular-nums">
                        {g.median.toFixed(2)}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-right text-slate-700 tabular-nums">
                        {g.sum.toFixed(2)}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-right text-slate-700 tabular-nums">
                        {g.stdDev.toFixed(2)}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-right text-slate-700 tabular-nums">
                        {g.min.toFixed(2)}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-right text-slate-700 tabular-nums">
                        {g.max.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-xs text-slate-500">Select a valid categorical column and numeric metric.</p>
          )}
        </div>
      )}

      {/* Correlations */}
      {activeTab === 'correlation' && report.correlationMatrix && (
        <div className="space-y-4">
          <div className="rounded-xl border border-sky-200/80 bg-white overflow-x-auto shadow-[0_1px_2px_rgba(14,116,204,0.05)]">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b border-sky-200/80 bg-sky-50/80">
                  <th className="px-4 py-2.5 font-semibold text-[#0F2A56]">Variable Pair</th>
                  <th className="px-4 py-2.5 font-semibold text-[#0F2A56] text-right">n</th>
                  <th className="px-4 py-2.5 font-semibold text-[#0F2A56] text-right">Pearson r</th>
                  <th className="px-4 py-2.5 font-semibold text-[#0F2A56] text-right">Spearman ρ</th>
                  <th className="px-4 py-2.5 font-semibold text-[#0F2A56] text-right">p-value (two-tailed)</th>
                  <th className="px-4 py-2.5 font-semibold text-[#0F2A56]">Significance (α = 0.05)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sky-100">
                {report.correlationMatrix.strongestPairs.map((pair) => (
                  <tr key={`${pair.colA}-${pair.colB}`} className="hover:bg-sky-50/50">
                    <td className="px-4 py-2.5 font-mono font-medium text-[#0C244A]">
                      {pair.colA} ↔ {pair.colB}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-right text-slate-700 tabular-nums">{pair.n}</td>
                    <td
                      className={`px-4 py-2.5 font-mono text-right font-semibold tabular-nums ${
                        Math.abs(pair.pearson) >= 0.7 ? 'text-blue-700' : 'text-slate-900'
                      }`}
                    >
                      {pair.pearson.toFixed(3)}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-right text-slate-700 tabular-nums">
                      {pair.spearman.toFixed(3)}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-right text-slate-700 tabular-nums">
                      {formatPValue(pair.pValue)}
                    </td>
                    <td className="px-4 py-2.5">
                      <span className={pair.significant ? 'text-teal-700 font-semibold' : 'text-slate-500'}>
                        {pair.significant ? 'Statistically Significant' : 'Not Significant'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Hypothesis Tests */}
      {activeTab === 'hypothesis' && (
        <div className="space-y-4">
          {report.hypothesisTests.map((t) => (
            <div
              key={t.id}
              className="p-5 rounded-xl border border-sky-200/80 border-t-2 border-t-blue-600 bg-white space-y-4 shadow-[0_1px_2px_rgba(14,116,204,0.05)]"
            >
              <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 pb-3 border-b border-sky-100">
                <div>
                  <h2 className="text-base font-semibold text-[#0C244A]">{t.title}</h2>
                  <p className="text-xs text-slate-500 mt-0.5 font-mono">
                    Variables: {t.variables.join(', ')} · n = {t.sampleSize} · α = {t.alpha}
                  </p>
                </div>
                <span
                  className={`text-xs font-semibold whitespace-nowrap ${
                    t.significant ? 'text-teal-700' : 'text-slate-600'
                  }`}
                >
                  {t.significant ? 'Significant (Reject H₀)' : 'Not Significant (Fail to Reject H₀)'}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-4 text-xs">
                <div>
                  <p className="text-slate-500">Test Statistic</p>
                  <p className="mt-1 text-lg font-bold font-mono tabular-nums text-blue-800">
                    {t.statisticName} = {t.statisticValue.toFixed(3)}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Degrees of Freedom</p>
                  <p className="mt-1 text-lg font-bold font-mono tabular-nums text-[#0C244A]">
                    {t.degreesOfFreedom}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Exact / Regularized p-value</p>
                  <p
                    className={`mt-1 text-lg font-bold font-mono tabular-nums ${
                      t.significant ? 'text-teal-700' : 'text-[#0C244A]'
                    }`}
                  >
                    {formatPValue(t.pValue)}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-sky-100 text-xs">
                {t.groupSummary.map((gs) => (
                  <div key={gs.label} className="p-3 rounded-lg bg-sky-50/70 border border-sky-100">
                    <p className="font-semibold text-[#0C244A]">
                      {gs.label} <span className="font-mono font-normal text-sky-700">(n = {gs.n})</span>
                    </p>
                    <p className="mt-0.5 font-mono text-slate-700">{gs.value}</p>
                  </div>
                ))}
              </div>

              <p className="text-xs text-slate-700 leading-relaxed">{t.conclusion}</p>
            </div>
          ))}
        </div>
      )}

      {/* Regression & Trend */}
      {activeTab === 'regression' && (
        <div className="space-y-5">
          {report.regressions.map((reg) => (
            <div
              key={`${reg.xColumn}-${reg.yColumn}`}
              className="p-5 rounded-xl border border-sky-200/80 border-t-2 border-t-indigo-500 bg-white space-y-4 shadow-[0_1px_2px_rgba(14,116,204,0.05)]"
            >
              <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 pb-3 border-b border-sky-100">
                <h2 className="text-base font-semibold text-[#0C244A]">
                  OLS Simple Linear Regression: {reg.yColumn} ~ {reg.xColumn}
                </h2>
                <span className="font-mono text-xs text-blue-700 font-semibold">
                  y = {reg.slope.toFixed(3)}x {reg.intercept >= 0 ? '+' : '-'} {Math.abs(reg.intercept).toFixed(3)}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 text-xs">
                <div>
                  <p className="text-slate-500">Slope (β₁)</p>
                  <p className="mt-1 text-base font-bold font-mono tabular-nums text-[#0C244A]">
                    {reg.slope.toFixed(4)}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Intercept (β₀)</p>
                  <p className="mt-1 text-base font-bold font-mono tabular-nums text-[#0C244A]">
                    {reg.intercept.toFixed(4)}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">R² (Explained Var.)</p>
                  <p className="mt-1 text-base font-bold font-mono tabular-nums text-blue-700">
                    {(reg.rSquared * 100).toFixed(1)}%
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">RMSE</p>
                  <p className="mt-1 text-base font-bold font-mono tabular-nums text-[#0C244A]">
                    {reg.rmse.toFixed(3)}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Slope p-value</p>
                  <p className="mt-1 text-base font-bold font-mono tabular-nums text-teal-700">
                    {formatPValue(reg.pValue)}
                  </p>
                </div>
              </div>
            </div>
          ))}

          {report.timeTrends.map((tr) => (
            <div
              key={`${tr.dateColumn}-${tr.metricColumn}`}
              className="p-5 rounded-xl border border-sky-200/80 border-t-2 border-t-sky-500 bg-white space-y-3 shadow-[0_1px_2px_rgba(14,116,204,0.05)]"
            >
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-base font-semibold text-[#0C244A]">
                  Temporal Trend: {tr.metricColumn} over {tr.dateColumn}
                </h2>
                <span className="font-mono text-xs font-semibold text-blue-800">
                  {tr.direction.toUpperCase()} ({tr.pctChange >= 0 ? '+' : ''}
                  {tr.pctChange.toFixed(1)}%)
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="border-b border-sky-200/80 bg-sky-50/80">
                      <th className="px-3 py-2 font-semibold text-[#0F2A56]">Period</th>
                      <th className="px-3 py-2 font-semibold text-[#0F2A56] text-right">Records</th>
                      <th className="px-3 py-2 font-semibold text-[#0F2A56] text-right">Mean {tr.metricColumn}</th>
                      <th className="px-3 py-2 font-semibold text-[#0F2A56] text-right">Total Sum</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sky-100">
                    {tr.points.map((pt) => (
                      <tr key={pt.period} className="hover:bg-sky-50/50">
                        <td className="px-3 py-2 font-mono text-[#0C244A]">{pt.period}</td>
                        <td className="px-3 py-2 font-mono text-right text-slate-700 tabular-nums">{pt.count}</td>
                        <td className="px-3 py-2 font-mono text-right font-semibold text-blue-800 tabular-nums">
                          {pt.mean.toFixed(2)}
                        </td>
                        <td className="px-3 py-2 font-mono text-right text-slate-700 tabular-nums">
                          {pt.sum.toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Frequency Distributions */}
      {activeTab === 'frequency' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {report.frequencyDistributions.map((freq, fIdx) => {
            const barColors = [
              'bg-gradient-to-r from-blue-600 to-sky-500',
              'bg-gradient-to-r from-teal-600 to-cyan-500',
              'bg-gradient-to-r from-indigo-600 to-blue-500',
              'bg-gradient-to-r from-sky-600 to-teal-500',
            ];
            const barColor = barColors[fIdx % barColors.length];
            return (
              <div
                key={freq.column}
                className="p-5 rounded-xl border border-sky-200/80 bg-white space-y-3 shadow-[0_1px_2px_rgba(14,116,204,0.05)]"
              >
                <div className="flex items-baseline justify-between gap-2 pb-2 border-b border-sky-100">
                  <h2 className="text-sm font-semibold font-mono text-[#0C244A]">{freq.column}</h2>
                  <span className="text-xs text-sky-700 tabular-nums">
                    {freq.uniqueCount} categories · n = {freq.totalNonNull}
                  </span>
                </div>
                <div className="space-y-2.5">
                  {freq.items.map((item) => (
                    <div key={item.value} className="space-y-1 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-[#0C244A]">{item.value}</span>
                        <span className="font-mono text-slate-600 tabular-nums">
                          {item.count} ({item.percentage.toFixed(1)}%)
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-sky-100 overflow-hidden">
                        <div
                          className={`h-full ${barColor} rounded-full`}
                          style={{ width: `${Math.max(2, item.percentage)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
