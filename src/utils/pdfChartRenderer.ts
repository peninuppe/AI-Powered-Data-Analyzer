import type { FullAnalysisReport, VisualizationSpec } from '../engine/types';

export interface RenderedChartImage {
  id: string;
  title: string;
  subtitle: string;
  dataUrl: string;
  width: number;
  height: number;
}

const CHART_PALETTE = ['#1d4ed8', '#0f766e', '#d97706', '#7c3aed', '#0284c7', '#be123c', '#475569'];

function createHiDpiCanvas(width = 760, height = 380): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);

  // Clean white background with subtle border
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, width - 1, height - 1);

  return { canvas, ctx };
}

function drawTitleBlock(ctx: CanvasRenderingContext2D, title: string, subtitle: string, width: number) {
  ctx.fillStyle = '#0f172a';
  ctx.font = '600 15px "Plus Jakarta Sans", -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(truncateText(title, 68), 24, 30);

  ctx.fillStyle = '#64748b';
  ctx.font = '400 11px "Public Sans", -apple-system, sans-serif';
  ctx.fillText(truncateText(subtitle, 96), 24, 48);

  ctx.strokeStyle = '#f1f5f9';
  ctx.beginPath();
  ctx.moveTo(24, 58);
  ctx.lineTo(width - 24, 58);
  ctx.stroke();
}

function truncateText(text: string, maxLen: number): string {
  return text.length > maxLen ? `${text.slice(0, maxLen - 1)}…` : text;
}

