import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { ArrowRight, Search, X } from 'lucide-react';
import {
  buildQuickNavEntries,
  filterQuickNavEntries,
  getNextQuickNavIndex,
  type QuickNavEntry,
} from '../hooks/quickNavUtils';
import { NAV_ITEMS, type NavSectionId } from './Sidebar';

interface QuickNavModalProps {
  isOpen: boolean;
  activeSection: NavSectionId;
  hasReport: boolean;
  onSelectSection: (section: NavSectionId) => void;
  onClose: () => void;
}

export function QuickNavModal({
  isOpen,
  activeSection,
  hasReport,
  onSelectSection,
  onClose,
}: QuickNavModalProps) {
  const [query, setQuery] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);

  const allEntries = useMemo(() => buildQuickNavEntries(NAV_ITEMS), []);
  const filteredEntries = useMemo(
    () => filterQuickNavEntries(allEntries, query),
    [allEntries, query]
  );

  useEffect(() => {
    if (isOpen) {
      previouslyFocusedRef.current = document.activeElement as HTMLElement | null;
      setQuery('');
      const currentIdx = allEntries.findIndex((item) => item.id === activeSection);
      setHighlightedIndex(currentIdx >= 0 ? currentIdx : 0);
      requestAnimationFrame(() => {
        inputRef.current?.focus();
      });
    } else if (previouslyFocusedRef.current) {
      previouslyFocusedRef.current.focus();
      previouslyFocusedRef.current = null;
    }
  }, [isOpen, activeSection, allEntries]);

  useEffect(() => {
    if (filteredEntries.length === 0) {
      setHighlightedIndex(-1);
    } else if (highlightedIndex < 0 || highlightedIndex >= filteredEntries.length) {
      setHighlightedIndex(0);
    }
  }, [filteredEntries, highlightedIndex]);

  if (!isOpen) return null;

  const commitSelection = (entry: QuickNavEntry) => {
    const targetSection: NavSectionId = entry.requiresReport && !hasReport ? 'upload' : entry.id;
    onSelectSection(targetSection);
    onClose();
  };

  const handleInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (
      event.key === 'ArrowDown' ||
      event.key === 'ArrowUp' ||
      event.key === 'Home' ||
      event.key === 'End'
    ) {
      event.preventDefault();
      setHighlightedIndex((prev) =>
        getNextQuickNavIndex(prev, event.key, filteredEntries.length)
      );
      return;
    }

    if (event.key === 'Enter' && highlightedIndex >= 0 && filteredEntries[highlightedIndex]) {
      event.preventDefault();
      commitSelection(filteredEntries[highlightedIndex]);
    }
  };

  const activeDescendantId =
    highlightedIndex >= 0 && filteredEntries[highlightedIndex]
      ? `quick-nav-option-${filteredEntries[highlightedIndex].id}`
      : undefined;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[8vh] px-4 bg-[#07193B]/45 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Quick workspace navigation"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl rounded-xl border border-sky-200 bg-white shadow-2xl overflow-hidden"
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-sky-100 bg-gradient-to-r from-sky-50/80 to-white">
          <Search className="h-4 w-4 text-blue-600 shrink-0" aria-hidden="true" />
          <label htmlFor="quick-nav-input" className="sr-only">
            Jump to workspace section
          </label>
          <input
            ref={inputRef}
            id="quick-nav-input"
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls="quick-nav-listbox"
            aria-activedescendant={activeDescendantId}
            aria-autocomplete="list"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setHighlightedIndex(0);
            }}
            onKeyDown={handleInputKeyDown}
            placeholder="Jump to a section (e.g., Cleaning, Visualizations, PDF)..."
            className="flex-1 bg-transparent text-sm text-[#0C244A] placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close quick navigation"
            className="p-1 rounded-md text-slate-400 hover:text-blue-900 hover:bg-sky-100/70 focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <ul
          id="quick-nav-listbox"
          role="listbox"
          aria-label="Workspace sections"
          className="max-h-[68vh] overflow-y-auto py-1.5 divide-y divide-sky-100/80"
        >
          {filteredEntries.map((entry, idx) => {
            const isHighlighted = idx === highlightedIndex;
            const isCurrent = entry.id === activeSection;
            const locked = entry.requiresReport && !hasReport;

            return (
              <li
                key={entry.id}
                id={`quick-nav-option-${entry.id}`}
                role="option"
                aria-selected={isHighlighted}
              >
                <button
                  type="button"
                  onMouseEnter={() => setHighlightedIndex(idx)}
                  onClick={() => commitSelection(entry)}
                  className={`w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left transition-colors ${
                    isHighlighted ? 'bg-sky-50 text-[#0C244A]' : 'bg-white text-slate-800 hover:bg-sky-50/50'
                  }`}
                >
                  <div className="min-w-0 flex items-start gap-3">
                    <span
                      className={`font-mono text-xs pt-0.5 tabular-nums shrink-0 ${
                        isHighlighted ? 'text-blue-600 font-semibold' : 'text-sky-500/80'
                      }`}
                    >
                      0{entry.index}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-sm">
                        <span className={`font-semibold truncate ${isHighlighted ? 'text-blue-800' : 'text-[#0C244A]'}`}>
                          {entry.label}
                        </span>
                        {isCurrent && (
                          <span className="text-xs text-teal-700 font-medium whitespace-nowrap">· Current</span>
                        )}
                        {locked && (
                          <span className="text-xs text-amber-700 whitespace-nowrap">· Requires files</span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 truncate mt-0.5">{entry.description}</p>
                    </div>
                  </div>
                  <ArrowRight
                    className={`h-3.5 w-3.5 shrink-0 transition-opacity ${
                      isHighlighted ? 'text-blue-600 opacity-100' : 'text-sky-300 opacity-0'
                    }`}
                    aria-hidden="true"
                  />
                </button>
              </li>
            );
          })}

          {filteredEntries.length === 0 && (
            <li className="px-4 py-8 text-center text-xs text-slate-500">
              No workspace sections match "{query}".
            </li>
          )}
        </ul>

        <div className="px-4 py-2.5 bg-sky-50/80 border-t border-sky-100 flex items-center justify-between gap-4 text-[11px] text-blue-900/70 font-mono">
          <span>↑↓ Navigate · Enter Open · Esc Close</span>
          <span>Ctrl+K / ⌘K</span>
        </div>
      </div>
    </div>
  );
}
