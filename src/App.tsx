import { useCallback, useEffect, useState } from 'react';
import { FileDown, Menu, Upload } from 'lucide-react';
import { executeReproducibleCleaning } from './engine/cleaningEngine';
import { parseCsvDataset } from './engine/csvParser';
import { SAMPLE_BUNDLES, type SampleBundle } from './engine/sampleBundles';
import type { AiDeepAuditResult, FullAnalysisReport, ReproducedCleaningResult } from './engine/types';
import { runFullWorkflowAnalysis } from './engine/workflowEngine';
import { safeParseJson } from './utils/jsonUtils';
import { generateAnalyticalPdfReport } from './utils/pdfReportGenerator';
import { DashboardView } from './components/DashboardView';
import { DataAnalysisView } from './components/DataAnalysisView';
import { DataCleaningView } from './components/DataCleaningView';
import { DatasetOverviewView } from './components/DatasetOverviewView';
import { DownloadReportView } from './components/DownloadReportView';
import { QuickNavModal } from './components/QuickNavModal';
import { ResultsInsightsView } from './components/ResultsInsightsView';
import { NAV_ITEMS, Sidebar, type NavSectionId } from './components/Sidebar';
import {
  UploadFilesView,
  type UploadedFileSlot,
  type UploadedWorkspaceFiles,
} from './components/UploadFilesView';
import { VisualizationsView } from './components/VisualizationsView';
import { useQuickNavShortcut } from './hooks/useQuickNavShortcut';

