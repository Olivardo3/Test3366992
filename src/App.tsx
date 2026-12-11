import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AddressToolbar } from './components/AddressToolbar';
import { InspectorPanel } from './components/InspectorPanel';
import { Launchpad } from './components/Launchpad';
import { LibraryView } from './components/LibraryView';
import { TopBar } from './components/TopBar';
import {
  BookmarkEntry,
  HistoryEntry,
  InspectionReport,
  UserAgentMode,
  WorkspaceView,
} from './types/proxy';

const HISTORY_STORAGE_KEY = 'relay_proxy_history_v1';
const BOOKMARKS_STORAGE_KEY = 'relay_proxy_bookmarks_v1';
const THEME_STORAGE_KEY = 'relay_proxy_theme_v1';

function normalizeUrlInput(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let candidate = trimmed;
  if (!/^https?:\/\//i.test(candidate)) {
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(candidate)) {
      return null;
    }
    candidate = `https://${candidate}`;
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function loadStoredArray<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [activeView, setActiveView] = useState<WorkspaceView>('browser');
  const [navStack, setNavStack] = useState<string[]>([]);
  const [navIndex, setNavIndex] = useState<number>(-1);
  const [inputUrl, setInputUrl] = useState<string>('');
  const [pageTitle, setPageTitle] = useState<string>('');
  const [scriptsEnabled, setScriptsEnabled] = useState<boolean>(true);
  const [uaMode, setUaMode] = useState<UserAgentMode>('desktop');
  const [reloadNonce, setReloadNonce] = useState<number>(0);
  const [iframeLoading, setIframeLoading] = useState<boolean>(false);
  const [urlError, setUrlError] = useState<string | null>(null);

  const [inspectorOpen, setInspectorOpen] = useState<boolean>(false);
  const [inspectionReport, setInspectionReport] = useState<InspectionReport | null>(null);
  const [inspectionLoading, setInspectionLoading] = useState<boolean>(false);
  const [inspectionError, setInspectionError] = useState<string | null>(null);

  const [history, setHistory] = useState<HistoryEntry[]>(() =>
    loadStoredArray<HistoryEntry>(HISTORY_STORAGE_KEY)
  );
  const [bookmarks, setBookmarks] = useState<BookmarkEntry[]>(() =>
    loadStoredArray<BookmarkEntry>(BOOKMARKS_STORAGE_KEY)
  );

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(THEME_STORAGE_KEY) === 'dark';
    } catch {
      return false;
    }
  });

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const activeUrl = navIndex >= 0 && navIndex < navStack.length ? navStack[navIndex] : null;

  // Sync Tailwind .dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, darkMode ? 'dark' : 'light');
    } catch {
      // Ignore storage errors
    }
  }, [darkMode]);

  // Persist history & bookmarks
  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history.slice(0, 100)));
    } catch {
      // Ignore storage errors
    }
  }, [history]);

  useEffect(() => {
    try {
      localStorage.setItem(BOOKMARKS_STORAGE_KEY, JSON.stringify(bookmarks));
    } catch {
      // Ignore storage errors
    }
  }, [bookmarks]);

  const recordHistory = useCallback(
    (url: string, title: string, scripts: boolean) => {
      setHistory((prev) => {
        const filtered = prev.filter((item) => item.url !== url);
        const entry: HistoryEntry = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          url,
          title: title || url,
          visitedAt: Date.now(),
          scriptsEnabled: scripts,
        };
        return [entry, ...filtered].slice(0, 100);
      });
    },
    []
  );

  const navigateTo = useCallback(
    (rawUrl: string) => {
      const normalized = normalizeUrlInput(rawUrl);
      if (!normalized) {
        setUrlError('Please enter a valid HTTP or HTTPS web address.');
        return;
      }
      setUrlError(null);
      setActiveView('browser');
      setInputUrl(normalized);
      setPageTitle(normalized);
      setIframeLoading(true);

      setNavStack((prev) => {
        const nextSlice = prev.slice(0, navIndex + 1);
        if (nextSlice[nextSlice.length - 1] === normalized) {
          setReloadNonce((n) => n + 1);
          return nextSlice;
        }
        const updated = [...nextSlice, normalized];
        setNavIndex(updated.length - 1);
        return updated;
      });

      recordHistory(normalized, normalized, scriptsEnabled);
    },
    [navIndex, recordHistory, scriptsEnabled]
  );

  const handleBack = () => {
    if (navIndex > 0) {
      const nextIdx = navIndex - 1;
      const target = navStack[nextIdx];
      setNavIndex(nextIdx);
      setInputUrl(target);
      setIframeLoading(true);
      setUrlError(null);
      setActiveView('browser');
    }
  };

  const handleForward = () => {
    if (navIndex < navStack.length - 1) {
      const nextIdx = navIndex + 1;
      const target = navStack[nextIdx];
      setNavIndex(nextIdx);
      setInputUrl(target);
      setIframeLoading(true);
      setUrlError(null);
      setActiveView('browser');
    }
  };

  const handleReload = () => {
    if (activeUrl) {
      setIframeLoading(true);
      setReloadNonce((n) => n + 1);
    }
  };

  const handleGoHome = () => {
    setActiveView('browser');
    setNavStack([]);
    setNavIndex(-1);
    setInputUrl('');
    setPageTitle('');
    setIframeLoading(false);
    setUrlError(null);
    setInspectionReport(null);
    setInspectionError(null);
  };

  // Run live HTTP inspection whenever activeUrl changes and inspector is visible
  const runInspection = useCallback(
    async (target: string) => {
      setInspectionLoading(true);
      setInspectionError(null);
      try {
        const params = new URLSearchParams({ url: target, ua: uaMode });
        const resp = await fetch(`/api/inspect?${params.toString()}`);
        const data = await resp.json();
        if (!resp.ok) {
          setInspectionReport(null);
          setInspectionError(data.error || `HTTP ${resp.status} error`);
          return;
        }
        setInspectionReport(data as InspectionReport);
      } catch {
        setInspectionReport(null);
        setInspectionError('Unable to reach proxy inspection endpoint.');
      } finally {
        setInspectionLoading(false);
      }
    },
    [uaMode]
  );

  const shouldInspect = inspectorOpen || activeView === 'inspector';
  useEffect(() => {
    if (shouldInspect && activeUrl) {
      runInspection(activeUrl);
    }
  }, [shouldInspect, activeUrl, reloadNonce, runInspection]);

  // Listen for navigation messages from the sandboxed proxy iframe
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (!iframeRef.current || event.source !== iframeRef.current.contentWindow) {
        return;
      }
      const payload = event.data;
      if (!payload || typeof payload !== 'object') return;

      if (payload.type === 'RELAY_PAGE_INFO' && typeof payload.url === 'string') {
        const safeUrl = normalizeUrlInput(payload.url);
        if (!safeUrl) return;
        const cleanTitle =
          typeof payload.title === 'string' && payload.title.trim()
            ? payload.title.trim()
            : safeUrl;

        setInputUrl(safeUrl);
        setPageTitle(cleanTitle);
        setIframeLoading(false);

        setNavStack((prev) => {
          const current = prev[navIndex];
          if (current === safeUrl) return prev;
          const nextSlice = prev.slice(0, navIndex + 1);
          const updated = [...nextSlice, safeUrl];
          setNavIndex(updated.length - 1);
          return updated;
        });

        setHistory((prev) =>
          prev.map((entry, idx) =>
            idx === 0 && entry.url === safeUrl ? { ...entry, title: cleanTitle } : entry
          )
        );
      } else if (payload.type === 'RELAY_PAGE_ERROR') {
        setIframeLoading(false);
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [navIndex]);

  const proxiedIframeSrc = useMemo(() => {
    if (!activeUrl) return '';
    const params = new URLSearchParams({
      url: activeUrl,
      scripts: scriptsEnabled ? '1' : '0',
      ua: uaMode,
      _r: String(reloadNonce),
    });
    return `/api/proxy?${params.toString()}`;
  }, [activeUrl, scriptsEnabled, uaMode, reloadNonce]);

  const isBookmarked = useMemo(
    () => (activeUrl ? bookmarks.some((b) => b.url === activeUrl) : false),
    [activeUrl, bookmarks]
  );

  const handleToggleBookmark = () => {
    if (!activeUrl) return;
    if (isBookmarked) {
      setBookmarks((prev) => prev.filter((b) => b.url !== activeUrl));
    } else {
      const entry: BookmarkEntry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        url: activeUrl,
        title: pageTitle || activeUrl,
        addedAt: Date.now(),
      };
      setBookmarks((prev) => [entry, ...prev]);
    }
  };

  return (
    <div className="h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 overflow-hidden">
      <TopBar
        activeView={activeView}
        onSelectView={setActiveView}
        onNewSession={handleGoHome}
      />

      <AddressToolbar
        inputUrl={inputUrl}
        onInputChange={(val) => {
          setInputUrl(val);
          if (urlError) setUrlError(null);
        }}
        onSubmitUrl={navigateTo}
        canGoBack={navIndex > 0}
        canGoForward={navIndex < navStack.length - 1}
        onBack={handleBack}
        onForward={handleForward}
        onReload={handleReload}
        hasActivePage={Boolean(activeUrl)}
        isLoading={iframeLoading}
        scriptsEnabled={scriptsEnabled}
        onToggleScripts={(enabled) => {
          setScriptsEnabled(enabled);
          if (activeUrl) {
            setIframeLoading(true);
            setReloadNonce((n) => n + 1);
          }
        }}
        uaMode={uaMode}
        onChangeUa={(mode) => {
          setUaMode(mode);
          if (activeUrl) {
            setIframeLoading(true);
            setReloadNonce((n) => n + 1);
          }
        }}
        isBookmarked={isBookmarked}
        onToggleBookmark={handleToggleBookmark}
        inspectorOpen={inspectorOpen}
        onToggleInspector={() => {
          if (activeView === 'inspector') {
            setActiveView('browser');
            setInspectorOpen(true);
          } else {
            setInspectorOpen((o) => !o);
          }
        }}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((d) => !d)}
      />

      {urlError && (
        <div
          role="alert"
          className="px-4 py-2 text-xs font-medium bg-red-50 dark:bg-red-950/50 border-b border-red-200 dark:border-red-900 text-red-700 dark:text-red-300"
        >
          {urlError}
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 min-h-0 flex overflow-hidden">
        {activeView === 'browser' && (
          <div className="flex-1 min-w-0 flex overflow-hidden">
            {!activeUrl ? (
              <Launchpad
                onNavigate={navigateTo}
                recentHistory={history}
                scriptsEnabled={scriptsEnabled}
              />
            ) : (
              <div className="flex-1 min-w-0 flex flex-col relative bg-white">
                {iframeLoading && (
                  <div
                    aria-label="Loading page"
                    className="absolute top-0 left-0 right-0 h-0.5 bg-blue-600/20 overflow-hidden z-10"
                  >
                    <div className="h-full w-1/3 bg-blue-600 animate-[pulse_1s_ease-in-out_infinite]" />
                  </div>
                )}
                <iframe
                  ref={iframeRef}
                  key={`${proxiedIframeSrc}`}
                  src={proxiedIframeSrc}
                  title={pageTitle || activeUrl}
                  sandbox={
                    scriptsEnabled ? 'allow-scripts allow-forms' : 'allow-forms'
                  }
                  referrerPolicy="no-referrer"
                  onLoad={() => setIframeLoading(false)}
                  className="w-full h-full border-0 bg-white"
                />
              </div>
            )}

            {inspectorOpen && (
              <InspectorPanel
                targetUrl={activeUrl}
                report={inspectionReport}
                loading={inspectionLoading}
                error={inspectionError}
                onRefresh={() => activeUrl && runInspection(activeUrl)}
                onClose={() => setInspectorOpen(false)}
              />
            )}
          </div>
        )}

        {activeView === 'inspector' && (
          <div className="flex-1 min-w-0 flex overflow-y-auto px-6 bg-slate-50 dark:bg-slate-950">
            <InspectorPanel
              targetUrl={activeUrl}
              report={inspectionReport}
              loading={inspectionLoading}
              error={inspectionError}
              onRefresh={() => activeUrl && runInspection(activeUrl)}
              fullWidth
            />
          </div>
        )}

        {(activeView === 'bookmarks' || activeView === 'history') && (
          <LibraryView
            mode={activeView}
            bookmarks={bookmarks}
            history={history}
            onOpenUrl={navigateTo}
            onRemoveBookmark={(id) =>
              setBookmarks((prev) => prev.filter((b) => b.id !== id))
            }
            onRemoveHistoryItem={(id) =>
              setHistory((prev) => prev.filter((h) => h.id !== id))
            }
            onClearHistory={() => setHistory([])}
            onGoBrowser={() => setActiveView('browser')}
          />
        )}
      </main>
    </div>
  );
}