function formatAxisNum(n: number): string {
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (Math.abs(n) >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  if (Number.isInteger(n)) return String(n);
  return n.toFixed(1);
}

function renderCleaningComparisonCanvas(report: FullAnalysisReport, spec: VisualizationSpec): RenderedChartImage | null {
  const cols = report.cleaningComparison.columnDiffs.filter(
    (d) => d.rawMissing > 0 || d.cleanedMissing > 0
  );
  if (cols.length === 0) return null;

  const width = 760;
  const height = 360;
  const { canvas, ctx } = createHiDpiCanvas(width, height);
  drawTitleBlock(ctx, spec.title, spec.subtitle, width);

  const margin = { top: 82, right: 32, bottom: 68, left: 60 };
  const plotW = width - margin.left - margin.right;
  const plotH = height - margin.top - margin.bottom;

  const maxVal = Math.max(1, ...cols.map((c) => Math.max(c.rawMissing, c.cleanedMissing)));
  const ticks = 4;

  // Gridlines & Y axis
  ctx.font = '400 11px "JetBrains Mono", monospace';
  for (let i = 0; i <= ticks; i++) {
    const val = (maxVal / ticks) * i;
    const y = margin.top + plotH - (i / ticks) * plotH;
    ctx.strokeStyle = '#f1f5f9';
    ctx.beginPath();
    ctx.moveTo(margin.left, y);
    ctx.lineTo(margin.left + plotW, y);
    ctx.stroke();

    ctx.fillStyle = '#64748b';
    ctx.textAlign = 'right';
    ctx.fillText(formatAxisNum(val), margin.left - 8, y + 4);
  }

  // Bars
  const groupW = plotW / cols.length;
  const barW = Math.min(28, Math.max(10, groupW * 0.28));

  cols.forEach((item, idx) => {
    const cx = margin.left + groupW * idx + groupW / 2;
    const rawH = (item.rawMissing / maxVal) * plotH;
    const cleanH = (item.cleanedMissing / maxVal) * plotH;

    // Raw bar (amber/crimson)
    ctx.fillStyle = '#d97706';
    ctx.fillRect(cx - barW - 3, margin.top + plotH - rawH, barW, rawH);

    // Cleaned bar (emerald)
    ctx.fillStyle = '#0f766e';
    ctx.fillRect(cx + 3, margin.top + plotH - cleanH, barW, Math.max(cleanH, item.cleanedMissing > 0 ? 2 : 0));

    // Value labels
    ctx.fillStyle = '#334155';
    ctx.textAlign = 'center';
    ctx.font = '500 10px "JetBrains Mono", monospace';
    ctx.fillText(String(item.rawMissing), cx - barW / 2 - 3, margin.top + plotH - rawH - 5);
    ctx.fillText(String(item.cleanedMissing), cx + barW / 2 + 3, margin.top + plotH - cleanH - 5);

    // X label
    ctx.fillStyle = '#475569';
    ctx.font = '400 10px "Public Sans", sans-serif';
    ctx.fillText(truncateText(item.column, 14), cx, margin.top + plotH + 18);
  });

  // Legend
  ctx.fillStyle = '#d97706';
  ctx.fillRect(width - 210, 64, 10, 10);
  ctx.fillStyle = '#334155';
  ctx.font = '500 11px "Public Sans", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('Raw CSV Missing', width - 194, 73);

  ctx.fillStyle = '#0f766e';
  ctx.fillRect(width - 102, 64, 10, 10);
  ctx.fillStyle = '#334155';
  ctx.fillText('Cleaned CSV', width - 86, 73);

  return { id: spec.id, title: spec.title, subtitle: spec.subtitle, dataUrl: canvas.toDataURL('image/png'), width, height };
}

function renderGroupBarCanvas(report: FullAnalysisReport, spec: VisualizationSpec): RenderedChartImage | null {
  const groupData = report.groupByAnalyses[0];
  if (!groupData || groupData.groups.length === 0) return null;

  const width = 760;
  const height = 360;
  const { canvas, ctx } = createHiDpiCanvas(width, height);
  drawTitleBlock(ctx, spec.title, spec.subtitle, width);

  const margin = { top: 78, right: 32, bottom: 68, left: 68 };
  const plotW = width - margin.left - margin.right;
  const plotH = height - margin.top - margin.bottom;

  const items = groupData.groups.slice(0, 8);
  const maxVal = Math.max(1e-6, ...items.map((g) => g.mean));
  const ticks = 4;

  ctx.font = '400 11px "JetBrains Mono", monospace';
  for (let i = 0; i <= ticks; i++) {
    const val = (maxVal / ticks) * i;
    const y = margin.top + plotH - (i / ticks) * plotH;
    ctx.strokeStyle = '#f1f5f9';
    ctx.beginPath();
    ctx.moveTo(margin.left, y);
    ctx.lineTo(margin.left + plotW, y);
    ctx.stroke();

    ctx.fillStyle = '#64748b';
    ctx.textAlign = 'right';
    ctx.fillText(formatAxisNum(val), margin.left - 8, y + 4);
  }

  const slotW = plotW / items.length;
  const barW = Math.min(54, Math.max(18, slotW * 0.56));

  items.forEach((g, i) => {
    const x = margin.left + slotW * i + (slotW - barW) / 2;
    const barH = Math.max(2, (g.mean / maxVal) * plotH);
    const y = margin.top + plotH - barH;

    ctx.fillStyle = CHART_PALETTE[i % CHART_PALETTE.length];
    ctx.fillRect(x, y, barW, barH);

    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'center';
    ctx.font = '500 10px "JetBrains Mono", monospace';
    ctx.fillText(formatAxisNum(g.mean), x + barW / 2, y - 6);

    ctx.fillStyle = '#475569';
    ctx.font = '400 11px "Public Sans", sans-serif';
    ctx.fillText(truncateText(g.group, 14), x + barW / 2, margin.top + plotH + 18);
  });

  // Axis labels
  ctx.fillStyle = '#64748b';
  ctx.font = '500 11px "Public Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(spec.xLabel, margin.left + plotW / 2, height - 16);

  return { id: spec.id, title: spec.title, subtitle: spec.subtitle, dataUrl: canvas.toDataURL('image/png'), width, height };
}

function renderHistogramCanvas(report: FullAnalysisReport, spec: VisualizationSpec): RenderedChartImage | null {
  const hist = report.histograms[0];
  if (!hist || hist.bins.length === 0) return null;

  const width = 760;
  const height = 360;
  const { canvas, ctx } = createHiDpiCanvas(width, height);
  drawTitleBlock(ctx, spec.title, spec.subtitle, width);

  const margin = { top: 78, right: 32, bottom: 72, left: 60 };
  const plotW = width - margin.left - margin.right;
  const plotH = height - margin.top - margin.bottom;

  const maxCount = Math.max(1, ...hist.bins.map((b) => b.count));
  const ticks = 4;

  ctx.font = '400 11px "JetBrains Mono", monospace';
  for (let i = 0; i <= ticks; i++) {
    const val = (maxCount / ticks) * i;
    const y = margin.top + plotH - (i / ticks) * plotH;
    ctx.strokeStyle = '#f1f5f9';
    ctx.beginPath();
    ctx.moveTo(margin.left, y);
    ctx.lineTo(margin.left + plotW, y);
    ctx.stroke();

    ctx.fillStyle = '#64748b';
    ctx.textAlign = 'right';
    ctx.fillText(String(Math.round(val)), margin.left - 8, y + 4);
  }

  const slotW = plotW / hist.bins.length;
  const barW = Math.max(12, slotW - 6);

  hist.bins.forEach((b, i) => {
    const x = margin.left + slotW * i + 3;
    const barH = (b.count / maxCount) * plotH;
    const y = margin.top + plotH - barH;

    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(x, y, barW, barH);

    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'center';
    ctx.font = '500 10px "JetBrains Mono", monospace';
    if (b.count > 0) {
      ctx.fillText(String(b.count), x + barW / 2, y - 5);
    }

    ctx.fillStyle = '#475569';
    ctx.font = '400 9.5px "JetBrains Mono", monospace';
    ctx.fillText(truncateText(b.range, 13), x + barW / 2, margin.top + plotH + 18);
  });

  ctx.fillStyle = '#64748b';
  ctx.font = '500 11px "Public Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${spec.xLabel} (Interval)`, margin.left + plotW / 2, height - 16);

  return { id: spec.id, title: spec.title, subtitle: spec.subtitle, dataUrl: canvas.toDataURL('image/png'), width, height };
}

function renderHeatmapCanvas(report: FullAnalysisReport, spec: VisualizationSpec): RenderedChartImage | null {
  const corr = report.correlationMatrix;
  if (!corr || corr.columns.length < 2) return null;

  const cols = corr.columns.slice(0, 7);
  const k = cols.length;
  const width = 760;
  const height = 400;
  const { canvas, ctx } = createHiDpiCanvas(width, height);
  drawTitleBlock(ctx, spec.title, spec.subtitle, width);

  const leftPad = 128;
  const topPad = 76;
  const gridSize = Math.min(width - leftPad - 60, height - topPad - 64);
  const cellW = (width - leftPad - 48) / k;
  const cellH = Math.min(44, gridSize / k);

  for (let r = 0; r < k; r++) {
    ctx.fillStyle = '#334155';
    ctx.font = '500 10.5px "Public Sans", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(truncateText(cols[r], 16), leftPad - 10, topPad + r * cellH + cellH / 2 + 4);

    for (let c = 0; c < k; c++) {
      const val = corr.pearson[r][c];
      const x = leftPad + c * cellW;
      const y = topPad + r * cellH;

      const intensity = Math.min(1, Math.abs(val));
      if (val >= 0) {
        const red = Math.round(248 - intensity * (248 - 29));
        const green = Math.round(250 - intensity * (250 - 78));
        const blue = Math.round(252 - intensity * (252 - 216));
        ctx.fillStyle = `rgb(${red}, ${green}, ${blue})`;
      } else {
        const red = Math.round(254 - intensity * (254 - 185));
        const green = Math.round(242 - intensity * (242 - 28));
        const blue = Math.round(242 - intensity * (242 - 28));
        ctx.fillStyle = `rgb(${red}, ${green}, ${blue})`;
      }
      ctx.fillRect(x + 1, y + 1, cellW - 2, cellH - 2);

      ctx.fillStyle = intensity > 0.55 ? '#ffffff' : '#0f172a';
      ctx.font = '500 10.5px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(val.toFixed(2), x + cellW / 2, y + cellH / 2 + 4);
    }
  }

  for (let c = 0; c < k; c++) {
    ctx.fillStyle = '#334155';
    ctx.font = '500 10px "Public Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(truncateText(cols[c], 12), leftPad + c * cellW + cellW / 2, topPad + k * cellH + 18);
  }

  return { id: spec.id, title: spec.title, subtitle: spec.subtitle, dataUrl: canvas.toDataURL('image/png'), width, height };
}

function renderScatterCanvas(report: FullAnalysisReport, spec: VisualizationSpec): RenderedChartImage | null {
  const reg = report.regressions[0];
  if (!reg || reg.points.length < 3) return null;

  const width = 760;
  const height = 360;
  const { canvas, ctx } = createHiDpiCanvas(width, height);
  drawTitleBlock(ctx, spec.title, spec.subtitle, width);

  const margin = { top: 76, right: 36, bottom: 58, left: 68 };
  const plotW = width - margin.left - margin.right;
  const plotH = height - margin.top - margin.bottom;

  const xs = reg.points.map((p) => p.x);
  const ys = reg.points.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const spanX = maxX - minX || 1;
  const spanY = maxY - minY || 1;

  const toX = (x: number) => margin.left + ((x - minX) / spanX) * plotW;
  const toY = (y: number) => margin.top + plotH - ((y - minY) / spanY) * plotH;

  // Grid & axes
  ctx.font = '400 10.5px "JetBrains Mono", monospace';
  for (let i = 0; i <= 4; i++) {
    const vy = minY + (spanY / 4) * i;
    const py = toY(vy);
    ctx.strokeStyle = '#f1f5f9';
    ctx.beginPath();
    ctx.moveTo(margin.left, py);
    ctx.lineTo(margin.left + plotW, py);
    ctx.stroke();

    ctx.fillStyle = '#64748b';
    ctx.textAlign = 'right';
    ctx.fillText(formatAxisNum(vy), margin.left - 8, py + 4);

    const vx = minX + (spanX / 4) * i;
    const px = toX(vx);
    ctx.textAlign = 'center';
    ctx.fillText(formatAxisNum(vx), px, margin.top + plotH + 18);
  }

  // Scatter points
  ctx.fillStyle = 'rgba(29, 78, 216, 0.72)';
  for (const p of reg.points) {
    ctx.beginPath();
    ctx.arc(toX(p.x), toY(p.y), 4, 0, Math.PI * 2);
    ctx.fill();
  }

  // OLS line
  const yStart = reg.slope * minX + reg.intercept;
  const yEnd = reg.slope * maxX + reg.intercept;
  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(toX(minX), toY(yStart));
  ctx.lineTo(toX(maxX), toY(yEnd));
  ctx.stroke();

  ctx.fillStyle = '#64748b';
  ctx.font = '500 11px "Public Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(spec.xLabel, margin.left + plotW / 2, height - 14);

  return { id: spec.id, title: spec.title, subtitle: spec.subtitle, dataUrl: canvas.toDataURL('image/png'), width, height };
}

function renderTimeLineCanvas(report: FullAnalysisReport, spec: VisualizationSpec): RenderedChartImage | null {
  const tr = report.timeTrends[0];
  if (!tr || tr.points.length < 2) return null;

  const width = 760;
  const height = 360;
  const { canvas, ctx } = createHiDpiCanvas(width, height);
  drawTitleBlock(ctx, spec.title, spec.subtitle, width);

  const margin = { top: 76, right: 36, bottom: 62, left: 68 };
  const plotW = width - margin.left - margin.right;
  const plotH = height - margin.top - margin.bottom;

  const vals = tr.points.map((p) => p.mean);
  const minY = Math.min(...vals) * 0.92;
  const maxY = Math.max(...vals) * 1.05;
  const spanY = maxY - minY || 1;

  const toX = (idx: number) =>
    margin.left + (idx / Math.max(1, tr.points.length - 1)) * plotW;
  const toY = (v: number) => margin.top + plotH - ((v - minY) / spanY) * plotH;

  ctx.font = '400 10.5px "JetBrains Mono", monospace';
  for (let i = 0; i <= 4; i++) {
    const vy = minY + (spanY / 4) * i;
    const py = toY(vy);
    ctx.strokeStyle = '#f1f5f9';
    ctx.beginPath();
    ctx.moveTo(margin.left, py);
    ctx.lineTo(margin.left + plotW, py);
    ctx.stroke();
    ctx.fillStyle = '#64748b';
    ctx.textAlign = 'right';
    ctx.fillText(formatAxisNum(vy), margin.left - 8, py + 4);
  }

  ctx.strokeStyle = '#1d4ed8';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  tr.points.forEach((p, idx) => {
    const x = toX(idx);
    const y = toY(p.mean);
    if (idx === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();

  tr.points.forEach((p, idx) => {
    const x = toX(idx);
    const y = toY(p.mean);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x, y, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1d4ed8';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#475569';
    ctx.font = '400 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(p.period, x, margin.top + plotH + 20);
  });

  return { id: spec.id, title: spec.title, subtitle: spec.subtitle, dataUrl: canvas.toDataURL('image/png'), width, height };
}

export function renderReportChartsToImages(report: FullAnalysisReport): RenderedChartImage[] {
  const images: RenderedChartImage[] = [];
  for (const spec of report.visualizations) {
    let img: RenderedChartImage | null = null;
    if (spec.type === 'cleaning_comparison') img = renderCleaningComparisonCanvas(report, spec);
    else if (spec.type === 'bar') img = renderGroupBarCanvas(report, spec);
    else if (spec.type === 'histogram') img = renderHistogramCanvas(report, spec);
    else if (spec.type === 'heatmap') img = renderHeatmapCanvas(report, spec);
    else if (spec.type === 'scatter') img = renderScatterCanvas(report, spec);
    else if (spec.type === 'line') img = renderTimeLineCanvas(report, spec);
    if (img) images.push(img);
  }
  return images;
}