export default function App() {
  const [activeSection, setActiveSection] = useState<NavSectionId>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [quickNavOpen, setQuickNavOpen] = useState(false);

  const toggleQuickNav = useCallback(() => {
    setQuickNavOpen((prev) => !prev);
  }, []);

  const closeQuickNav = useCallback(() => {
    setQuickNavOpen(false);
  }, []);

  useQuickNavShortcut({
    isOpen: quickNavOpen,
    onToggle: toggleQuickNav,
    onClose: closeQuickNav,
  });

  const [files, setFiles] = useState<UploadedWorkspaceFiles>({
    source: null,
    raw: null,
    cleaned: null,
  });

  const [report, setReport] = useState<FullAnalysisReport | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const [aiAudit, setAiAudit] = useState<AiDeepAuditResult | null>(null);
  const [aiAuditLoading, setAiAuditLoading] = useState(false);
  const [aiAuditError, setAiAuditError] = useState<string | null>(null);
  const [lastPdfExport, setLastPdfExport] = useState<{ fileName: string; pageCount: number } | null>(null);

  const executeAnalysis = useCallback(
    async (targetFiles: UploadedWorkspaceFiles, navigateTo: NavSectionId = 'dashboard') => {
      if (!targetFiles.source || !targetFiles.raw || !targetFiles.cleaned) return;
      setIsAnalyzing(true);
      setServerError(null);
      setAiAudit(null);
      setAiAuditError(null);
      setLastPdfExport(null);

      const runLocalAnalysis = () =>
        runFullWorkflowAnalysis({
          sourceCode: targetFiles.source!.content,
          sourceFileName: targetFiles.source!.fileName,
          rawCsv: targetFiles.raw!.content,
          rawFileName: targetFiles.raw!.fileName,
          cleanedCsv: targetFiles.cleaned!.content,
          cleanedFileName: targetFiles.cleaned!.fileName,
        });

      try {
        const res = await fetch('/api/analyze', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sourceCode: targetFiles.source.content,
            sourceFileName: targetFiles.source.fileName,
            rawCsv: targetFiles.raw.content,
            rawFileName: targetFiles.raw.fileName,
            cleanedCsv: targetFiles.cleaned.content,
            cleanedFileName: targetFiles.cleaned.fileName,
          }),
        });
        const rawBody = await res.text();
        const parsed = safeParseJson<FullAnalysisReport & { error?: string }>(rawBody);

        if (!parsed.ok) {
          // If the host returned HTML (e.g. static GitHub Pages / preview server), run the deterministic engine locally
          if (parsed.isHtml || res.status === 404 || res.status === 405) {
            const localReport = runLocalAnalysis();
            setReport(localReport);
            setActiveSection(navigateTo);
            return;
          }
          throw new Error(parsed.error);
        }

        if (!res.ok) {
          throw new Error(parsed.data.error || 'Failed to analyze uploaded files.');
        }
        setReport(parsed.data as FullAnalysisReport);
        setActiveSection(navigateTo);
      } catch (err) {
        // Fallback to local engine if network request to /api/analyze fails completely
        if (err instanceof TypeError) {
          try {
            const localReport = runLocalAnalysis();
            setReport(localReport);
            setActiveSection(navigateTo);
            return;
          } catch (localErr) {
            setServerError(
              localErr instanceof Error ? localErr.message : 'Failed to analyze uploaded files.'
            );
            return;
          }
        }
        setServerError(err instanceof Error ? err.message : 'Unexpected server error during analysis.');
      } finally {
        setIsAnalyzing(false);
      }
    },
    []
  );

  const handleLoadSampleBundle = useCallback(
    async (bundle: SampleBundle) => {
      const nextFiles: UploadedWorkspaceFiles = {
        source: {
          fileName: bundle.sourceFileName,
          content: bundle.sourceCode,
          sizeBytes: new Blob([bundle.sourceCode]).size,
        },
        raw: {
          fileName: bundle.rawFileName,
          content: bundle.rawCsv,
          sizeBytes: new Blob([bundle.rawCsv]).size,
        },
        cleaned: {
          fileName: bundle.cleanedFileName,
          content: bundle.cleanedCsv,
          sizeBytes: new Blob([bundle.cleanedCsv]).size,
        },
      };
      setFiles(nextFiles);
      await executeAnalysis(nextFiles, 'dashboard');
    },
    [executeAnalysis]
  );

  // Support ?autostart=1 to jump directly into a populated workspace
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1' && !report && !isAnalyzing) {
      void handleLoadSampleBundle(SAMPLE_BUNDLES[0]);
    }
  }, [handleLoadSampleBundle, isAnalyzing, report]);

  const handleUpdateFile = (slot: keyof UploadedWorkspaceFiles, file: UploadedFileSlot | null) => {
    setServerError(null);
    setFiles((prev) => ({ ...prev, [slot]: file }));
  };

  const handleRunReproducibleCleaning = async (
    targetCsv?: string,
    targetFileName?: string
  ): Promise<ReproducedCleaningResult> => {
    if (!files.source || !files.raw || !files.cleaned) {
      throw new Error('Upload source code, raw CSV, and cleaned CSV first.');
    }
    const runLocalRepro = (): ReproducedCleaningResult => {
      const baseReport = runFullWorkflowAnalysis({
        sourceCode: files.source!.content,
        sourceFileName: files.source!.fileName,
        rawCsv: files.raw!.content,
        rawFileName: files.raw!.fileName,
        cleanedCsv: files.cleaned!.content,
        cleanedFileName: files.cleaned!.fileName,
      });
      const resolvedTargetCsv = targetCsv ?? files.raw!.content;
      const resolvedTargetName = targetFileName ?? files.raw!.fileName;
      const targetParsed = parseCsvDataset(resolvedTargetCsv, resolvedTargetName);
      const isSameAsReference = resolvedTargetCsv.trim() === files.raw!.content.trim();
      return executeReproducibleCleaning(
        targetParsed,
        baseReport.cleaningComparison,
        baseReport.codeAnalysis,
        isSameAsReference ? baseReport.cleanedDataset : undefined
      );
    };

    try {
      const res = await fetch('/api/reproduce-cleaning', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetRawCsv: targetCsv ?? files.raw.content,
          targetFileName: targetFileName ?? files.raw.fileName,
          sourceCode: files.source.content,
          sourceFileName: files.source.fileName,
          referenceRawCsv: files.raw.content,
          referenceRawFileName: files.raw.fileName,
          referenceCleanedCsv: files.cleaned.content,
          referenceCleanedFileName: files.cleaned.fileName,
        }),
      });
      const rawBody = await res.text();
      const parsed = safeParseJson<ReproducedCleaningResult & { error?: string }>(rawBody);
      if (!parsed.ok) {
        if (parsed.isHtml || res.status === 404 || res.status === 405) {
          return runLocalRepro();
        }
        throw new Error(parsed.error);
      }
      if (!res.ok) {
        throw new Error(parsed.data.error || 'Failed to reproduce cleaning steps.');
      }
      return parsed.data as ReproducedCleaningResult;
    } catch (err) {
      if (err instanceof TypeError) {
        return runLocalRepro();
      }
      throw err;
    }
  };

  const handleRunAiAudit = async () => {
    if (!report || !files.source) return;
    setAiAuditLoading(true);
    setAiAuditError(null);
    try {
      const res = await fetch('/api/ai-inspect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceCode: files.source.content,
          sourceFileName: files.source.fileName,
          summaryContext: {
            rawRows: report.rawDataset.rowCount,
            rawColumns: report.rawDataset.columnCount,
            cleanedRows: report.cleanedDataset.rowCount,
            cleanedColumns: report.cleanedDataset.columnCount,
            missingResolved: report.cleaningComparison.missingCellsResolved,
            duplicatesRemoved: report.cleaningComparison.duplicatesRemoved,
            removedColumns: report.cleaningComparison.removedColumns,
            addedColumns: report.cleaningComparison.addedColumns,
            analysesExecuted: report.analysesExecuted,
            hypothesisTests: report.hypothesisTests.map((t) => ({
              title: t.title,
              pValue: t.pValue,
              significant: t.significant,
            })),
          },
        }),
      });
      const rawBody = await res.text();
      const parsed = safeParseJson<AiDeepAuditResult & { error?: string }>(rawBody);
      if (!parsed.ok) {
        throw new Error(
          parsed.isHtml
            ? 'AI Deep Code Audit requires the Node.js backend server with GEMINI_API_KEY configured.'
            : parsed.error
        );
      }
      if (!res.ok) {
        throw new Error(parsed.data.error || 'AI Deep Code Audit request failed.');
      }
      setAiAudit(parsed.data as AiDeepAuditResult);
    } catch (err) {
      setAiAuditError(err instanceof Error ? err.message : 'Unable to complete AI Deep Code Audit.');
    } finally {
      setAiAuditLoading(false);
    }
  };

  const handleQuickDownloadPdf = () => {
    if (!report) {
      setActiveSection('upload');
      return;
    }
    const { blob, fileName, pageCount } = generateAnalyticalPdfReport(report, aiAudit);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setLastPdfExport({ fileName, pageCount });
  };

  const activeNavLabel = NAV_ITEMS.find((n) => n.id === activeSection)?.label ?? 'Dashboard';

  return (
    <div className="min-h-screen flex bg-[#F4F8FF] text-slate-900">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        hasReport={Boolean(report)}
        activeFiles={report ? report.files : null}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onOpenQuickNav={() => setQuickNavOpen(true)}
      />

      <QuickNavModal
        isOpen={quickNavOpen}
        activeSection={activeSection}
        hasReport={Boolean(report)}
        onSelectSection={setActiveSection}
        onClose={closeQuickNav}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar (SaaS Dashboard Contract: Breadcrumb Left, 1-2 Actions Right) */}
        <header className="sticky top-0 z-30 h-14 px-4 sm:px-6 lg:px-8 border-b border-sky-200/80 bg-white/95 backdrop-blur-xs flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-1.5 -ml-1.5 rounded-md text-blue-800 hover:text-blue-950 hover:bg-sky-50"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-sky-700/80 font-medium whitespace-nowrap hidden sm:inline">Workspace</span>
              <span className="text-sky-300 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-[#0C244A] truncate">{activeNavLabel}</span>
            </nav>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setActiveSection('upload')}
              className={`${report ? 'hidden sm:inline-flex' : 'inline-flex'} items-center gap-1.5 px-3 py-1.5 rounded-lg border border-sky-200 bg-sky-50/70 hover:bg-sky-100/80 text-xs font-semibold text-blue-900 transition-colors whitespace-nowrap shrink-0`}
            >
              <Upload className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
              Upload Files
            </button>
            {report && (
              <button
                type="button"
                onClick={handleQuickDownloadPdf}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-blue-600 to-sky-600 hover:from-blue-700 hover:to-sky-700 shadow-xs text-xs font-semibold text-white transition-all whitespace-nowrap shrink-0"
              >
                <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                Download PDF
              </button>
            )}
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-7 max-w-6xl w-full mx-auto">
          {activeSection === 'dashboard' && (
            <DashboardView
              report={report}
              onNavigate={setActiveSection}
              onLoadSampleBundle={handleLoadSampleBundle}
              onDownloadPdf={handleQuickDownloadPdf}
              lastPdfExport={lastPdfExport}
              isAnalyzing={isAnalyzing}
            />
          )}

          {activeSection === 'upload' && (
            <UploadFilesView
              files={files}
              onUpdateFile={handleUpdateFile}
              onLoadSampleBundle={handleLoadSampleBundle}
              onRunAnalysis={() => executeAnalysis(files, 'dashboard')}
              isAnalyzing={isAnalyzing}
              serverError={serverError}
            />
          )}

          {activeSection === 'overview' && report && (
            <DatasetOverviewView
              report={report}
              aiAudit={aiAudit}
              aiAuditLoading={aiAuditLoading}
              aiAuditError={aiAuditError}
              onRunAiAudit={handleRunAiAudit}
            />
          )}

          {activeSection === 'cleaning' && report && (
            <DataCleaningView
              report={report}
              onRunReproducibleCleaning={handleRunReproducibleCleaning}
            />
          )}

          {activeSection === 'analysis' && report && <DataAnalysisView report={report} />}

          {activeSection === 'visualizations' && report && (
            <VisualizationsView
              report={report}
              onDownloadPdf={handleQuickDownloadPdf}
              lastPdfExport={lastPdfExport}
            />
          )}

          {activeSection === 'insights' && report && (
            <ResultsInsightsView report={report} onNavigate={setActiveSection} />
          )}

          {activeSection === 'report' && report && (
            <DownloadReportView report={report} aiAudit={aiAudit} />
          )}
        </main>
      </div>
    </div>
  );
}
