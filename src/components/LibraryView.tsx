import { useMemo, useState } from 'react';
import { ArrowUpRight, Bookmark, Clock, Search, Trash2 } from 'lucide-react';
import { BookmarkEntry, HistoryEntry } from '../types/proxy';

interface LibraryViewProps {
  mode: 'bookmarks' | 'history';
  bookmarks: BookmarkEntry[];
  history: HistoryEntry[];
  onOpenUrl: (url: string) => void;
  onRemoveBookmark: (id: string) => void;
  onRemoveHistoryItem: (id: string) => void;
  onClearHistory: () => void;
  onGoBrowser: () => void;
}

export function LibraryView({
  mode,
  bookmarks,
  history,
  onOpenUrl,
  onRemoveBookmark,
  onRemoveHistoryItem,
  onClearHistory,
  onGoBrowser,
}: LibraryViewProps) {
  const [query, setQuery] = useState('');

  const filteredBookmarks = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return bookmarks;
    return bookmarks.filter(
      (b) => b.url.toLowerCase().includes(q) || b.title.toLowerCase().includes(q)
    );
  }, [bookmarks, query]);

  const filteredHistory = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return history;
    return history.filter(
      (h) => h.url.toLowerCase().includes(q) || h.title.toLowerCase().includes(q)
    );
  }, [history, query]);

  const isBookmarks = mode === 'bookmarks';
  const items = isBookmarks ? filteredBookmarks : filteredHistory;
  const totalCount = isBookmarks ? bookmarks.length : history.length;

  return (
    <div className="flex-1 overflow-y-auto px-6 py-8 bg-slate-50 dark:bg-slate-950">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header Row */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {isBookmarks ? 'Bookmarks' : 'Browsing History'}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              {isBookmarks
                ? 'Saved destinations stored locally in this browser.'
                : 'Pages visited through Relay during your sessions.'}
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={isBookmarks ? 'Filter bookmarks...' : 'Filter history...'}
                aria-label={isBookmarks ? 'Filter bookmarks' : 'Filter history'}
                className="h-9 w-56 pl-9 pr-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            {!isBookmarks && history.length > 0 && (
              <button
                type="button"
                onClick={onClearHistory}
                className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors whitespace-nowrap shrink-0"
              >
                Clear All
              </button>
            )}
          </div>
        </div>

        {/* Empty State */}
        {totalCount === 0 ? (
          <div className="py-16 px-6 text-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
            <div className="mx-auto w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 dark:text-slate-400">
              {isBookmarks ? <Bookmark className="w-5 h-5" /> : <Clock className="w-5 h-5" />}
            </div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {isBookmarks ? 'No bookmarks saved yet' : 'No browsing history yet'}
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              {isBookmarks
                ? 'Click the bookmark icon in the address bar while browsing a proxied page to save it here.'
                : 'Pages you open through the proxy browser will appear here for quick access.'}
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={onGoBrowser}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors"
              >
                Open Proxy Browser
              </button>
            </div>
          </div>
        ) : items.length === 0 ? (
          <div className="py-12 px-6 text-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              No entries match <span className="font-mono">{query}</span>.
            </p>
          </div>
        ) : (
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60">
                  <th className="py-2.5 px-4 text-xs font-semibold text-slate-600 dark:text-slate-400">
                    Page
                  </th>
                  <th className="py-2.5 px-4 text-xs font-semibold text-slate-600 dark:text-slate-400 hidden md:table-cell">
                    URL
                  </th>
                  <th className="py-2.5 px-4 text-xs font-semibold text-slate-600 dark:text-slate-400 text-right">
                    {isBookmarks ? 'Saved' : 'Visited'}
                  </th>
                  <th className="py-2.5 px-4 text-xs font-semibold text-slate-600 dark:text-slate-400 text-right w-24">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {isBookmarks
                  ? filteredBookmarks.map((b) => (
                      <tr
                        key={b.id}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="py-2.5 px-4">
                          <button
                            type="button"
                            onClick={() => onOpenUrl(b.url)}
                            className="text-sm font-medium text-slate-900 dark:text-slate-100 hover:text-blue-600 dark:hover:text-blue-400 text-left truncate max-w-xs block"
                          >
                            {b.title || b.url}
                          </button>
                          <div className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate max-w-xs md:hidden">
                            {b.url}
                          </div>
                        </td>
                        <td className="py-2.5 px-4 hidden md:table-cell">
                          <span className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate max-w-sm block">
                            {b.url}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-right text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                          {new Date(b.addedAt).toLocaleDateString()}
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onOpenUrl(b.url)}
                              aria-label={`Open ${b.url}`}
                              title="Open in proxy"
                              className="p-1.5 rounded-md text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <ArrowUpRight className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onRemoveBookmark(b.id)}
                              aria-label={`Delete bookmark ${b.url}`}
                              title="Remove bookmark"
                              className="p-1.5 rounded-md text-slate-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  : filteredHistory.map((h) => (
                      <tr
                        key={h.id}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="py-2.5 px-4">
                          <button
                            type="button"
                            onClick={() => onOpenUrl(h.url)}
                            className="text-sm font-medium text-slate-900 dark:text-slate-100 hover:text-blue-600 dark:hover:text-blue-400 text-left truncate max-w-xs block"
                          >
                            {h.title || h.url}
                          </button>
                          <div className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate max-w-xs md:hidden">
                            {h.url}
                          </div>
                        </td>
                        <td className="py-2.5 px-4 hidden md:table-cell">
                          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                            <span className="font-mono truncate max-w-sm">{h.url}</span>
                            <span aria-hidden="true">·</span>
                            <span className="whitespace-nowrap">
                              {h.scriptsEnabled ? 'Standard' : 'Safe Mode'}
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 px-4 text-right text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                          {new Date(h.visitedAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onOpenUrl(h.url)}
                              aria-label={`Open ${h.url}`}
                              title="Open in proxy"
                              className="p-1.5 rounded-md text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <ArrowUpRight className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onRemoveHistoryItem(h.id)}
                              aria-label={`Delete history item ${h.url}`}
                              title="Remove"
                              className="p-1.5 rounded-md text-slate-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
