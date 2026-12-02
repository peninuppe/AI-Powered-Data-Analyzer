import { useState } from 'react';
import { AlertCircle, CheckCircle2, RefreshCw, Sparkles } from 'lucide-react';
import type { AiDeepAuditResult, CodeOperationMatch, FullAnalysisReport } from '../engine/types';

interface DatasetOverviewViewProps {
  report: FullAnalysisReport;
  aiAudit: AiDeepAuditResult | null;
  aiAuditLoading: boolean;
  aiAuditError: string | null;
  onRunAiAudit: () => void;
}

function OperationSection({
  title,
  items,
  accentClass,
}: {
  title: string;
  items: CodeOperationMatch[];
  accentClass: string;
}) {
  return (
    <div className={`p-5 rounded-xl border border-sky-200/80 ${accentClass} bg-white shadow-[0_1px_2px_rgba(14,116,204,0.05)]`}>
      <div className="flex items-baseline justify-between gap-2 pb-3 border-b border-sky-100">
        <h3 className="text-sm font-semibold text-[#0C244A]">{title}</h3>
        <span className="font-mono text-xs text-sky-700 tabular-nums">
          {items.length} detected
        </span>
      </div>
      {items.length === 0 ? (
        <p className="mt-3 text-xs text-slate-500">
          None detected in the uploaded source code. Customer Feedback Analyzer does not invent unsupported procedures.
        </p>
      ) : (
        <div className="mt-3 divide-y divide-sky-100">
          {items.map((op) => (
            <div key={op.id} className="py-2.5 first:pt-0 last:pb-0">
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-sm font-medium text-[#0C244A]">{op.label}</p>
                <span className="font-mono text-[11px] text-sky-700/80 whitespace-nowrap">
                  Lines {op.lineNumbers.slice(0, 4).join(', ')}
                  {op.lineNumbers.length > 4 ? '…' : ''}
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-0.5">{op.technique}</p>
              {op.snippets[0] && (
                <code className="mt-1.5 block px-2.5 py-1.5 rounded-md bg-sky-50/70 border border-sky-200/70 font-mono text-[11px] text-[#0F2A56] overflow-x-auto">
                  {op.snippets[0]}
                </code>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function DatasetOverviewView({
  report,
  aiAudit,
  aiAuditLoading,
  aiAuditError,
  onRunAiAudit,
}: DatasetOverviewViewProps) {
  const [schemaView, setSchemaView] = useState<'cleaned' | 'raw'>('cleaned');
  const [showSourceCode, setShowSourceCode] = useState(false);
  const { codeAnalysis, rawDataset, cleanedDataset } = report;

  const activeSchemaDataset = schemaView === 'cleaned' ? cleanedDataset : rawDataset;

  return (
    <div className="space-y-8">
      <div className="rounded-xl border border-sky-200/90 bg-gradient-to-r from-[#EAF3FF] via-[#F2F9FF] to-white p-6 flex flex-col md:flex-row md:items-end justify-between gap-4 shadow-xs">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0C244A]">
            Dataset Overview &amp; Automated File Understanding
          </h1>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">
            Complete static inspection of <span className="font-mono text-blue-900">{codeAnalysis.fileName}</span>{' '}
            reconciled against both uploaded datasets. Every procedure listed below is backed by source lines or
            empirical data deltas.
          </p>
        </div>
        <button
          type="button"
          onClick={onRunAiAudit}
          disabled={aiAuditLoading}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-sky-200 bg-white hover:bg-sky-50 disabled:opacity-60 text-xs font-semibold text-blue-900 transition-colors whitespace-nowrap shrink-0 shadow-xs"
        >
          {aiAuditLoading ? (
            <>
              <RefreshCw className="h-3.5 w-3.5 animate-spin text-blue-600" aria-hidden="true" />
              Running AI Code Audit...
            </>
          ) : (
            <>
              <Sparkles className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
              {aiAudit ? 'Refresh AI Deep Code Audit' : 'Run AI Deep Code Audit'}
            </>
          )}
        </button>
      </div>

      {/* Optional Gemini AI Audit Output / Honest Error Display */}
      {aiAuditError && (
        <div
          role="alert"
          className="flex items-start gap-3 p-4 rounded-xl border border-amber-200 bg-amber-50 text-xs text-amber-900"
        >
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0 text-amber-700" aria-hidden="true" />
          <div>
            <p className="font-semibold">AI Deep Code Audit Unavailable</p>
            <p className="mt-0.5">{aiAuditError}</p>
          </div>
        </div>
      )}

      {aiAudit && (
        <section className="p-5 rounded-xl border border-sky-300/80 bg-gradient-to-br from-sky-50 via-white to-indigo-50/40 space-y-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[#0C244A]">AI Deep Code &amp; Methodology Audit</h2>
            <span className="text-xs text-blue-700 font-semibold">Grounded in Uploaded Files</span>
          </div>
          <p className="text-sm text-slate-800 leading-relaxed">{aiAudit.workflowSummary}</p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-sky-200/70 text-xs">
            <div>
              <h3 className="font-semibold text-teal-800">Cleaning Verification</h3>
              <ul className="mt-1.5 space-y-1 text-slate-700 list-disc pl-4">
                {aiAudit.cleaningVerificationNotes.map((n, i) => (
                  <li key={i}>{n}</li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="font-semibold text-blue-800">Methodological Strengths</h3>
              <ul className="mt-1.5 space-y-1 text-slate-700 list-disc pl-4">
                {aiAudit.methodologicalStrengths.map((n, i) => (
                  <li key={i}>{n}</li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="font-semibold text-amber-800">Analytical Caveats &amp; Checks</h3>
              <ul className="mt-1.5 space-y-1 text-slate-700 list-disc pl-4">
                {[...aiAudit.potentialCaveats, ...aiAudit.recommendedChecks].map((n, i) => (
                  <li key={i}>{n}</li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      )}

      {/* Source Code Metadata Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl border border-sky-200/80 border-t-2 border-t-blue-600 bg-white shadow-[0_1px_2px_rgba(14,116,204,0.05)]">
          <p className="text-xs font-medium text-slate-500">Detected Language</p>
          <p className="mt-1 text-lg font-bold text-blue-800">{codeAnalysis.language}</p>
          <p className="mt-0.5 text-xs font-mono text-slate-600 tabular-nums">{codeAnalysis.lineCount} lines of code</p>
        </div>
        <div className="p-4 rounded-xl border border-sky-200/80 border-t-2 border-t-indigo-500 bg-white shadow-[0_1px_2px_rgba(14,116,204,0.05)]">
          <p className="text-xs font-medium text-slate-500">Imported Libraries</p>
          <p className="mt-1 text-sm font-semibold font-mono text-[#0C244A] truncate" title={codeAnalysis.libraries.join(', ')}>
            {codeAnalysis.libraries.length > 0 ? codeAnalysis.libraries.join(', ') : 'None detected'}
          </p>
          <p className="mt-1 text-xs text-slate-600 tabular-nums">
            {codeAnalysis.functions.length} named function{codeAnalysis.functions.length === 1 ? '' : 's'}
          </p>
        </div>
        <div className="p-4 rounded-xl border border-sky-200/80 border-t-2 border-t-teal-500 bg-white shadow-[0_1px_2px_rgba(14,116,204,0.05)]">
          <p className="text-xs font-medium text-slate-500">Referenced Columns</p>
          <p className="mt-1 text-lg font-bold font-mono tabular-nums text-teal-700">
            {codeAnalysis.referencedColumns.length} / {cleanedDataset.columnCount}
          </p>
          <p className="mt-0.5 text-xs text-slate-600 truncate" title={codeAnalysis.referencedColumns.join(', ')}>
            {codeAnalysis.referencedColumns.slice(0, 3).join(', ') || 'Schema inferred from CSV'}
          </p>
        </div>
        <div className="p-4 rounded-xl border border-sky-200/80 border-t-2 border-t-sky-500 bg-white shadow-[0_1px_2px_rgba(14,116,204,0.05)]">
          <p className="text-xs font-medium text-slate-500">Expected Outputs</p>
          <p className="mt-1 text-lg font-bold font-mono tabular-nums text-sky-700">
            {report.analysesExecuted.length} modules
          </p>
          <p className="mt-0.5 text-xs text-slate-600">
            {report.visualizations.length} figures · PDF report
          </p>
        </div>
      </div>

      {/* Identified Techniques Grid */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-[#0C244A]">Identified Procedures in Source Code</h2>
          <button
            type="button"
            onClick={() => setShowSourceCode((prev) => !prev)}
            className="text-xs font-semibold text-blue-700 hover:text-sky-700 whitespace-nowrap"
          >
            {showSourceCode ? 'Hide Source Code' : 'View Uploaded Source Code'}
          </button>
        </div>

        {showSourceCode && (
          <div className="rounded-xl border border-blue-900/40 bg-[#0B1E3D] text-sky-50 overflow-hidden shadow-xs">
            <div className="px-4 py-2 border-b border-sky-400/20 flex items-center justify-between text-xs text-sky-300">
              <span className="font-mono">{codeAnalysis.fileName}</span>
              <span className="font-mono">{codeAnalysis.language}</span>
            </div>
            <pre className="p-4 text-xs font-mono leading-relaxed overflow-x-auto max-h-96">
              {codeAnalysis.extractedSource
                .split(/\r?\n/)
                .map((line, i) => `${String(i + 1).padStart(3, ' ')} | ${line}`)
                .join('\n')}
            </pre>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <OperationSection title="Data Cleaning Techniques" items={codeAnalysis.cleaningOperations} accentClass="border-t-2 border-t-teal-500" />
          <OperationSection title="Preprocessing & Feature Engineering" items={codeAnalysis.preprocessingOperations} accentClass="border-t-2 border-t-sky-500" />
          <OperationSection title="Statistical Techniques" items={codeAnalysis.statisticalOperations} accentClass="border-t-2 border-t-blue-600" />
          <OperationSection title="Analytical Operations" items={codeAnalysis.analyticalOperations} accentClass="border-t-2 border-t-indigo-500" />
          <OperationSection title="Visualization Methods" items={codeAnalysis.visualizationOperations} accentClass="border-t-2 border-t-cyan-500" />
          <OperationSection title="Output & Export Operations" items={codeAnalysis.outputOperations} accentClass="border-t-2 border-t-amber-500" />
        </div>
      </section>

      {/* Execution Sequence */}
      {codeAnalysis.executionSequence.length > 0 && (
        <section className="p-5 rounded-xl border border-sky-200/80 bg-white shadow-[0_1px_2px_rgba(14,116,204,0.05)]">
          <h2 className="text-base font-semibold text-[#0C244A]">Detected Execution Sequence</h2>
          <p className="mt-0.5 text-xs text-slate-600">
            Ordered by first appearance in <span className="font-mono text-blue-900">{codeAnalysis.fileName}</span>.
          </p>
          <ol className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-2 text-xs text-slate-700">
            {codeAnalysis.executionSequence.map((step, idx) => (
              <li key={idx} className="flex items-center gap-2.5 py-1.5 border-b border-sky-100 last:border-b-0">
                <span className="font-mono text-sky-600 font-semibold tabular-nums w-6 shrink-0">
                  {String(idx + 1).padStart(2, '0')}.
                </span>
                <CheckCircle2 className="h-3.5 w-3.5 text-teal-600 shrink-0" aria-hidden="true" />
                <span className="truncate">{step}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {/* Dataset Column Schema Table */}
      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#0C244A]">Dataset Schema &amp; Column Profiles</h2>
            <p className="text-xs text-slate-600">
              Inferred types, missingness, uniqueness, and sample observations for each column.
            </p>
          </div>
          <div className="inline-flex items-center gap-1 p-1 bg-sky-100/80 border border-sky-200/70 rounded-lg self-start">
            <button
              type="button"
              onClick={() => setSchemaView('cleaned')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                schemaView === 'cleaned' ? 'bg-white text-blue-800 font-semibold shadow-xs' : 'text-blue-900/70 hover:text-blue-950'
              }`}
            >
              Cleaned CSV ({cleanedDataset.columnCount})
            </button>
            <button
              type="button"
              onClick={() => setSchemaView('raw')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                schemaView === 'raw' ? 'bg-white text-blue-800 font-semibold shadow-xs' : 'text-blue-900/70 hover:text-blue-950'
              }`}
            >
              Raw CSV ({rawDataset.columnCount})
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-sky-200/80 bg-white overflow-x-auto shadow-[0_1px_2px_rgba(14,116,204,0.05)]">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="border-b border-sky-200/80 bg-sky-50/80">
                <th className="px-4 py-2.5 font-semibold text-[#0F2A56]">Column</th>
                <th className="px-4 py-2.5 font-semibold text-[#0F2A56]">Inferred Type</th>
                <th className="px-4 py-2.5 font-semibold text-[#0F2A56] text-right">Non-Null</th>
                <th className="px-4 py-2.5 font-semibold text-[#0F2A56] text-right">Missing</th>
                <th className="px-4 py-2.5 font-semibold text-[#0F2A56] text-right">Unique</th>
                <th className="px-4 py-2.5 font-semibold text-[#0F2A56] text-right">IQR Outliers</th>
                <th className="px-4 py-2.5 font-semibold text-[#0F2A56]">Sample Values</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sky-100">
              {activeSchemaDataset.columns.map((col) => (
                <tr key={col.name} className="hover:bg-sky-50/50">
                  <td className="px-4 py-2.5 font-mono font-medium text-[#0C244A] whitespace-nowrap">{col.name}</td>
                  <td className="px-4 py-2.5 text-blue-800 capitalize whitespace-nowrap">{col.kind}</td>
                  <td className="px-4 py-2.5 font-mono text-right text-slate-700 tabular-nums">
                    {col.nonNullCount.toLocaleString()}
                  </td>
                  <td
                    className={`px-4 py-2.5 font-mono text-right tabular-nums ${
                      col.missingCount > 0 ? 'text-amber-700 font-semibold' : 'text-slate-600'
                    }`}
                  >
                    {col.missingCount} ({col.missingPct.toFixed(1)}%)
                  </td>
                  <td className="px-4 py-2.5 font-mono text-right text-slate-700 tabular-nums">
                    {col.uniqueCount.toLocaleString()}
                  </td>
                  <td
                    className={`px-4 py-2.5 font-mono text-right tabular-nums ${
                      col.outlierCount > 0 ? 'text-amber-700 font-semibold' : 'text-slate-600'
                    }`}
                  >
                    {col.outlierCount}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-slate-500 max-w-xs truncate">
                    {col.sampleValues.join(', ')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
