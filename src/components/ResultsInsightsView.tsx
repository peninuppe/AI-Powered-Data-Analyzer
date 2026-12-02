import { ArrowRight } from 'lucide-react';
import type { FullAnalysisReport } from '../engine/types';
import type { NavSectionId } from './Sidebar';

interface ResultsInsightsViewProps {
  report: FullAnalysisReport;
  onNavigate: (section: NavSectionId) => void;
}

export function ResultsInsightsView({ report, onNavigate }: ResultsInsightsViewProps) {
  const topAccents = [
    'border-t-2 border-t-blue-600',
    'border-t-2 border-t-teal-500',
    'border-t-2 border-t-indigo-500',
    'border-t-2 border-t-sky-500',
    'border-t-2 border-t-amber-500',
  ];

  return (
    <div className="space-y-8">
      <div className="rounded-xl border border-sky-200/90 bg-gradient-to-r from-[#EAF3FF] via-[#F2F9FF] to-white p-6 flex flex-col md:flex-row md:items-end justify-between gap-4 shadow-xs">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-sky-800/80">
            <span className="font-semibold text-blue-700">Evidence-Grounded Interpretation</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{report.structuredFindings.length} major analyses documented</span>
          </div>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-[#0C244A]">Results &amp; Insights</h1>
          <p className="mt-1 text-sm text-slate-600 max-w-3xl">
            Every analytical finding below is structured into 8 standard components and strictly grounded in actual
            calculated figures and formal hypothesis tests.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('report')}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gradient-to-r from-blue-600 to-sky-600 hover:from-blue-700 hover:to-sky-700 shadow-xs text-xs font-semibold text-white transition-all whitespace-nowrap shrink-0"
        >
          Export All to PDF
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Structured 8-Part Finding Cards */}
      <div className="space-y-6">
        {report.structuredFindings.map((finding, idx) => (
          <article
            key={finding.id}
            className={`p-6 rounded-xl border border-sky-200/80 ${topAccents[idx % topAccents.length]} bg-white space-y-5 shadow-[0_1px_2px_rgba(14,116,204,0.05)]`}
          >
            <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 pb-3 border-b border-sky-100">
              <h2 className="text-lg font-semibold text-[#0C244A]">
                <span className="font-mono text-sky-600 mr-1.5">{String(idx + 1).padStart(2, '0')}.</span>
                {finding.analysisName}
              </h2>
              {finding.visualizationId && (
                <button
                  type="button"
                  onClick={() => onNavigate('visualizations')}
                  className="text-xs font-semibold text-blue-700 hover:text-sky-700 whitespace-nowrap"
                >
                  Inspect Linked Chart
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
              <div>
                <h3 className="font-semibold text-[#0C244A]">Objective</h3>
                <p className="mt-1 text-slate-600 leading-relaxed">{finding.objective}</p>
              </div>
              <div>
                <h3 className="font-semibold text-[#0C244A]">Methodology</h3>
                <p className="mt-1 text-slate-600 leading-relaxed">{finding.methodology}</p>
              </div>
            </div>

            <div className="text-xs">
              <h3 className="font-semibold text-[#0C244A]">Calculation / Processing Performed</h3>
              <p className="mt-1 font-mono text-[#0F2A56] bg-sky-50/70 px-3 py-2 rounded-lg border border-sky-200/70">
                {finding.calculationPerformed}
              </p>
            </div>

            {/* Numerical Results Table */}
            <div className="text-xs">
              <h3 className="font-semibold text-[#0C244A] mb-2">Numerical Results</h3>
              <div className="rounded-lg border border-sky-200/80 overflow-hidden">
                <table className="w-full text-left border-collapse">
                  <tbody className="divide-y divide-sky-100">
                    {finding.numericalResults.map((nr) => (
                      <tr key={nr.label} className="hover:bg-sky-50/50">
                        <td className="px-3.5 py-2 font-medium text-[#0C244A] w-2/5">{nr.label}</td>
                        <td className="px-3.5 py-2 font-mono text-blue-900 tabular-nums">{nr.value}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2 border-t border-sky-100 text-xs">
              <div>
                <h3 className="font-semibold text-[#0C244A]">Visualization Summary</h3>
                <p className="mt-1 text-slate-600 leading-relaxed">{finding.visualizationSummary}</p>
              </div>
              <div>
                <h3 className="font-semibold text-teal-800">Data-Grounded Interpretation</h3>
                <p className="mt-1 text-[#0C244A] leading-relaxed font-medium">{finding.interpretation}</p>
              </div>
            </div>

            <div className="text-xs pt-2 border-t border-sky-100">
              <h3 className="font-semibold text-[#0C244A]">Important Observations</h3>
              <ul className="mt-1.5 space-y-1 text-slate-600 list-disc pl-4 marker:text-sky-500">
                {finding.observations.map((obs, i) => (
                  <li key={i} className="leading-relaxed">
                    {obs}
                  </li>
                ))}
              </ul>
            </div>
          </article>
        ))}
      </div>

      {/* Executive Conclusion */}
      <section className="p-6 rounded-xl border border-sky-200/90 bg-gradient-to-r from-[#EAF3FF] via-[#F2F9FF] to-white shadow-xs">
        <h2 className="text-base font-semibold text-[#0C244A]">Final Conclusion</h2>
        <p className="mt-2 text-sm text-slate-700 leading-relaxed">{report.executiveConclusion}</p>
      </section>
    </div>
  );
}
