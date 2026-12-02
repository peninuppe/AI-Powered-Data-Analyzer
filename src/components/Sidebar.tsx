import {
  BarChart3,
  CheckCircle2,
  FileCode2,
  FileDown,
  FileSearch,
  LayoutDashboard,
  Lightbulb,
  Search,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';

export type NavSectionId =
  | 'dashboard'
  | 'upload'
  | 'overview'
  | 'cleaning'
  | 'analysis'
  | 'visualizations'
  | 'insights'
  | 'report';

export interface NavItem {
  id: NavSectionId;
  label: string;
  requiresReport: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', requiresReport: false },
  { id: 'upload', label: 'Upload Files', requiresReport: false },
  { id: 'overview', label: 'Dataset Overview', requiresReport: true },
  { id: 'cleaning', label: 'Data Cleaning', requiresReport: true },
  { id: 'analysis', label: 'Data Analysis', requiresReport: true },
  { id: 'visualizations', label: 'Visualizations', requiresReport: true },
  { id: 'insights', label: 'Results & Insights', requiresReport: true },
  { id: 'report', label: 'Download Report', requiresReport: true },
];

function NavIcon({ id }: { id: NavSectionId }) {
  const cls = 'h-4 w-4 shrink-0';
  switch (id) {
    case 'dashboard':
      return <LayoutDashboard className={cls} aria-hidden="true" />;
    case 'upload':
      return <Upload className={cls} aria-hidden="true" />;
    case 'overview':
      return <FileSearch className={cls} aria-hidden="true" />;
    case 'cleaning':
      return <CheckCircle2 className={cls} aria-hidden="true" />;
    case 'analysis':
      return <FileCode2 className={cls} aria-hidden="true" />;
    case 'visualizations':
      return <BarChart3 className={cls} aria-hidden="true" />;
    case 'insights':
      return <Lightbulb className={cls} aria-hidden="true" />;
    case 'report':
      return <FileDown className={cls} aria-hidden="true" />;
    default:
      return <Sparkles className={cls} aria-hidden="true" />;
  }
}

interface SidebarProps {
  activeSection: NavSectionId;
  onSelectSection: (section: NavSectionId) => void;
  hasReport: boolean;
  activeFiles?: {
    sourceFileName: string;
    rawFileName: string;
    cleanedFileName: string;
  } | null;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onOpenQuickNav: () => void;
}

export function Sidebar({
  activeSection,
  onSelectSection,
  hasReport,
  activeFiles,
  mobileOpen,
  onCloseMobile,
  onOpenQuickNav,
}: SidebarProps) {
  const content = (
    <div className="flex h-full flex-col bg-gradient-to-b from-[#0C2D6B] via-[#123E8F] to-[#0E3278] text-white border-r border-blue-950/40 shadow-lg">
      <div className="flex items-center justify-between px-5 py-4 border-b border-sky-300/15">
        <button
          type="button"
          onClick={() => {
            onSelectSection('dashboard');
            onCloseMobile();
          }}
          className="flex items-center gap-2.5 text-left text-sm font-bold leading-snug tracking-tight text-white focus-visible:outline-2 focus-visible:outline-sky-300 rounded min-w-0"
        >
          <span
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-sky-400 to-blue-500 text-white shadow-xs shrink-0"
            aria-hidden="true"
          >
            <BarChart3 className="h-4 w-4" />
          </span>
          <span className="leading-tight">Customer Feedback Analyzer</span>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 rounded-md text-sky-200 hover:text-white hover:bg-white/10"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="px-3 pt-3.5">
        <button
          type="button"
          onClick={() => {
            onCloseMobile();
            onOpenQuickNav();
          }}
          className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-sky-300/25 bg-white/10 hover:bg-white/15 hover:border-sky-200/40 text-xs text-sky-100 hover:text-white transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-sky-300"
        >
          <span className="inline-flex items-center gap-2 truncate">
            <Search className="h-3.5 w-3.5 shrink-0 text-sky-300" aria-hidden="true" />
            <span>Quick jump...</span>
          </span>
          <span className="font-mono text-[11px] text-sky-200/90 shrink-0">Ctrl+K</span>
        </button>
      </div>

      <nav aria-label="Primary workspace navigation" className="flex-1 overflow-y-auto px-3 py-3.5 space-y-1">
        {NAV_ITEMS.map((item) => {
          const active = activeSection === item.id;
          const disabled = item.requiresReport && !hasReport;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (disabled) {
                  onSelectSection('upload');
                } else {
                  onSelectSection(item.id);
                }
                onCloseMobile();
              }}
              aria-current={active ? 'page' : undefined}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all whitespace-nowrap text-left focus-visible:outline-2 focus-visible:outline-sky-300 ${
                active
                  ? 'bg-white text-[#0E3A8A] shadow-sm font-semibold'
                  : disabled
                    ? 'text-sky-200/55 hover:text-sky-100 hover:bg-white/8'
                    : 'text-sky-100/90 hover:text-white hover:bg-white/12'
              }`}
            >
              <span className={active ? 'text-sky-600' : disabled ? 'text-sky-300/50' : 'text-sky-300'}>
                <NavIcon id={item.id} />
              </span>
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="px-4 py-4 border-t border-sky-300/15 bg-blue-950/25 text-xs text-sky-100">
        {activeFiles ? (
          <div className="space-y-1.5">
            <p className="font-semibold text-white">Active Workspace Files</p>
            <p className="truncate font-mono text-[11px] text-sky-200/90" title={activeFiles.sourceFileName}>
              Code: {activeFiles.sourceFileName}
            </p>
            <p className="truncate font-mono text-[11px] text-sky-200/90" title={activeFiles.rawFileName}>
              Raw: {activeFiles.rawFileName}
            </p>
            <p className="truncate font-mono text-[11px] text-sky-200/90" title={activeFiles.cleanedFileName}>
              Clean: {activeFiles.cleanedFileName}
            </p>
          </div>
        ) : (
          <p className="text-sky-200/85 leading-relaxed">
            Upload a source script, raw CSV, and cleaned CSV to reconstruct the analytical workflow.
          </p>
        )}
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-64 shrink-0 h-screen sticky top-0">{content}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#07193B]/55 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[82vw] h-full">{content}</aside>
        </div>
      )}
    </>
  );
}
