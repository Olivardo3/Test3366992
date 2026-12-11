import { FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Globe,
  Moon,
  PanelRight,
  RotateCw,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react';
import { UserAgentMode } from '../types/proxy';

interface AddressToolbarProps {
  inputUrl: string;
  onInputChange: (val: string) => void;
  onSubmitUrl: (url: string) => void;
  canGoBack: boolean;
  canGoForward: boolean;
  onBack: () => void;
  onForward: () => void;
  onReload: () => void;
  hasActivePage: boolean;
  isLoading: boolean;
  scriptsEnabled: boolean;
  onToggleScripts: (enabled: boolean) => void;
  uaMode: UserAgentMode;
  onChangeUa: (mode: UserAgentMode) => void;
  isBookmarked: boolean;
  onToggleBookmark: () => void;
  inspectorOpen: boolean;
  onToggleInspector: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
}

export function AddressToolbar({
  inputUrl,
  onInputChange,
  onSubmitUrl,
  canGoBack,
  canGoForward,
  onBack,
  onForward,
  onReload,
  hasActivePage,
  isLoading,
  scriptsEnabled,
  onToggleScripts,
  uaMode,
  onChangeUa,
  isBookmarked,
  onToggleBookmark,
  inspectorOpen,
  onToggleInspector,
  darkMode,
  onToggleDarkMode,
}: AddressToolbarProps) {
  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = inputUrl.trim();
    if (trimmed) {
      onSubmitUrl(trimmed);
    }
  };

  return (
    <div className="shrink-0 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-4 py-2.5 flex flex-wrap items-center gap-3">
      {/* Navigation Controls */}
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={onBack}
          disabled={!canGoBack}
          aria-label="Back"
          title="Back"
          className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={onForward}
          disabled={!canGoForward}
          aria-label="Forward"
          title="Forward"
          className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <ArrowRight className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={onReload}
          disabled={!hasActivePage}
          aria-label="Reload page"
          title="Reload page"
          className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <RotateCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Omnibox URL Bar */}
      <form onSubmit={handleSubmit} className="flex-1 min-w-[260px] flex items-center gap-2">
        <div className="relative flex-1 flex items-center">
          <Globe className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
          <input
            type="text"
            value={inputUrl}
            onChange={(e) => onInputChange(e.target.value)}
            placeholder="Enter URL (e.g. https://en.wikipedia.org)"
            aria-label="Target URL"
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            className="w-full h-9 pl-9 pr-16 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm font-mono text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
          />
          <div className="absolute right-2 flex items-center gap-1">
            {inputUrl && (
              <button
                type="button"
                onClick={() => onInputChange('')}
                aria-label="Clear URL"
                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            {hasActivePage && (
              <button
                type="button"
                onClick={onToggleBookmark}
                aria-label={isBookmarked ? 'Remove bookmark' : 'Bookmark page'}
                title={isBookmarked ? 'Remove bookmark' : 'Bookmark page'}
                className={`p-1 rounded transition-colors ${
                  isBookmarked
                    ? 'text-blue-600 dark:text-blue-400'
                    : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'
                }`}
              >
                <Bookmark className={`w-3.5 h-3.5 ${isBookmarked ? 'fill-current' : ''}`} />
              </button>
            )}
          </div>
        </div>
        <button
          type="submit"
          className="h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          Go
        </button>
      </form>

      {/* Proxy Mode, User-Agent & Inspector Controls */}
      <div className="flex items-center gap-2 shrink-0">
        <div
          role="group"
          aria-label="Script isolation mode"
          className="flex items-center p-0.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900"
        >
          <button
            type="button"
            onClick={() => onToggleScripts(true)}
            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              scriptsEnabled
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Standard
          </button>
          <button
            type="button"
            onClick={() => onToggleScripts(false)}
            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1 ${
              !scriptsEnabled
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            Safe Mode
          </button>
        </div>

        <select
          aria-label="User-Agent profile"
          value={uaMode}
          onChange={(e) => onChangeUa(e.target.value as UserAgentMode)}
          className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
        >
          <option value="desktop">Desktop UA</option>
          <option value="mobile">Mobile UA</option>
          <option value="reader">Reader UA</option>
        </select>

        <button
          type="button"
          onClick={onToggleInspector}
          aria-pressed={inspectorOpen}
          className={`h-9 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
            inspectorOpen
              ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <PanelRight className="w-3.5 h-3.5" />
          Inspect
        </button>

        <button
          type="button"
          onClick={onToggleDarkMode}
          aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
          title={darkMode ? 'Light theme' : 'Dark theme'}
          className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </div>
    </div>
  );
}
