import { useState, type ChangeEvent } from 'react';
import { AlertCircle, CheckCircle2, Download, Play, RefreshCw, Upload } from 'lucide-react';
import { validateCsvContent } from '../engine/csvParser';
import type { FullAnalysisReport, ReproducedCleaningResult } from '../engine/types';

interface DataCleaningViewProps {
  report: FullAnalysisReport;
  onRunReproducibleCleaning: (targetCsv?: string, targetFileName?: string) => Promise<ReproducedCleaningResult>;
}

export function DataCleaningView({ report, onRunReproducibleCleaning }: DataCleaningViewProps) {
  const { cleaningComparison, rawDataset } = report;
  const [statusFilter, setStatusFilter] = useState<'all' | 'modified' | 'added' | 'removed'>('all');
  const [reproducing, setReproducing] = useState(false);
  const [reproResult, setReproResult] = useState<ReproducedCleaningResult | null>(null);
  const [reproError, setReproError] = useState<string | null>(null);
  const [reproSourceName, setReproSourceName] = useState<string>(report.files.rawFileName);

  const filteredDiffs = cleaningComparison.columnDiffs.filter((d) => {
    if (statusFilter === 'all') return true;
    if (statusFilter === 'modified') return d.status === 'modified' || d.status === 'renamed';
    return d.status === statusFilter;
  });

  const handleRunOnOriginalRaw = async () => {
    setReproducing(true);
    setReproError(null);
    setReproSourceName(report.files.rawFileName);
    try {
      const res = await onRunReproducibleCleaning();
      setReproResult(res);
    } catch (err) {
      setReproError(err instanceof Error ? err.message : 'Cleaning execution failed.');
    } finally {
      setReproducing(false);
    }
  };

  const handleUploadNewRawCsv = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const text = await file.text();
    const check = validateCsvContent(text, file.name);
    if (!check.valid) {
      setReproError(check.error ?? 'Invalid CSV file.');
      return;
    }

    setReproducing(true);
    setReproError(null);
    setReproSourceName(file.name);
    try {
      const res = await onRunReproducibleCleaning(text, file.name);
      setReproResult(res);
    } catch (err) {
      setReproError(err instanceof Error ? err.message : 'Failed to apply cleaning pipeline.');
    } finally {
      setReproducing(false);
    }
  };

  const handleDownloadReproducedCsv = () => {
    if (!reproResult) return;
    const blob = new Blob([reproResult.cleanedCsvText], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `reproduced_${reproSourceName}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8">
      <div className="rounded-xl border border-sky-200/90 bg-gradient-to-r from-[#EAF3FF] via-[#F2F9FF] to-white p-6 shadow-xs">
        <h1 className="text-2xl font-bold tracking-tight text-[#0C244A]">
          Data Cleaning Analysis &amp; Before-After Comparison
        </h1>
        <p className="mt-1 text-sm text-slate-600 max-w-3xl">
          Empirical comparison between <span className="font-mono text-blue-900">{report.files.rawFileName}</span> and{' '}
          <span className="font-mono text-blue-900">{report.files.cleanedFileName}</span>, cross-checked against cleaning
          logic detected in <span className="font-mono text-blue-900">{report.files.sourceFileName}</span>.
        </p>
      </div>

      {/* Before vs After Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl border border-sky-200/80 border-t-2 border-t-blue-600 bg-white shadow-[0_1px_2px_rgba(14,116,204,0.05)]">
          <p className="text-xs font-medium text-slate-500">Row Count (Raw → Cleaned)</p>
          <p className="mt-1.5 text-xl font-bold font-mono tabular-nums text-blue-800">
            {cleaningComparison.originalRows.toLocaleString()} → {cleaningComparison.finalRows.toLocaleString()}
          </p>
          <p className="mt-1 text-xs font-mono text-slate-600 tabular-nums">
            Net change: {cleaningComparison.rowsDelta >= 0 ? '+' : ''}
            {cleaningComparison.rowsDelta} rows
          </p>
        </div>
        <div className="p-4 rounded-xl border border-sky-200/80 border-t-2 border-t-sky-500 bg-white shadow-[0_1px_2px_rgba(14,116,204,0.05)]">
          <p className="text-xs font-medium text-slate-500">Column Count (Raw → Cleaned)</p>
          <p className="mt-1.5 text-xl font-bold font-mono tabular-nums text-sky-700">
            {cleaningComparison.originalColumns} → {cleaningComparison.finalColumns}
          </p>
          <p className="mt-1 text-xs text-slate-600 tabular-nums">
            -{cleaningComparison.removedColumns.length} removed · +{cleaningComparison.addedColumns.length} added
          </p>
        </div>
        <div className="p-4 rounded-xl border border-sky-200/80 border-t-2 border-t-teal-500 bg-white shadow-[0_1px_2px_rgba(14,116,204,0.05)]">
          <p className="text-xs font-medium text-slate-500">Missing Values</p>
          <p className="mt-1.5 text-xl font-bold font-mono tabular-nums text-teal-700">
            {cleaningComparison.rawMissingCells} → {cleaningComparison.cleanedMissingCells}
          </p>
          <p className="mt-1 text-xs text-slate-600 tabular-nums">
            {cleaningComparison.missingCellsResolved} cells resolved
          </p>
        </div>
        <div className="p-4 rounded-xl border border-sky-200/80 border-t-2 border-t-indigo-500 bg-white shadow-[0_1px_2px_rgba(14,116,204,0.05)]">
          <p className="text-xs font-medium text-slate-500">Duplicate Records</p>
          <p className="mt-1.5 text-xl font-bold font-mono tabular-nums text-indigo-700">
            {cleaningComparison.rawDuplicates} → {cleaningComparison.cleanedDuplicates}
          </p>
          <p className="mt-1 text-xs text-slate-600 tabular-nums">
            {cleaningComparison.duplicatesRemoved} duplicates removed
          </p>
        </div>
      </div>

      {/* Identified Cleaning Procedures & Raw Quality Issues */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        <section className="p-5 rounded-xl border border-sky-200/80 bg-white shadow-[0_1px_2px_rgba(14,116,204,0.05)]">
          <h2 className="text-base font-semibold text-[#0C244A]">Verified Cleaning Operations</h2>
          <p className="mt-0.5 text-xs text-slate-600">
            Only operations evidenced by your source code or raw-to-cleaned differences are included.
          </p>
          <div className="mt-4 divide-y divide-sky-100">
            {cleaningComparison.identifiedSteps.map((step, idx) => (
              <div key={idx} className="py-3 first:pt-0 last:pb-0">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-sm font-semibold text-[#0C244A]">{step.step}</p>
                  <span
                    className={`text-[11px] font-semibold whitespace-nowrap ${
                      step.sourceSupport === 'code-and-data'
                        ? 'text-teal-700'
                        : step.sourceSupport === 'data-observed'
                          ? 'text-blue-700'
                          : 'text-indigo-700'
                    }`}
                  >
                    {step.sourceSupport === 'code-and-data'
                      ? 'Code + Data Verified'
                      : step.sourceSupport === 'data-observed'
                        ? 'Observed in Data'
                        : 'Declared in Code'}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">{step.detail}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="p-5 rounded-xl border border-sky-200/80 bg-white shadow-[0_1px_2px_rgba(14,116,204,0.05)]">
          <h2 className="text-base font-semibold text-[#0C244A]">Raw Dataset Quality Diagnostics</h2>
          <p className="mt-0.5 text-xs text-slate-600">
            Issues detected inside <span className="font-mono text-blue-900">{rawDataset.fileName}</span> prior to cleaning.
          </p>
          {rawDataset.qualityIssues.length === 0 ? (
            <p className="mt-4 text-xs text-slate-600">
              No missing cells, exact duplicates, whitespace anomalies, or IQR outliers were found in the raw CSV.
            </p>
          ) : (
            <ul className="mt-4 space-y-2 text-xs text-slate-700 list-disc pl-4 marker:text-amber-500">
              {rawDataset.qualityIssues.map((issue, i) => (
                <li key={i} className="leading-relaxed">
                  {issue}
                </li>
              ))}
            </ul>
          )}

          {cleaningComparison.dtypeChanges.length > 0 && (
            <div className="mt-5 pt-4 border-t border-sky-100">
              <h3 className="text-xs font-semibold text-[#0C244A]">Data Type Conversions</h3>
              <div className="mt-2 space-y-1.5 text-xs font-mono text-blue-900">
                {cleaningComparison.dtypeChanges.map((dt) => (
                  <p key={dt.column}>
                    {dt.column}: {dt.from} → {dt.to}
                  </p>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Column-by-Column Before/After Comparison Table */}
      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#0C244A]">Column-by-Column Before &amp; After Diff</h2>
            <p className="text-xs text-slate-600">
              Inspect every preserved, modified, renamed, removed, or derived column.
            </p>
          </div>
          <div className="inline-flex items-center gap-1 p-1 bg-sky-100/80 border border-sky-200/70 rounded-lg self-start">
            {(
              [
                { id: 'all', label: `All (${cleaningComparison.columnDiffs.length})` },
                {
                  id: 'modified',
                  label: `Modified (${
                    cleaningComparison.columnDiffs.filter(
                      (d) => d.status === 'modified' || d.status === 'renamed'
                    ).length
                  })`,
                },
                { id: 'added', label: `Added (${cleaningComparison.addedColumns.length})` },
                { id: 'removed', label: `Removed (${cleaningComparison.removedColumns.length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  statusFilter === tab.id
                    ? 'bg-white text-blue-800 font-semibold shadow-xs'
                    : 'text-blue-900/70 hover:text-blue-950'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-sky-200/80 bg-white overflow-x-auto shadow-[0_1px_2px_rgba(14,116,204,0.05)]">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="border-b border-sky-200/80 bg-sky-50/80">
                <th className="px-4 py-2.5 font-semibold text-[#0F2A56]">Column</th>
                <th className="px-4 py-2.5 font-semibold text-[#0F2A56]">Status</th>
                <th className="px-4 py-2.5 font-semibold text-[#0F2A56]">Type (Raw → Clean)</th>
                <th className="px-4 py-2.5 font-semibold text-[#0F2A56] text-right">Missing</th>
                <th className="px-4 py-2.5 font-semibold text-[#0F2A56] text-right">Unique</th>
                <th className="px-4 py-2.5 font-semibold text-[#0F2A56] text-right">Outliers</th>
                <th className="px-4 py-2.5 font-semibold text-[#0F2A56]">Observed Transformations</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sky-100">
              {filteredDiffs.map((diff) => (
                <tr key={diff.column} className="hover:bg-sky-50/50">
                  <td className="px-4 py-2.5 font-mono font-medium text-[#0C244A] whitespace-nowrap">
                    {diff.column}
                  </td>
                  <td className="px-4 py-2.5 whitespace-nowrap font-semibold">
                    <span
                      className={
                        diff.status === 'added'
                          ? 'text-blue-700'
                          : diff.status === 'removed'
                            ? 'text-rose-700'
                            : diff.status === 'modified' || diff.status === 'renamed'
                              ? 'text-teal-700'
                              : 'text-slate-500'
                      }
                    >
                      {diff.status.charAt(0).toUpperCase() + diff.status.slice(1)}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 font-mono text-slate-700 whitespace-nowrap">
                    {diff.rawType && diff.cleanedType
                      ? diff.rawType === diff.cleanedType
                        ? diff.cleanedType
                        : `${diff.rawType} → ${diff.cleanedType}`
                      : diff.cleanedType ?? diff.rawType ?? '—'}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-right text-slate-700 tabular-nums whitespace-nowrap">
                    {diff.rawMissing} → {diff.cleanedMissing}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-right text-slate-700 tabular-nums whitespace-nowrap">
                    {diff.rawUnique} → {diff.cleanedUnique}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-right text-slate-700 tabular-nums whitespace-nowrap">
                    {diff.rawOutliers} → {diff.cleanedOutliers}
                  </td>
                  <td className="px-4 py-2.5 text-slate-600">{diff.notes.join(' ')}</td>
                </tr>
              ))}
              {filteredDiffs.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-center text-slate-500">
                    No columns match this filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Reproducible Cleaning Pipeline Runner */}
      <section className="p-5 rounded-xl border border-sky-200/90 bg-gradient-to-r from-sky-50/90 via-white to-blue-50/60 space-y-4 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-[#0C244A]">Reproduce Identified Cleaning Pipeline</h2>
            <p className="mt-0.5 text-xs text-slate-600 max-w-2xl">
              Execute the exact cleaning steps identified from your source code on the uploaded raw dataset (to verify
              agreement with your cleaned CSV) or apply them to a new compatible raw CSV file.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleRunOnOriginalRaw}
              disabled={reproducing}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-gradient-to-r from-blue-600 to-sky-600 hover:from-blue-700 hover:to-sky-700 disabled:opacity-60 text-xs font-semibold text-white transition-all whitespace-nowrap shadow-xs"
            >
              {reproducing ? (
                <>
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  Executing...
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  Verify on Raw CSV
                </>
              )}
            </button>
            <label
              htmlFor="reproduce-new-raw-csv"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-sky-200 bg-white hover:bg-sky-50 text-xs font-semibold text-blue-900 cursor-pointer transition-colors whitespace-nowrap"
            >
              <Upload className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
              Apply to New Raw CSV
            </label>
            <input
              id="reproduce-new-raw-csv"
              type="file"
              accept=".csv"
              onChange={handleUploadNewRawCsv}
              className="sr-only"
            />
          </div>
        </div>

        {reproError && (
          <div role="alert" className="flex items-start gap-2.5 p-3 rounded-lg border border-rose-200 bg-rose-50 text-xs text-rose-800">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
            <span>{reproError}</span>
          </div>
        )}

        {reproResult && (
          <div className="space-y-4 pt-3 border-t border-sky-200/70">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-teal-800 font-medium">
                <CheckCircle2 className="h-4 w-4 text-teal-600 shrink-0" aria-hidden="true" />
                <span>
                  Executed on <span className="font-mono">{reproSourceName}</span>:{' '}
                  {reproResult.reproducedRows.toLocaleString()} rows × {reproResult.reproducedColumns} columns ·{' '}
                  {reproResult.remainingMissingCells} missing · {reproResult.remainingDuplicates} duplicates
                </span>
              </div>
              <button
                type="button"
                onClick={handleDownloadReproducedCsv}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-sky-200 bg-white hover:bg-sky-50 text-xs font-semibold text-blue-900 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
                Download Reproduced CSV
              </button>
            </div>

            {reproResult.comparisonToUploadedCleaned && (
              <div className="p-3.5 rounded-lg bg-white border border-sky-200/80 text-xs text-slate-700 space-y-1">
                <p className="font-semibold text-[#0C244A]">
                  Verification Against Uploaded Cleaned CSV:{' '}
                  <span className="font-mono text-teal-700">
                    {reproResult.comparisonToUploadedCleaned.cellMatchPct.toFixed(1)}% cell agreement
                  </span>
                </p>
                <p>{reproResult.comparisonToUploadedCleaned.summary}</p>
              </div>
            )}

            <ul className="space-y-1 text-xs text-slate-700 list-disc pl-4 marker:text-sky-500">
              {reproResult.operationsApplied.map((op, i) => (
                <li key={i}>{op}</li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
