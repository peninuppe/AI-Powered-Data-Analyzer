import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { formatPValue } from '../engine/statsEngine';
import type { AiDeepAuditResult, FullAnalysisReport } from '../engine/types';
import { renderReportChartsToImages } from './pdfChartRenderer';

interface PdfContext {
  doc: jsPDF;
  y: number;
  pageWidth: number;
  pageHeight: number;
  margin: number;
  contentWidth: number;
}

function ensureSpace(ctx: PdfContext, neededHeight: number) {
  if (ctx.y + neededHeight > ctx.pageHeight - 24) {
    ctx.doc.addPage();
    ctx.y = 24;
  }
}

function addSectionHeading(ctx: PdfContext, numberLabel: string, title: string) {
  ensureSpace(ctx, 18);
  ctx.doc.setFont('helvetica', 'bold');
  ctx.doc.setFontSize(13);
  ctx.doc.setTextColor(15, 23, 42);
  ctx.doc.text(`${numberLabel}. ${title}`, ctx.margin, ctx.y);
  ctx.y += 2.5;
  ctx.doc.setDrawColor(226, 232, 240);
  ctx.doc.setLineWidth(0.4);
  ctx.doc.line(ctx.margin, ctx.y, ctx.pageWidth - ctx.margin, ctx.y);
  ctx.y += 6;
}

function addParagraph(ctx: PdfContext, text: string, fontSize = 9.5, color: [number, number, number] = [51, 65, 85]) {
  ctx.doc.setFont('helvetica', 'normal');
  ctx.doc.setFontSize(fontSize);
  ctx.doc.setTextColor(color[0], color[1], color[2]);
  const lines = ctx.doc.splitTextToSize(text, ctx.contentWidth) as string[];
  const lineH = fontSize * 0.48;
  ensureSpace(ctx, lines.length * lineH + 4);
  ctx.doc.text(lines, ctx.margin, ctx.y);
  ctx.y += lines.length * lineH + 4;
}

function addBulletList(ctx: PdfContext, items: string[]) {
  ctx.doc.setFont('helvetica', 'normal');
  ctx.doc.setFontSize(9.2);
  ctx.doc.setTextColor(51, 65, 85);
  for (const item of items) {
    const lines = ctx.doc.splitTextToSize(`•  ${item}`, ctx.contentWidth - 4) as string[];
    const h = lines.length * 4.4 + 1.5;
    ensureSpace(ctx, h);
    ctx.doc.text(lines, ctx.margin + 2, ctx.y);
    ctx.y += h;
  }
  ctx.y += 2;
}

function runTable(
  ctx: PdfContext,
  head: string[],
  body: Array<Array<string | number>>,
  columnStyles?: Record<number, { halign?: 'left' | 'right' | 'center'; cellWidth?: number }>
) {
  ensureSpace(ctx, 26);
  autoTable(ctx.doc, {
    startY: ctx.y,
    margin: { left: ctx.margin, right: ctx.margin },
    head: [head],
    body,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.2,
      cellPadding: 2.6,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [248, 250, 252],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      lineColor: [203, 213, 225],
    },
    alternateRowStyles: {
      fillColor: [252, 253, 254],
    },
    columnStyles,
  });
  const lastTable = (ctx.doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable;
  ctx.y = (lastTable?.finalY ?? ctx.y) + 8;
}

