import { useState } from 'react';
import { CheckCircle2, FileDown } from 'lucide-react';
import type { FullAnalysisReport } from '../engine/types';
import {
  getAvailableChartCategories,
  VisualizationGrid,
  type ChartCategoryFilter,
} from './VisualizationGrid';

interface VisualizationsViewProps {
  report: FullAnalysisReport;
  onDownloadPdf: () => void;
  lastPdfExport: { fileName: string; pageCount: number } | null;
}

const FILTER_LABELS: Record<ChartCategoryFilter, string> = {
  all: 'All Charts',
  comparisons: 'Comparisons & Quality',
  distributions: 'Distributions',
  relationships: 'Correlations & Fit',
};

export function VisualizationsView({
  report,
  onDownloadPdf,
  lastPdfExport,
}: VisualizationsViewProps) {
  const [filter, setFilter] = useState<ChartCategoryFilter>('all');
  const availableFilters = getAvailableChartCategories(report);

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-sky-200/90 bg-gradient-to-r from-[#EAF3FF] via-[#F2F9FF] to-white p-6 flex flex-col md:flex-row md:items-end justify-between gap-4 shadow-xs">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-sky-800/80">
            <span className="font-semibold text-blue-700">Interactive Charts</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{report.visualizations.length} figures selected</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">{report.files.cleanedFileName}</span>
          </div>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-[#0C244A]">Data Visualization Dashboard</h1>
          <p className="mt-1 text-sm text-slate-600 max-w-3xl">
            Every visualization below is generated dynamically from your uploaded dataset and mapped to plotting or
            analytical procedures identified in <span className="font-mono text-blue-900">{report.files.sourceFileName}</span>.
          </p>
        </div>

        <div className="flex flex-col items-start md:items-end gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onDownloadPdf}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-gradient-to-r from-blue-600 to-sky-600 hover:from-blue-700 hover:to-sky-700 shadow-xs text-xs font-semibold text-white transition-all whitespace-nowrap shrink-0"
          >
            <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
            Download PDF Report
          </button>
          {lastPdfExport && (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-teal-700 tabular-nums">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Saved {lastPdfExport.fileName} ({lastPdfExport.pageCount} pages)
            </span>
          )}
        </div>
      </div>

      {availableFilters.length > 2 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Filter visualizations by category"
            className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-sky-100/80 border border-sky-200/70"
          >
            {availableFilters.map((cat) => (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={filter === cat}
                onClick={() => setFilter(cat)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  filter === cat
                    ? 'bg-white text-[#0C244A] shadow-xs'
                    : 'text-sky-900/75 hover:text-[#0C244A]'
                }`}
              >
                {FILTER_LABELS[cat]}
              </button>
            ))}
          </div>
          <p className="text-xs text-slate-500">
            All charts are rendered at high DPI inside the downloadable PDF report.
          </p>
        </div>
      )}

      <VisualizationGrid report={report} filter={filter} />
    </div>
  );
}
