import type { NavItem } from '../components/Sidebar';

export interface QuickNavEntry extends NavItem {
  index: number;
  description: string;
  keywords: string[];
}

export const QUICK_NAV_METADATA: Record<NavItem['id'], { description: string; keywords: string[] }> = {
  dashboard: {
    description: 'Executive summary, workflow pipeline, and key statistical highlights',
    keywords: ['home', 'overview', 'summary', 'kpi', 'start'],
  },
  upload: {
    description: 'Upload or replace source code, raw CSV, and cleaned CSV files',
    keywords: ['files', 'csv', 'import', 'code', 'sample', 'bundle'],
  },
  overview: {
    description: 'Automated code inspection, detected libraries, schema, and AI audit',
    keywords: ['understanding', 'code', 'schema', 'columns', 'ai', 'audit', 'libraries'],
  },
  cleaning: {
    description: 'Before-and-after cleaning diff, missingness, and reproducibility runner',
    keywords: ['diff', 'missing', 'duplicates', 'outliers', 'reproduce', 'preprocess'],
  },
  analysis: {
    description: 'Descriptive stats, group-by tables, correlations, hypothesis tests, regression',
    keywords: ['statistics', 'stats', 'ttest', 'anova', 'chisq', 'correlation', 'regression', 'groupby'],
  },
  visualizations: {
    description: 'Interactive charts, histograms, scatter plots, trends, and heatmap',
    keywords: ['charts', 'graphs', 'plots', 'bar', 'histogram', 'scatter', 'heatmap', 'pie'],
  },
  insights: {
    description: 'Structured 8-part findings, data-grounded interpretations, and conclusion',
    keywords: ['results', 'findings', 'interpretation', 'observations', 'conclusion'],
  },
  report: {
    description: 'Configure and download the 12-section paginated analytical PDF report',
    keywords: ['pdf', 'export', 'download', 'document', 'print'],
  },
};

export interface ShortcutKeyEventLike {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
}

export function isQuickNavToggleEvent(event: ShortcutKeyEventLike): boolean {
  if (event.altKey) return false;
  if (!(event.ctrlKey || event.metaKey)) return false;
  return event.key.toLowerCase() === 'k';
}

export function buildQuickNavEntries(items: NavItem[]): QuickNavEntry[] {
  return items.map((item, idx) => ({
    ...item,
    index: idx + 1,
    description: QUICK_NAV_METADATA[item.id].description,
    keywords: QUICK_NAV_METADATA[item.id].keywords,
  }));
}

export function filterQuickNavEntries(entries: QuickNavEntry[], query: string): QuickNavEntry[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return entries;

  return entries.filter((entry) => {
    if (String(entry.index) === normalized) return true;
    if (entry.label.toLowerCase().includes(normalized)) return true;
    if (entry.description.toLowerCase().includes(normalized)) return true;
    return entry.keywords.some((kw) => kw.includes(normalized));
  });
}

export function getNextQuickNavIndex(currentIndex: number, key: string, total: number): number {
  if (total <= 0) return -1;
  if (key === 'ArrowDown') {
    return (currentIndex + 1 + total) % total;
  }
  if (key === 'ArrowUp') {
    return (currentIndex - 1 + total) % total;
  }
  if (key === 'Home') {
    return 0;
  }
  if (key === 'End') {
    return total - 1;
  }
  return Math.max(0, Math.min(currentIndex, total - 1));
}
