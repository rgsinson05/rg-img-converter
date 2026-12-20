/**
 * FLUX·IMG — LocalStorage Persistence Module
 * Stores lightweight user preferences & conversion history logs
 * (Actual image blobs remain in memory so we never hit the ~5MB LocalStorage cap).
 */
(function (global) {
  'use strict';

  const PREFS_KEY = 'fluximg_prefs_v1';
  const HISTORY_KEY = 'fluximg_history_v1';
  const MAX_HISTORY_ITEMS = 60;

  const DEFAULT_PREFS = {
    format: 'webp',
    quality: 82,
    resizeEnabled: false,
    maxWidth: 1920
  };

  function safeParse(raw, fallback) {
    try {
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function getPrefs() {
    const stored = safeParse(localStorage.getItem(PREFS_KEY), null);
    return Object.assign({}, DEFAULT_PREFS, stored || {});
  }

  function savePrefs(prefs) {
    try {
      const merged = Object.assign({}, DEFAULT_PREFS, prefs);
      localStorage.setItem(PREFS_KEY, JSON.stringify(merged));
      return true;
    } catch {
      return false;
    }
  }

  function getHistory() {
    const list = safeParse(localStorage.getItem(HISTORY_KEY), []);
    return Array.isArray(list) ? list : [];
  }

  function addHistoryEntries(entries) {
    try {
      const current = getHistory();
      const updated = [...entries, ...current].slice(0, MAX_HISTORY_ITEMS);
      localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
      return updated;
    } catch {
      return getHistory();
    }
  }

  function clearHistory() {
    try {
      localStorage.removeItem(HISTORY_KEY);
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }

  global.FluxStorage = {
    DEFAULT_PREFS,
    getPrefs,
    savePrefs,
    getHistory,
    addHistoryEntries,
    clearHistory
  };
})(window);
