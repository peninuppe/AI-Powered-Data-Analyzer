import { useState } from 'react';
import { ArrowRight, CheckCircle2, FileDown, Upload } from 'lucide-react';
import { formatPExpression } from '../engine/statsEngine';
import { SAMPLE_BUNDLES, type SampleBundle } from '../engine/sampleBundles';
import type { FullAnalysisReport } from '../engine/types';
import type { NavSectionId } from './Sidebar';
import {
  getAvailableChartCategories,
  VisualizationGrid,
  type ChartCategoryFilter,
} from './VisualizationGrid';

interface DashboardViewProps {
  report: FullAnalysisReport | null;
  onNavigate: (section: NavSectionId) => void;
  onLoadSampleBundle: (bundle: SampleBundle) => void;
  onDownloadPdf: () => void;
  lastPdfExport: { fileName: string; pageCount: number } | null;
  isAnalyzing: boolean;
}

const CHART_FILTER_LABELS: Record<ChartCategoryFilter, string> = {
  all: 'All Charts',
  comparisons: 'Comparisons & Quality',
  distributions: 'Distributions',
  relationships: 'Correlations & Fit',
};

export function DashboardView({
  report,
  onNavigate,
  onLoadSampleBundle,
  onDownloadPdf,
  lastPdfExport,
  isAnalyzing,
}: DashboardViewProps) {
  const [chartFilter, setChartFilter] = useState<ChartCategoryFilter>('all');

  if (!report) {
    return (
      <div className="space-y-8">
        <div className="rounded-xl border border-sky-200/90 bg-gradient-to-br from-[#EAF3FF] via-[#F2F9FF] to-white p-6 sm:p-8 shadow-xs">
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-sky-700">
            <span>Reproducible Analytics</span>
            <span aria-hidden="true">·</span>
            <span>Code-to-Report Verification</span>
          </div>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-[#0C244A]">
            Customer Feedback Analyzer
          </h1>
          <p className="mt-2.5 text-sm text-slate-600 max-w-2xl leading-relaxed">
            Upload your source code script alongside your raw and cleaned CSV datasets. Customer Feedback Analyzer
            automatically inspects the code, verifies every cleaning transformation, executes only the relevant
            statistical procedures dynamically, renders interactive charts, and compiles a downloadable PDF report.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('upload')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-sky-600 hover:from-blue-700 hover:to-sky-700 shadow-sm transition-all whitespace-nowrap"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              Upload Source Code &amp; Datasets
            </button>
          </div>
        </div>

        <section>
          <h2 className="text-base font-semibold text-[#0C244A]">How the Workflow Reconstruction Operates</h2>
          <div className="mt-4 grid grid-cols-1 md:grid-cols-4 gap-4">
            {[
              {
                num: '01',
                title: 'Inspect Source Code',
                desc: 'Parses Python, Jupyter, R, JS/TS, or SQL files to identify libraries, cleaning operations, statistical tests, and charts.',
                numColor: 'text-blue-600',
                topRule: 'border-t-2 border-t-blue-500',
              },
              {
                num: '02',
                title: 'Compare Raw vs. Cleaned',
                desc: 'Reconciles row/column deltas, missing values resolved, duplicates dropped, type conversions, and derived features.',
                numColor: 'text-teal-600',
                topRule: 'border-t-2 border-t-teal-500',
              },
              {
                num: '03',
                title: 'Execute Dynamic Math',
                desc: 'Computes real descriptive stats, group aggregations, correlations, t-tests, ANOVA, Chi-Square, and OLS regressions.',
                numColor: 'text-indigo-600',
                topRule: 'border-t-2 border-t-indigo-500',
              },
              {
                num: '04',
                title: 'Export Analytical PDF',
                desc: 'Compiles all 12 report sections, structured tables, and high-DPI charts into a paginated PDF document.',
                numColor: 'text-amber-600',
                topRule: 'border-t-2 border-t-amber-500',
              },
            ].map((item) => (
              <div
                key={item.num}
                className={`p-5 rounded-xl border border-sky-200/80 ${item.topRule} bg-white shadow-[0_1px_2px_rgba(14,116,204,0.05)]`}
              >
                <p className={`font-mono text-xs font-bold ${item.numColor}`}>{item.num}</p>
                <h3 className="mt-2 text-sm font-semibold text-[#0C244A]">{item.title}</h3>
                <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="pt-2">
          <h2 className="text-base font-semibold text-[#0C244A]">Quick-Start with a Verified Sample Bundle</h2>
          <p className="mt-1 text-xs text-slate-600">
            Explore the full 8-module workflow immediately with real Python scripts and paired raw/cleaned CSVs.
          </p>
          <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
            {SAMPLE_BUNDLES.map((bundle, idx) => (
              <div
                key={bundle.id}
                className="flex flex-col justify-between p-5 rounded-xl border border-sky-200/80 bg-gradient-to-br from-white to-sky-50/60 shadow-[0_1px_2px_rgba(14,116,204,0.05)]"
              >
                <div>
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span className={`font-semibold ${idx === 0 ? 'text-blue-700' : 'text-teal-700'}`}>
                      {bundle.domain}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-slate-600">{bundle.sourceFileName}</span>
                  </div>
                  <h3 className="mt-1.5 text-base font-semibold text-[#0C244A]">{bundle.name}</h3>
                  <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">{bundle.description}</p>
                </div>
                <div className="mt-4 pt-3.5 border-t border-sky-100 flex items-center justify-between gap-3">
                  <span className="font-mono text-[11px] text-sky-800/75 truncate">
                    3 files ready
                  </span>
                  <button
                    type="button"
                    disabled={isAnalyzing}
                    onClick={() => onLoadSampleBundle(bundle)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0E3A8A] hover:bg-[#0B2E6E] text-xs font-semibold text-white transition-colors whitespace-nowrap shadow-xs"
                  >
                    {isAnalyzing ? 'Analyzing...' : 'Load Sample Workspace'}
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    );
  }

  const { cleaningComparison, codeAnalysis, cleanedDataset, hypothesisTests, correlationMatrix } = report;
  const availableFilters = getAvailableChartCategories(report);
  const activeFilter: ChartCategoryFilter = availableFilters.includes(chartFilter) ? chartFilter : 'all';

  return (
    <div className="space-y-8">
      {/* Executive Output Header */}
      <div className="rounded-xl border border-sky-200/90 bg-gradient-to-r from-[#EAF3FF] via-[#F2F9FF] to-white p-6 flex flex-col lg:flex-row lg:items-end justify-between gap-5 shadow-xs">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-sky-800/80">
            <span className="font-semibold text-blue-700">{codeAnalysis.language}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">{report.files.sourceFileName}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{report.visualizations.length} visualizations generated</span>
          </div>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-[#0C244A]">{report.projectTitle}</h1>
          <p className="mt-1.5 text-sm text-slate-600 max-w-3xl leading-relaxed">
            {report.executiveConclusion}
          </p>
        </div>

        <div className="flex flex-col items-start lg:items-end gap-2 shrink-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('upload')}
              className="px-4 py-2 rounded-lg border border-sky-200 bg-white hover:bg-sky-50 text-xs font-semibold text-blue-900 transition-colors whitespace-nowrap shrink-0"
            >
              Replace Files
            </button>
            <button
              type="button"
              onClick={onDownloadPdf}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-gradient-to-r from-blue-600 to-sky-600 hover:from-blue-700 hover:to-sky-700 shadow-xs text-xs font-semibold text-white transition-all whitespace-nowrap shrink-0"
            >
              <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
              Download PDF Report
            </button>
          </div>
          {lastPdfExport && (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-teal-700 tabular-nums">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Saved {lastPdfExport.fileName} ({lastPdfExport.pageCount} pages)
            </span>
          )}
        </div>
      </div>

      {/* Key Performance Indicators Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl border border-sky-200/80 border-t-2 border-t-blue-600 bg-white shadow-[0_1px_2px_rgba(14,116,204,0.05)]">
          <p className="text-xs font-medium text-slate-500">Cleaned Dataset Rows</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-blue-700">
            {cleaningComparison.finalRows.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-slate-600 tabular-nums">
            From {cleaningComparison.originalRows.toLocaleString()} raw ({cleaningComparison.rowsDelta >= 0 ? '+' : ''}
            {cleaningComparison.rowsDelta})
          </p>
        </div>
        <div className="p-4 rounded-xl border border-sky-200/80 border-t-2 border-t-teal-500 bg-white shadow-[0_1px_2px_rgba(14,116,204,0.05)]">
          <p className="text-xs font-medium text-slate-500">Missing Values Resolved</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-teal-700">
            {cleaningComparison.missingCellsResolved.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-slate-600 tabular-nums">
            {cleaningComparison.rawMissingCells} raw → {cleaningComparison.cleanedMissingCells} cleaned
          </p>
        </div>
        <div className="p-4 rounded-xl border border-sky-200/80 border-t-2 border-t-indigo-500 bg-white shadow-[0_1px_2px_rgba(14,116,204,0.05)]">
          <p className="text-xs font-medium text-slate-500">Duplicates Removed</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-indigo-700">
            {cleaningComparison.duplicatesRemoved.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-slate-600 tabular-nums">
            {cleaningComparison.cleanedDuplicates} remaining · {cleanedDataset.columnCount} final columns
          </p>
        </div>
        <div className="p-4 rounded-xl border border-sky-200/80 border-t-2 border-t-sky-500 bg-white shadow-[0_1px_2px_rgba(14,116,204,0.05)]">
          <p className="text-xs font-medium text-slate-500">Visualizations &amp; Tests</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-sky-700">
            {report.visualizations.length} / {hypothesisTests.length}
          </p>
          <p className="mt-1 text-xs text-slate-600">
            Charts rendered · Hypothesis tests run
          </p>
        </div>
      </div>

      {/* Interactive Visualizations Output Section (Primary Focal Anchor) */}
      <section aria-labelledby="dashboard-visualizations-heading" className="space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 id="dashboard-visualizations-heading" className="text-lg font-semibold text-[#0C244A]">
              Analysis Visualizations Dashboard
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              {report.visualizations.length} interactive figures generated from{' '}
              <span className="font-mono text-blue-900">{report.files.cleanedFileName}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {availableFilters.length > 2 && (
              <div
                role="tablist"
                aria-label="Filter dashboard visualizations"
                className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-sky-100/80 border border-sky-200/70"
              >
                {availableFilters.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    role="tab"
                    aria-selected={activeFilter === cat}
                    onClick={() => setChartFilter(cat)}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      activeFilter === cat
                        ? 'bg-white text-[#0C244A] shadow-xs'
                        : 'text-sky-900/75 hover:text-[#0C244A]'
                    }`}
                  >
                    {CHART_FILTER_LABELS[cat]}
                  </button>
                ))}
              </div>
            )}
            <button
              type="button"
              onClick={() => onNavigate('visualizations')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-sky-700 whitespace-nowrap shrink-0"
            >
              Full Charts View
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <VisualizationGrid report={report} filter={activeFilter} />
      </section>

      {/* Highlights Split: Statistical Outcomes & Workflow / Module Navigation */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        <section className="p-5 rounded-xl border border-sky-200/80 bg-white flex flex-col justify-between shadow-[0_1px_2px_rgba(14,116,204,0.05)]">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-sky-100">
              <h2 className="text-base font-semibold text-[#0C244A]">Key Statistical Highlights</h2>
              <button
                type="button"
                onClick={() => onNavigate('analysis')}
                className="text-xs font-semibold text-blue-700 hover:text-sky-700 whitespace-nowrap"
              >
                Open Data Analysis
              </button>
            </div>
            <div className="mt-4 divide-y divide-sky-100 text-xs">
              {hypothesisTests.map((t) => (
                <div key={t.id} className="py-3 first:pt-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#0C244A]">{t.title}</span>
                    <span
                      className={`font-mono font-semibold whitespace-nowrap ${
                        t.significant ? 'text-teal-700' : 'text-slate-600'
                      }`}
                    >
                      {formatPExpression(t.pValue)}
                    </span>
                  </div>
                  <p className="mt-1 text-slate-600 leading-relaxed">{t.conclusion}</p>
                </div>
              ))}
              {correlationMatrix && correlationMatrix.strongestPairs[0] && (
                <div className="py-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#0C244A]">
                      Top Correlation: {correlationMatrix.strongestPairs[0].colA} ↔{' '}
                      {correlationMatrix.strongestPairs[0].colB}
                    </span>
                    <span className="font-mono font-semibold text-blue-700 whitespace-nowrap">
                      r = {correlationMatrix.strongestPairs[0].pearson.toFixed(3)}
                    </span>
                  </div>
                  <p className="mt-1 text-slate-600">
                    Spearman ρ = {correlationMatrix.strongestPairs[0].spearman.toFixed(3)} ·{' '}
                    {formatPExpression(correlationMatrix.strongestPairs[0].pValue)} (n ={' '}
                    {correlationMatrix.strongestPairs[0].n})
                  </p>
                </div>
              )}
              {hypothesisTests.length === 0 && !correlationMatrix && (
                <p className="py-2 text-slate-600">
                  {report.descriptiveStats.length} numerical features profiled. Open Data Analysis for complete statistics.
                </p>
              )}
            </div>
          </div>
        </section>

        <section className="p-5 rounded-xl border border-sky-200/80 bg-white flex flex-col justify-between shadow-[0_1px_2px_rgba(14,116,204,0.05)]">
          <div>
            <div className="pb-3 border-b border-sky-100">
              <h2 className="text-base font-semibold text-[#0C244A]">Explore Full Analytical Modules</h2>
              <p className="mt-1 text-xs text-slate-600">
                Drill into cleaning diffs, raw statistical tables, or customize the 12-section PDF export.
              </p>
            </div>
            <div className="mt-3 divide-y divide-sky-100">
              {(
                [
                  {
                    id: 'overview' as const,
                    title: 'Dataset Overview & Code Inspection',
                    meta: `${report.workflowStages.length} workflow stages verified`,
                    accent: 'text-sky-600',
                  },
                  {
                    id: 'cleaning' as const,
                    title: 'Data Cleaning Comparison & Reproducibility',
                    meta: `${cleaningComparison.identifiedSteps.length} steps verified`,
                    accent: 'text-teal-600',
                  },
                  {
                    id: 'analysis' as const,
                    title: 'Statistical Engine & Group Comparisons',
                    meta: `${report.descriptiveStats.length} variables · ${report.groupByAnalyses.length} group tables`,
                    accent: 'text-blue-600',
                  },
                  {
                    id: 'insights' as const,
                    title: 'Structured 8-Part Results & Insights',
                    meta: `${report.structuredFindings.length} analytical briefs`,
                    accent: 'text-indigo-600',
                  },
                  {
                    id: 'report' as const,
                    title: '12-Section PDF Report Builder',
                    meta: 'Preview manifest · Export high-DPI PDF',
                    accent: 'text-amber-600',
                  },
                ]
              ).map((link) => (
                <button
                  key={link.id}
                  type="button"
                  onClick={() => onNavigate(link.id)}
                  className="w-full py-2.5 flex items-center justify-between gap-3 text-left hover:bg-sky-50/70 px-2.5 -mx-2.5 rounded-lg transition-colors group"
                >
                  <div>
                    <p className="text-sm font-medium text-[#0C244A] group-hover:text-blue-700 transition-colors">
                      {link.title}
                    </p>
                    <p className="text-xs text-slate-500">{link.meta}</p>
                  </div>
                  <ArrowRight className={`h-4 w-4 ${link.accent} shrink-0 transition-transform group-hover:translate-x-0.5`} aria-hidden="true" />
                </button>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Bottom Export Banner for Immediate PDF Download After Reviewing Charts */}
      <section className="rounded-xl border border-sky-200/90 bg-gradient-to-r from-[#0C2D6B] via-[#123E8F] to-[#1D4ED8] p-6 text-white flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm">
        <div>
          <p className="text-xs font-medium text-sky-200">Complete Analytical Deliverable</p>
          <h2 className="mt-1 text-lg font-bold tracking-tight text-white">
            Export Dashboard &amp; Visualizations as PDF
          </h2>
          <p className="mt-1 text-xs text-sky-100/90 max-w-2xl leading-relaxed">
            Compiles all {report.visualizations.length} high-DPI charts, dataset cleaning comparisons, statistical
            tables, hypothesis test outcomes, and structured conclusions into a formatted 12-section PDF document.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('report')}
            className="px-4 py-2.5 rounded-lg border border-sky-300/40 bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
          >
            Report Details
          </button>
          <button
            type="button"
            onClick={onDownloadPdf}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-white hover:bg-sky-50 text-xs font-semibold text-[#0C2D6B] shadow-sm transition-colors whitespace-nowrap shrink-0"
          >
            <FileDown className="h-4 w-4 text-blue-600" aria-hidden="true" />
            Download PDF Report
          </button>
        </div>
      </section>
    </div>
  );
}

