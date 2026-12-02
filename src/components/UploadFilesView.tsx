import { useState, type ChangeEvent } from 'react';
import { AlertCircle, CheckCircle2, FileCode2, FileSpreadsheet, Play, RefreshCw, Upload } from 'lucide-react';
import { parseCsvDataset, validateCsvContent } from '../engine/csvParser';
import { validateSourceCodeFile } from '../engine/codeAnalyzer';
import { SAMPLE_BUNDLES, type SampleBundle } from '../engine/sampleBundles';
import type { ParsedDataset } from '../engine/types';

export interface UploadedFileSlot {
  fileName: string;
  content: string;
  sizeBytes: number;
}

export interface UploadedWorkspaceFiles {
  source: UploadedFileSlot | null;
  raw: UploadedFileSlot | null;
  cleaned: UploadedFileSlot | null;
}

interface UploadFilesViewProps {
  files: UploadedWorkspaceFiles;
  onUpdateFile: (slot: keyof UploadedWorkspaceFiles, file: UploadedFileSlot | null) => void;
  onLoadSampleBundle: (bundle: SampleBundle) => void;
  onRunAnalysis: () => void;
  isAnalyzing: boolean;
  serverError: string | null;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function UploadFilesView({
  files,
  onUpdateFile,
  onLoadSampleBundle,
  onRunAnalysis,
  isAnalyzing,
  serverError,
}: UploadFilesViewProps) {
  const [slotErrors, setSlotErrors] = useState<Partial<Record<keyof UploadedWorkspaceFiles, string>>>({});
  const [validationBanner, setValidationBanner] = useState<string | null>(null);
  const [previewTab, setPreviewTab] = useState<'raw' | 'cleaned' | 'source'>('raw');

  const handleFileChange = async (
    slot: keyof UploadedWorkspaceFiles,
    e: ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setValidationBanner(null);

    if (file.size > 18 * 1024 * 1024) {
      setSlotErrors((prev) => ({
        ...prev,
        [slot]: `"${file.name}" exceeds the 18 MB interactive browser/server processing limit.`,
      }));
      return;
    }

    const text = await file.text();

    if (slot === 'source') {
      const check = validateSourceCodeFile(text, file.name);
      if (!check.valid) {
        setSlotErrors((prev) => ({ ...prev, source: check.error }));
        return;
      }
    } else {
      if (!file.name.toLowerCase().endsWith('.csv')) {
        setSlotErrors((prev) => ({
          ...prev,
          [slot]: `"${file.name}" is not a .csv file. Upload a valid CSV dataset.`,
        }));
        return;
      }
      const check = validateCsvContent(text, file.name);
      if (!check.valid) {
        setSlotErrors((prev) => ({ ...prev, [slot]: check.error }));
        return;
      }
    }

    setSlotErrors((prev) => ({ ...prev, [slot]: undefined }));
    onUpdateFile(slot, {
      fileName: file.name,
      content: text,
      sizeBytes: file.size,
    });
  };

  const handleRunClick = () => {
    const missing: string[] = [];
    if (!files.source) missing.push('Source Code File');
    if (!files.raw) missing.push('Raw Dataset (CSV)');
    if (!files.cleaned) missing.push('Cleaned Dataset (CSV)');

    if (missing.length > 0) {
      setValidationBanner(`All three required files must be uploaded before running analysis. Missing: ${missing.join(', ')}.`);
      return;
    }
    setValidationBanner(null);
    onRunAnalysis();
  };

  let rawPreview: ParsedDataset | null = null;
  let cleanedPreview: ParsedDataset | null = null;
  try {
    if (files.raw) rawPreview = parseCsvDataset(files.raw.content, files.raw.fileName);
  } catch {
    rawPreview = null;
  }
  try {
    if (files.cleaned) cleanedPreview = parseCsvDataset(files.cleaned.content, files.cleaned.fileName);
  } catch {
    cleanedPreview = null;
  }

  const allReady = Boolean(files.source && files.raw && files.cleaned);

  return (
    <div className="space-y-8">
      <div className="rounded-xl border border-sky-200/90 bg-gradient-to-r from-[#EAF3FF] via-[#F2F9FF] to-white p-6 flex flex-col md:flex-row md:items-end justify-between gap-4 shadow-xs">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0C244A]">Upload Analytical Files</h1>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">
            Provide your source code script alongside both the raw and cleaned CSV datasets. Customer Feedback Analyzer
            inspects your code, reconciles all cleaning steps empirically, and executes every matched statistical
            procedure dynamically.
          </p>
        </div>
        <button
          type="button"
          onClick={handleRunClick}
          disabled={isAnalyzing}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-sky-600 hover:from-blue-700 hover:to-sky-700 disabled:opacity-60 shadow-xs transition-all whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600"
        >
          {isAnalyzing ? (
            <>
              <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />
              Analyzing Workflow...
            </>
          ) : (
            <>
              <Play className="h-4 w-4" aria-hidden="true" />
              Reconstruct &amp; Analyze Workflow
            </>
          )}
        </button>
      </div>

      {(validationBanner || serverError) && (
        <div
          role="alert"
          className="flex items-start gap-3 p-4 rounded-xl border border-rose-200 bg-rose-50 text-sm text-rose-800"
        >
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0 text-rose-600" aria-hidden="true" />
          <div>
            <p className="font-semibold">Validation Error</p>
            <p className="mt-0.5">{validationBanner || serverError}</p>
          </div>
        </div>
      )}

      {/* 3 Required File Upload Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {(
          [
            {
              slot: 'source' as const,
              step: '01',
              title: 'Source Code File',
              accept: '.py,.ipynb,.r,.rmd,.js,.ts,.sql,.txt',
              hint: 'Python (.py), Jupyter (.ipynb), R (.R), JS/TS, or SQL script containing cleaning and analysis code.',
              icon: FileCode2,
              accentTop: 'border-t-2 border-t-blue-600',
              iconTint: 'text-blue-600',
            },
            {
              slot: 'raw' as const,
              step: '02',
              title: 'Raw Dataset (CSV)',
              accept: '.csv',
              hint: 'Original unprocessed CSV dataset before deduplication, imputation, or formatting fixes.',
              icon: FileSpreadsheet,
              accentTop: 'border-t-2 border-t-sky-500',
              iconTint: 'text-sky-600',
            },
            {
              slot: 'cleaned' as const,
              step: '03',
              title: 'Cleaned Dataset (CSV)',
              accept: '.csv',
              hint: 'Processed CSV produced by applying your source code cleaning and preprocessing steps.',
              icon: FileSpreadsheet,
              accentTop: 'border-t-2 border-t-teal-500',
              iconTint: 'text-teal-600',
            },
          ]
        ).map(({ slot, step, title, accept, hint, icon: Icon, accentTop, iconTint }) => {
          const uploaded = files[slot];
          const err = slotErrors[slot];
          const inputId = `file-input-${slot}`;

          return (
            <div
              key={slot}
              className={`flex flex-col justify-between p-5 rounded-xl border bg-white shadow-[0_1px_2px_rgba(14,116,204,0.05)] transition-colors ${accentTop} ${
                err
                  ? 'border-rose-300'
                  : uploaded
                    ? 'border-teal-300'
                    : 'border-sky-200/80'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                  <span className="font-mono font-semibold text-blue-800">{step}. Required Input</span>
                  {uploaded ? (
                    <span className="inline-flex items-center gap-1 font-medium text-teal-700">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Ready
                    </span>
                  ) : (
                    <span className="text-slate-400">Pending</span>
                  )}
                </div>
                <div className="mt-2.5 flex items-center gap-2.5">
                  <Icon className={`h-5 w-5 ${iconTint} shrink-0`} aria-hidden="true" />
                  <h2 className="text-base font-semibold text-[#0C244A]">{title}</h2>
                </div>
                <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">{hint}</p>

                {uploaded && (
                  <div className="mt-4 pt-3 border-t border-sky-100 text-xs space-y-1">
                    <p className="font-mono font-medium text-[#0C244A] truncate" title={uploaded.fileName}>
                      {uploaded.fileName}
                    </p>
                    <p className="text-slate-500 tabular-nums">
                      {formatBytes(uploaded.sizeBytes)}
                      {slot === 'raw' && rawPreview && (
                        <> · {rawPreview.rowCount.toLocaleString()} rows · {rawPreview.columnCount} cols</>
                      )}
                      {slot === 'cleaned' && cleanedPreview && (
                        <> · {cleanedPreview.rowCount.toLocaleString()} rows · {cleanedPreview.columnCount} cols</>
                      )}
                      {slot === 'source' && (
                        <> · {uploaded.content.split(/\r?\n/).length} lines</>
                      )}
                    </p>
                  </div>
                )}

                {err && (
                  <p role="alert" className="mt-3 text-xs text-rose-700 font-medium">
                    {err}
                  </p>
                )}
              </div>

              <div className="mt-5 flex items-center gap-2">
                <label
                  htmlFor={inputId}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg border border-sky-200 bg-sky-50/70 hover:bg-sky-100/80 text-xs font-semibold text-blue-900 cursor-pointer transition-colors whitespace-nowrap"
                >
                  <Upload className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
                  {uploaded ? `Replace ${title}` : `Select ${title}`}
                </label>
                <input
                  id={inputId}
                  type="file"
                  accept={accept}
                  onChange={(e) => handleFileChange(slot, e)}
                  className="sr-only"
                />
                {uploaded && (
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateFile(slot, null);
                      setSlotErrors((prev) => ({ ...prev, [slot]: undefined }));
                    }}
                    aria-label={`Remove ${title}`}
                    className="px-3 py-2 rounded-lg text-xs font-medium text-slate-600 hover:text-rose-700 hover:bg-rose-50 transition-colors whitespace-nowrap"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Built-In Verified Sample Bundles */}
      <section className="pt-2">
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base font-semibold text-[#0C244A]">Verified Sample Analysis Bundles</h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Load a complete Python + Raw CSV + Cleaned CSV workspace in one click to inspect how Customer Feedback Analyzer reconstructs different methodologies.
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
                <h3 className="mt-1.5 text-sm font-semibold text-[#0C244A]">{bundle.name}</h3>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">{bundle.description}</p>
              </div>
              <div className="mt-4 flex items-center justify-between gap-3 pt-3 border-t border-sky-100">
                <span className="font-mono text-[11px] text-sky-800/75 truncate">
                  {bundle.rawFileName} → {bundle.cleanedFileName}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSlotErrors({});
                    setValidationBanner(null);
                    onLoadSampleBundle(bundle);
                  }}
                  disabled={isAnalyzing}
                  className="px-3.5 py-1.5 rounded-lg border border-sky-200 bg-white hover:bg-sky-50 text-xs font-semibold text-blue-800 transition-colors whitespace-nowrap shrink-0"
                >
                  Load &amp; Analyze
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Live Preview of Uploaded Files */}
      {(files.raw || files.cleaned || files.source) && (
        <section className="pt-2 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#0C244A]">Uploaded File Preview</h2>
              <p className="text-xs text-slate-600">
                Inspect the first 8 rows of your uploaded CSV datasets or review the uploaded source code.
              </p>
            </div>
            <div className="inline-flex items-center gap-1 p-1 bg-sky-100/80 border border-sky-200/70 rounded-lg self-start">
              {(
                [
                  { id: 'raw', label: 'Raw CSV', ready: Boolean(rawPreview) },
                  { id: 'cleaned', label: 'Cleaned CSV', ready: Boolean(cleanedPreview) },
                  { id: 'source', label: 'Source Code', ready: Boolean(files.source) },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setPreviewTab(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    previewTab === tab.id
                      ? 'bg-white text-blue-800 font-semibold shadow-xs'
                      : 'text-blue-900/70 hover:text-blue-950'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {previewTab === 'raw' && rawPreview && (
            <DatasetPreviewTable dataset={rawPreview} />
          )}
          {previewTab === 'cleaned' && cleanedPreview && (
            <DatasetPreviewTable dataset={cleanedPreview} />
          )}
          {previewTab === 'source' && files.source && (
            <div className="rounded-xl border border-blue-900/40 bg-[#0B1E3D] text-sky-50 overflow-hidden shadow-xs">
              <div className="px-4 py-2.5 border-b border-sky-400/20 flex items-center justify-between text-xs text-sky-300">
                <span className="font-mono">{files.source.fileName}</span>
                <span className="font-mono tabular-nums">
                  {files.source.content.split(/\r?\n/).length} lines
                </span>
              </div>
              <pre className="p-4 text-xs font-mono leading-relaxed overflow-x-auto max-h-80">
                {files.source.content}
              </pre>
            </div>
          )}

          {((previewTab === 'raw' && !rawPreview) ||
            (previewTab === 'cleaned' && !cleanedPreview) ||
            (previewTab === 'source' && !files.source)) && (
            <div className="p-6 rounded-xl border border-dashed border-sky-300 bg-white text-center text-sm text-slate-500">
              No file uploaded in this slot yet.
            </div>
          )}

          {allReady && (
            <div className="flex items-center justify-end">
              <button
                type="button"
                onClick={handleRunClick}
                disabled={isAnalyzing}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-sky-600 hover:from-blue-700 hover:to-sky-700 shadow-xs transition-all whitespace-nowrap"
              >
                <Play className="h-4 w-4" aria-hidden="true" />
                Run Full Workflow Analysis
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function DatasetPreviewTable({ dataset }: { dataset: ParsedDataset }) {
  const previewRows = dataset.rows.slice(0, 8);
  return (
    <div className="rounded-xl border border-sky-200/80 bg-white overflow-hidden shadow-[0_1px_2px_rgba(14,116,204,0.05)]">
      <div className="px-4 py-2.5 bg-sky-50/80 border-b border-sky-200/80 flex flex-wrap items-center justify-between gap-2 text-xs text-blue-900/80">
        <span className="font-mono font-semibold text-[#0C244A]">{dataset.fileName}</span>
        <span className="tabular-nums">
          Showing {previewRows.length} of {dataset.rowCount.toLocaleString()} rows · {dataset.columnCount} columns ·{' '}
          {dataset.totalMissingCells} missing cells · {dataset.duplicateRowCount} duplicates
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs text-left border-collapse">
          <thead>
            <tr className="border-b border-sky-200/70 bg-sky-50/40">
              {dataset.headers.map((h) => (
                <th key={h} className="px-3 py-2 font-semibold text-[#0F2A56] whitespace-nowrap">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-sky-100">
            {previewRows.map((row, idx) => (
              <tr key={idx} className="hover:bg-sky-50/50">
                {dataset.headers.map((h) => {
                  const val = row[h];
                  const isEmpty = !val || !val.trim();
                  return (
                    <td
                      key={h}
                      className={`px-3 py-2 font-mono whitespace-nowrap ${
                        isEmpty ? 'text-amber-700 bg-amber-50/70 italic' : 'text-slate-700'
                      }`}
                    >
                      {isEmpty ? 'missing' : val}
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