export function generateAnalyticalPdfReport(
  report: FullAnalysisReport,
  aiAudit?: AiDeepAuditResult | null
): { blob: Blob; fileName: string; pageCount: number } {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 16;
  const contentWidth = pageWidth - margin * 2;
  const ctx: PdfContext = { doc, y: 20, pageWidth, pageHeight, margin, contentWidth };

  // --- 1. REPORT TITLE HEADER ---
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 42, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(19);
  doc.setTextColor(255, 255, 255);
  doc.text(report.projectTitle, margin, 19);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(203, 213, 225);
  doc.text(
    `Source: ${report.files.sourceFileName}  |  Raw: ${report.files.rawFileName}  |  Cleaned: ${report.files.cleanedFileName}`,
    margin,
    27
  );
  doc.text(
    `Generated: ${new Date(report.generatedAt).toLocaleString()}  |  Language: ${report.codeAnalysis.language}`,
    margin,
    34
  );
  ctx.y = 52;

  // --- 2. DATASET OVERVIEW ---
  addSectionHeading(ctx, '1', 'Dataset Overview');
  addParagraph(
    ctx,
    `This report documents the reconstructed data preparation and statistical analysis pipeline derived from "${report.files.sourceFileName}". The raw dataset ("${report.files.rawFileName}") contained ${report.rawDataset.rowCount.toLocaleString()} records across ${report.rawDataset.columnCount} columns, and the cleaned dataset ("${report.files.cleanedFileName}") contains ${report.cleanedDataset.rowCount.toLocaleString()} records across ${report.cleanedDataset.columnCount} columns.`
  );
  runTable(
    ctx,
    ['Metric', 'Raw Dataset', 'Cleaned Dataset', 'Change'],
    [
      [
        'Row Count',
        report.cleaningComparison.originalRows.toLocaleString(),
        report.cleaningComparison.finalRows.toLocaleString(),
        `${report.cleaningComparison.rowsDelta >= 0 ? '+' : ''}${report.cleaningComparison.rowsDelta}`,
      ],
      [
        'Column Count',
        String(report.cleaningComparison.originalColumns),
        String(report.cleaningComparison.finalColumns),
        `${report.cleaningComparison.columnsDelta >= 0 ? '+' : ''}${report.cleaningComparison.columnsDelta}`,
      ],
      [
        'Missing Cells',
        String(report.cleaningComparison.rawMissingCells),
        String(report.cleaningComparison.cleanedMissingCells),
        `-${report.cleaningComparison.missingCellsResolved}`,
      ],
      [
        'Duplicate Rows',
        String(report.cleaningComparison.rawDuplicates),
        String(report.cleaningComparison.cleanedDuplicates),
        `-${report.cleaningComparison.duplicatesRemoved}`,
      ],
      [
        'Missing Cell Rate',
        `${report.rawDataset.missingRate.toFixed(2)}%`,
        `${report.cleanedDataset.missingRate.toFixed(2)}%`,
        `${(report.cleanedDataset.missingRate - report.rawDataset.missingRate).toFixed(2)}%`,
      ],
    ],
    { 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right' } }
  );

  // --- 3. RAW DATASET INFORMATION ---
  addSectionHeading(ctx, '2', 'Raw Dataset Information & Quality Diagnostics');
  addParagraph(
    ctx,
    `Automated inspection of "${report.files.rawFileName}" identified ${report.rawDataset.qualityIssues.length} data quality signal${report.rawDataset.qualityIssues.length === 1 ? '' : 's'} prior to cleaning:`
  );
  if (report.rawDataset.qualityIssues.length > 0) {
    addBulletList(ctx, report.rawDataset.qualityIssues.slice(0, 10));
  } else {
    addParagraph(ctx, 'No structural missingness, duplicate rows, or formatting defects were detected in the raw CSV.');
  }

  // --- 4. DATA CLEANING METHODOLOGY ---
  addSectionHeading(ctx, '3', 'Data Cleaning Methodology');
  addParagraph(
    ctx,
    `Static inspection of "${report.files.sourceFileName}" (${report.codeAnalysis.language}, ${report.codeAnalysis.lineCount} lines; libraries: ${report.codeAnalysis.libraries.join(', ') || 'standard'}) combined with empirical comparison identified the following cleaning steps:`
  );
  runTable(
    ctx,
    ['Cleaning Step', 'Category', 'Evidence Basis', 'Observed Detail'],
    report.cleaningComparison.identifiedSteps.map((s) => [
      s.step,
      s.category,
      s.sourceSupport === 'code-and-data'
        ? 'Code + Data'
        : s.sourceSupport === 'data-observed'
          ? 'Data Observed'
          : 'Code Declared',
      s.detail,
    ])
  );

  // --- 5. BEFORE-AND-AFTER COMPARISON ---
  addSectionHeading(ctx, '4', 'Before-and-After Column Comparison');
  runTable(
    ctx,
    ['Column', 'Status', 'Type Change', 'Missing (Raw -> Clean)', 'Notes'],
    report.cleaningComparison.columnDiffs.map((d) => [
      d.column,
      d.status.toUpperCase(),
      d.rawType && d.cleanedType
        ? d.rawType === d.cleanedType
          ? d.cleanedType
          : `${d.rawType} -> ${d.cleanedType}`
        : d.cleanedType ?? d.rawType ?? '-',
      `${d.rawMissing} -> ${d.cleanedMissing}`,
      d.notes.join(' '),
    ])
  );

  // --- 6. PREPROCESSING PROCEDURES ---
  addSectionHeading(ctx, '5', 'Preprocessing & Feature Engineering Procedures');
  const prepLines = [
    ...report.codeAnalysis.preprocessingOperations.map(
      (op) => `${op.label} (lines ${op.lineNumbers.join(', ')}): ${op.technique}`
    ),
    ...(report.cleaningComparison.addedColumns.length > 0
      ? [`Derived columns created in cleaned dataset: ${report.cleaningComparison.addedColumns.join(', ')}.`]
      : []),
    ...(report.cleaningComparison.dtypeChanges.length > 0
      ? [
          `Verified type conversions: ${report.cleaningComparison.dtypeChanges
            .map((d) => `${d.column} (${d.from} -> ${d.to})`)
            .join(', ')}.`,
        ]
      : []),
  ];
  if (prepLines.length > 0) {
    addBulletList(ctx, prepLines);
  } else {
    addParagraph(ctx, 'No separate feature engineering or scaling transformations were detected beyond schema cleaning.');
  }

  // --- 7. ANALYTICAL METHODOLOGY ---
  addSectionHeading(ctx, '6', 'Analytical Methodology & Execution Sequence');
  addParagraph(
    ctx,
    `Analyses executed dynamically on "${report.files.cleanedFileName}" matching the uploaded source code: ${report.analysesExecuted.join(', ')}.`
  );
  if (report.codeAnalysis.executionSequence.length > 0) {
    addBulletList(ctx, report.codeAnalysis.executionSequence.slice(0, 12));
  }

  // --- 8. STATISTICAL RESULTS ---
  addSectionHeading(ctx, '7', 'Statistical Results');
  if (report.descriptiveStats.length > 0) {
    runTable(
      ctx,
      ['Variable', 'n', 'Mean', 'Median', 'SD', 'Min', 'Q1', 'Q3', 'Max'],
      report.descriptiveStats.map((r) => [
        r.column,
        String(r.count),
        r.mean.toFixed(2),
        r.median.toFixed(2),
        r.stdDev.toFixed(2),
        r.min.toFixed(2),
        r.q1.toFixed(2),
        r.q3.toFixed(2),
        r.max.toFixed(2),
      ]),
      {
        1: { halign: 'right' },
        2: { halign: 'right' },
        3: { halign: 'right' },
        4: { halign: 'right' },
        5: { halign: 'right' },
        6: { halign: 'right' },
        7: { halign: 'right' },
        8: { halign: 'right' },
      }
    );
  }

  if (report.groupByAnalyses.length > 0) {
    const primary = report.groupByAnalyses[0];
    addParagraph(
      ctx,
      `Group-Wise Aggregation: "${primary.metricColumn}" segmented by "${primary.groupColumn}"`,
      10,
      [15, 23, 42]
    );
    runTable(
      ctx,
      [primary.groupColumn, 'Count', 'Mean', 'Median', 'SD', 'Min', 'Max'],
      primary.groups.map((g) => [
        g.group,
        String(g.count),
        g.mean.toFixed(2),
        g.median.toFixed(2),
        g.stdDev.toFixed(2),
        g.min.toFixed(2),
        g.max.toFixed(2),
      ]),
      {
        1: { halign: 'right' },
        2: { halign: 'right' },
        3: { halign: 'right' },
        4: { halign: 'right' },
        5: { halign: 'right' },
        6: { halign: 'right' },
      }
    );
  }

  if (report.hypothesisTests.length > 0) {
    addParagraph(ctx, 'Inferential Hypothesis Test Outcomes (α = 0.05):', 10, [15, 23, 42]);
    runTable(
      ctx,
      ['Test', 'Statistic', 'df', 'p-value', 'Decision'],
      report.hypothesisTests.map((t) => [
        t.title,
        `${t.statisticName} = ${t.statisticValue.toFixed(3)}`,
        t.degreesOfFreedom,
        formatPValue(t.pValue),
        t.significant ? 'Significant (p < 0.05)' : 'Not Significant',
      ]),
      { 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right' } }
    );
  }

  if (report.correlationMatrix && report.correlationMatrix.strongestPairs.length > 0) {
    addParagraph(ctx, 'Top Pairwise Correlations:', 10, [15, 23, 42]);
    runTable(
      ctx,
      ['Variable Pair', 'Pearson r', 'Spearman ρ', 'p-value', 'Significance'],
      report.correlationMatrix.strongestPairs.slice(0, 6).map((p) => [
        `${p.colA} vs ${p.colB}`,
        p.pearson.toFixed(3),
        p.spearman.toFixed(3),
        formatPValue(p.pValue),
        p.significant ? 'Significant (p < 0.05)' : 'Not Significant',
      ]),
      { 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right' } }
    );
  }

  // --- 9. DATA VISUALIZATIONS ---
  const chartImages = renderReportChartsToImages(report);
  if (chartImages.length > 0) {
    addSectionHeading(ctx, '8', 'Data Visualizations');
    for (const img of chartImages) {
      const imgW = contentWidth;
      const imgH = (img.height / img.width) * imgW;
      ensureSpace(ctx, imgH + 12);
      doc.addImage(img.dataUrl, 'PNG', margin, ctx.y, imgW, imgH);
      ctx.y += imgH + 4;
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(8.3);
      doc.setTextColor(100, 116, 139);
      doc.text(`Figure: ${img.title} — ${img.subtitle}`, margin, ctx.y);
      ctx.y += 7;
    }
  }

  // --- 10. IMPORTANT FINDINGS ---
  addSectionHeading(ctx, '9', 'Important Analytical Findings');
  for (const finding of report.structuredFindings) {
    ensureSpace(ctx, 32);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(15, 23, 42);
    doc.text(finding.analysisName, margin, ctx.y);
    ctx.y += 5;

    addParagraph(ctx, `Objective: ${finding.objective}`, 9);
    addParagraph(ctx, `Methodology: ${finding.methodology}`, 9);
    addParagraph(ctx, `Calculation: ${finding.calculationPerformed}`, 9);
    addParagraph(ctx, `Interpretation: ${finding.interpretation}`, 9.2, [15, 23, 42]);
    if (finding.observations.length > 0) {
      addBulletList(ctx, finding.observations);
    }
  }

  // --- 11. FINAL INTERPRETATION ---
  addSectionHeading(ctx, '10', 'Final Interpretation');
  addParagraph(
    ctx,
    report.structuredFindings.map((f) => f.interpretation).join(' '),
    9.5
  );

  if (aiAudit) {
    addParagraph(ctx, `Supplementary AI Code Audit Summary: ${aiAudit.workflowSummary}`, 9.3, [30, 58, 138]);
    if (aiAudit.potentialCaveats.length > 0) {
      addBulletList(ctx, aiAudit.potentialCaveats);
    }
  }

  // --- 12. CONCLUSION ---
  addSectionHeading(ctx, '11', 'Conclusion');
  addParagraph(ctx, report.executiveConclusion, 9.8, [15, 23, 42]);

  // Add running headers (page 2+) and page numbers on ALL pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    if (p > 1) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(148, 163, 184);
      doc.text(report.projectTitle, margin, 11);
      doc.setDrawColor(241, 245, 249);
      doc.line(margin, 13.5, pageWidth - margin, 13.5);
    }
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Customer Feedback Analyzer Report  |  ${report.files.cleanedFileName}`,
      margin,
      pageHeight - 10
    );
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - margin, pageHeight - 10, { align: 'right' });
  }

  const safeSlug = report.projectTitle
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  const fileName = `${safeSlug || 'analytical_report'}.pdf`;
  const blob = doc.output('blob');

  return { blob, fileName, pageCount: totalPages };
}
