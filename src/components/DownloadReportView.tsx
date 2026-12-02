import { useState } from 'react';
import { CheckCircle2, FileDown, FileText, RefreshCw } from 'lucide-react';
import type { AiDeepAuditResult, FullAnalysisReport } from '../engine/types';
import { generateAnalyticalPdfReport } from '../utils/pdfReportGenerator';

interface DownloadReportViewProps {
  report: FullAnalysisReport;
  aiAudit: AiDeepAuditResult | null;
}

export function DownloadReportView({ report, aiAudit }: DownloadReportViewProps) {
  const [generating, setGenerating] = useState(false);
  const [includeAiAudit, setIncludeAiAudit] = useState(Boolean(aiAudit));
  const [lastExport, setLastExport] = useState<{ fileName: string; pageCount: number; timestamp: string } | null>(
    null
  );
  const [exportError, setExportError] = useState<string | null>(null);

  const handleGenerateAndDownload = () => {
    setGenerating(true);
    setExportError(null);
    try {
      const { blob, fileName, pageCount } = generateAnalyticalPdfReport(
        report,
        includeAiAudit ? aiAudit : null
      );
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      setLastExport({
        fileName,
        pageCount,
        timestamp: new Date().toLocaleTimeString(),
      });
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'PDF generation failed.');
    } finally {
      setGenerating(false);
    }
  };

  const sectionsManifest = [
    { num: '01', name: 'Report Title & Source File Header', detail: `${report.projectTitle} · ${report.codeAnalysis.language}` },
    { num: '02', name: 'Dataset Overview', detail: `${report.rawDataset.rowCount} raw rows → ${report.cleanedDataset.rowCount} cleaned rows` },
    { num: '03', name: 'Raw Dataset Information', detail: `${report.rawDataset.qualityIssues.length} quality diagnostics captured` },
    { num: '04', name: 'Data Cleaning Methodology', detail: `${report.cleaningComparison.identifiedSteps.length} verified cleaning steps` },
    { num: '05', name: 'Before-and-After Comparison', detail: `${report.cleaningComparison.columnDiffs.length} columns reconciled` },
    { num: '06', name: 'Preprocessing Procedures', detail: `${report.cleaningComparison.dtypeChanges.length} type changes · ${report.cleaningComparison.addedColumns.length} derived features` },
    { num: '07', name: 'Analytical Methodology', detail: `${report.codeAnalysis.executionSequence.length} sequenced steps from ${report.files.sourceFileName}` },
    { num: '08', name: 'Statistical Results Tables', detail: `${report.descriptiveStats.length} variables · ${report.hypothesisTests.length} hypothesis tests` },
    { num: '09', name: 'High-DPI Data Visualizations', detail: `${report.visualizations.length} embedded 2x canvas figures` },
    { num: '10', name: 'Important Findings', detail: `${report.structuredFindings.length} structured analytical briefs` },
    { num: '11', name: 'Final Interpretation', detail: 'Consolidated evidence-based interpretations' },
    { num: '12', name: 'Conclusion & Pagination', detail: 'Executive summary with running headers and Page X of Y numbering' },
  ];

  return (
    <div className="space-y-8">
      <div className="rounded-xl border border-sky-200/90 bg-gradient-to-r from-[#EAF3FF] via-[#F2F9FF] to-white p-6 flex flex-col md:flex-row md:items-end justify-between gap-4 shadow-xs">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0C244A]">Download Analytical PDF Report</h1>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">
            Compile all calculated statistics, cleaning comparisons, high-resolution charts, and structured
            interpretations into a clean, multi-page A4 PDF report with automatic pagination and page numbers.
          </p>
        </div>
        <button
          type="button"
          onClick={handleGenerateAndDownload}
          disabled={generating}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-gradient-to-r from-blue-600 to-sky-600 hover:from-blue-700 hover:to-sky-700 disabled:opacity-60 shadow-xs text-sm font-semibold text-white transition-all whitespace-nowrap shrink-0"
        >
          {generating ? (
            <>
              <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />
              Compiling PDF...
            </>
          ) : (
            <>
              <FileDown className="h-4 w-4" aria-hidden="true" />
              Download PDF Report
            </>
          )}
        </button>
      </div>

      {exportError && (
        <div role="alert" className="p-4 rounded-xl border border-rose-200 bg-rose-50 text-xs text-rose-800">
          {exportError}
        </div>
      )}

      {lastExport && (
        <div
          role="status"
          className="flex items-center gap-3 p-4 rounded-xl border border-teal-200 bg-teal-50 text-xs text-teal-900"
        >
          <CheckCircle2 className="h-4 w-4 text-teal-600 shrink-0" aria-hidden="true" />
          <span>
            Generated and downloaded <span className="font-mono font-semibold">{lastExport.fileName}</span> (
            {lastExport.pageCount} pages) at {lastExport.timestamp}.
          </span>
        </div>
      )}

      {/* Report Configuration & Metadata */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 p-5 rounded-xl border border-sky-200/80 border-t-2 border-t-blue-600 bg-white space-y-4 shadow-[0_1px_2px_rgba(14,116,204,0.05)]">
          <div className="flex items-center justify-between border-b border-sky-100 pb-3">
            <h2 className="text-base font-semibold text-[#0C244A]">12-Section PDF Contents Manifest</h2>
            <span className="font-mono text-xs text-sky-700">A4 Portrait · Vector Tables + 2x Charts</span>
          </div>
          <div className="divide-y divide-sky-100">
            {sectionsManifest.map((sec) => (
              <div key={sec.num} className="py-2.5 flex items-baseline justify-between gap-4 text-xs">
                <div className="flex items-baseline gap-3">
                  <span className="font-mono font-semibold text-sky-600 tabular-nums">{sec.num}</span>
                  <span className="font-semibold text-[#0C244A]">{sec.name}</span>
                </div>
                <span className="text-slate-600 text-right">{sec.detail}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="p-5 rounded-xl border border-sky-200/90 bg-gradient-to-br from-sky-50/90 via-white to-blue-50/70 flex flex-col justify-between space-y-5 shadow-xs">
          <div className="space-y-4">
            <div className="flex items-center gap-2.5">
              <FileText className="h-5 w-5 text-blue-600" aria-hidden="true" />
              <h2 className="text-base font-semibold text-[#0C244A]">Report Snapshot</h2>
            </div>
            <dl className="space-y-2.5 text-xs">
              <div>
                <dt className="text-sky-800/75 font-medium">Report Title</dt>
                <dd className="font-semibold text-[#0C244A] mt-0.5">{report.projectTitle}</dd>
              </div>
              <div>
                <dt className="text-sky-800/75 font-medium">Source Code File</dt>
                <dd className="font-mono text-blue-900 mt-0.5">{report.files.sourceFileName}</dd>
              </div>
              <div>
                <dt className="text-sky-800/75 font-medium">Datasets</dt>
                <dd className="font-mono text-blue-900 mt-0.5">
                  {report.files.rawFileName} → {report.files.cleanedFileName}
                </dd>
              </div>
              <div>
                <dt className="text-sky-800/75 font-medium">Dynamic Charts Embedded</dt>
                <dd className="font-mono text-teal-700 font-semibold mt-0.5 tabular-nums">
                  {report.visualizations.length} figures
                </dd>
              </div>
            </dl>

            {aiAudit && (
              <label className="flex items-start gap-2.5 pt-3 border-t border-sky-200/70 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeAiAudit}
                  onChange={(e) => setIncludeAiAudit(e.target.checked)}
                  className="mt-0.5 rounded border-sky-300 text-blue-600 focus:ring-blue-600"
                />
                <span>Include AI Deep Code Audit summary &amp; caveats in Section 11</span>
              </label>
            )}
          </div>

          <button
            type="button"
            onClick={handleGenerateAndDownload}
            disabled={generating}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#0E3A8A] hover:bg-[#0B2E6E] disabled:opacity-60 text-xs font-semibold text-white transition-colors whitespace-nowrap shadow-xs"
          >
            <FileDown className="h-4 w-4" aria-hidden="true" />
            {generating ? 'Compiling PDF...' : 'Download PDF Report'}
          </button>
        </div>
      </div>
    </div>
  );
}
