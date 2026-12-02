import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildQuickNavEntries,
  filterQuickNavEntries,
  getNextQuickNavIndex,
  isQuickNavToggleEvent,
} from './quickNavUtils';
import type { NavItem } from '../components/Sidebar';

const SAMPLE_NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', requiresReport: false },
  { id: 'upload', label: 'Upload Files', requiresReport: false },
  { id: 'overview', label: 'Dataset Overview', requiresReport: true },
  { id: 'cleaning', label: 'Data Cleaning', requiresReport: true },
  { id: 'analysis', label: 'Data Analysis', requiresReport: true },
  { id: 'visualizations', label: 'Visualizations', requiresReport: true },
  { id: 'insights', label: 'Results & Insights', requiresReport: true },
  { id: 'report', label: 'Download Report', requiresReport: true },
];

test('isQuickNavToggleEvent detects Ctrl+K and Cmd+K regardless of case', () => {
  assert.equal(isQuickNavToggleEvent({ key: 'k', ctrlKey: true, metaKey: false, altKey: false }), true);
  assert.equal(isQuickNavToggleEvent({ key: 'K', ctrlKey: false, metaKey: true, altKey: false }), true);
  assert.equal(isQuickNavToggleEvent({ key: 'k', ctrlKey: false, metaKey: false, altKey: false }), false);
  assert.equal(isQuickNavToggleEvent({ key: 'k', ctrlKey: true, metaKey: false, altKey: true }), false);
  assert.equal(isQuickNavToggleEvent({ key: 'j', ctrlKey: true, metaKey: false, altKey: false }), false);
});

test('filterQuickNavEntries matches section labels, keywords, and numeric indices', () => {
  const entries = buildQuickNavEntries(SAMPLE_NAV_ITEMS);

  assert.equal(filterQuickNavEntries(entries, '').length, 8);

  const pdfMatches = filterQuickNavEntries(entries, 'pdf');
  assert.equal(pdfMatches.length, 1);
  assert.equal(pdfMatches[0].id, 'report');

  const vizMatches = filterQuickNavEntries(entries, 'heatmap');
  assert.equal(vizMatches.length, 1);
  assert.equal(vizMatches[0].id, 'visualizations');

  const indexMatches = filterQuickNavEntries(entries, '4');
  assert.equal(indexMatches.length, 1);
  assert.equal(indexMatches[0].id, 'cleaning');

  assert.equal(filterQuickNavEntries(entries, 'nonexistent-xyz').length, 0);
});

test('getNextQuickNavIndex wraps cleanly on ArrowDown, ArrowUp, Home, and End', () => {
  assert.equal(getNextQuickNavIndex(0, 'ArrowDown', 4), 1);
  assert.equal(getNextQuickNavIndex(3, 'ArrowDown', 4), 0);
  assert.equal(getNextQuickNavIndex(0, 'ArrowUp', 4), 3);
  assert.equal(getNextQuickNavIndex(2, 'Home', 4), 0);
  assert.equal(getNextQuickNavIndex(1, 'End', 4), 3);
  assert.equal(getNextQuickNavIndex(0, 'ArrowDown', 0), -1);
});
