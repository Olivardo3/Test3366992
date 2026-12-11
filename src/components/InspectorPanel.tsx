import { useState } from 'react';
import { Copy, Check, RefreshCw, X } from 'lucide-react';
import { InspectionReport } from '../types/proxy';

interface InspectorPanelProps {
  targetUrl: string | null;
  report: InspectionReport | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onClose?: () => void;
  fullWidth?: boolean;
}

type InspectorTab = 'overview' | 'headers' | 'source';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getStatusTone(status: number): string {
  if (status >= 200 && status < 300) return 'text-emerald-700 dark:text-emerald-400';
  if (status >= 300 && status < 400) return 'text-amber-700 dark:text-amber-400';
  return 'text-red-700 dark:text-red-400';
}

export function InspectorPanel({
  targetUrl,
  report,
  loading,
  error,
  onRefresh,
  onClose,
  fullWidth = false,
}: InspectorPanelProps) {
  const [activeTab, setActiveTab] = useState<InspectorTab>('overview');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <aside
      aria-label="HTTP Inspector"
      className={`${
        fullWidth
          ? 'flex-1 w-full max-w-5xl mx-auto my-6 rounded-xl border border-slate-200 dark:border-slate-800'
          : 'w-full lg:w-[400px] xl:w-[440px] shrink-0 border-l border-slate-200 dark:border-slate-800'
      } bg-white dark:bg-slate-900 flex flex-col overflow-hidden`}
    >
      {/* Inspector Header */}
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
            HTTP Inspector
          </h2>
          {targetUrl && (
            <p className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
              {targetUrl}
            </p>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {targetUrl && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              aria-label="Re-run inspection"
              title="Re-run inspection"
              className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close inspector"
              title="Close inspector"
              className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center gap-1 bg-slate-50/70 dark:bg-slate-950/40">
        {(['overview', 'headers', 'source'] as InspectorTab[]).map((tab) => {
          const labels: Record<InspectorTab, string> = {
            overview: 'Overview',
            headers: 'Headers',
            source: 'Source',
          };
          const isActive = activeTab === tab;
          return (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                isActive
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs border border-slate-200 dark:border-slate-700'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {labels[tab]}
            </button>
          );
        })}
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-4">
        {!targetUrl ? (
          <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-center px-6 space-y-2">
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
              No active target URL
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs leading-relaxed">
              Enter a website address in the toolbar above to inspect its HTTP status, response timing, redirect hops, headers, and raw source.
            </p>
          </div>
        ) : loading ? (
          <div className="space-y-4 animate-pulse" aria-label="Loading inspection data">
            <div className="grid grid-cols-3 gap-3">
              <div className="h-14 rounded-lg bg-slate-100 dark:bg-slate-800" />
              <div className="h-14 rounded-lg bg-slate-100 dark:bg-slate-800" />
              <div className="h-14 rounded-lg bg-slate-100 dark:bg-slate-800" />
            </div>
            <div className="h-20 rounded-lg bg-slate-100 dark:bg-slate-800" />
            <div className="space-y-2">
              <div className="h-9 rounded bg-slate-100 dark:bg-slate-800" />
              <div className="h-9 rounded bg-slate-100 dark:bg-slate-800" />
              <div className="h-9 rounded bg-slate-100 dark:bg-slate-800" />
            </div>
          </div>
        ) : error ? (
          <div className="p-4 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 space-y-2">
            <div className="text-xs font-semibold text-red-700 dark:text-red-400">
              Inspection failed
            </div>
            <p className="text-xs text-red-700/90 dark:text-red-300 leading-relaxed">{error}</p>
            <button
              type="button"
              onClick={onRefresh}
              className="px-3 py-1.5 text-xs font-medium rounded-md bg-white dark:bg-slate-900 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors"
            >
              Retry
            </button>
          </div>
        ) : report ? (
          <>
            {activeTab === 'overview' && (
              <div className="space-y-6">
                {/* Key Metrics Grid */}
                <div className="grid grid-cols-3 gap-3">
                  <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50">
                    <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">Status</div>
                    <div
                      className={`text-sm font-mono font-semibold tabular-nums ${getStatusTone(
                        report.status
                      )}`}
                    >
                      {report.status} {report.statusText || ''}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50">
                    <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">Latency</div>
                    <div className="text-sm font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      {report.durationMs} ms
                    </div>
                  </div>
                  <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50">
                    <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">Payload</div>
                    <div className="text-sm font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatBytes(report.sizeBytes)}
                    </div>
                  </div>
                </div>

                {/* Resolved URLs & Content Type */}
                <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                  <div className="p-3 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        Final resolved URL
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy(report.finalUrl, 'finalUrl')}
                        className="text-xs text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
                      >
                        {copiedKey === 'finalUrl' ? (
                          <>
                            <Check className="w-3 h-3" /> Copied
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" /> Copy
                          </>
                        )}
                      </button>
                    </div>
                    <div className="text-xs font-mono text-slate-900 dark:text-slate-100 break-all">
                      {report.finalUrl}
                    </div>
                  </div>

                  <div className="p-3 space-y-1">
                    <div className="text-xs text-slate-500 dark:text-slate-400">Content-Type</div>
                    <div className="text-xs font-mono text-slate-900 dark:text-slate-100 break-all">
                      {report.contentType}
                    </div>
                  </div>
                </div>

                {/* Redirect Chain */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Redirect Chain
                    </h3>
                    <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {report.redirects.length} hop{report.redirects.length === 1 ? '' : 's'}
                    </span>
                  </div>
                  {report.redirects.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
                      Direct response with no intermediate redirects.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                      {report.redirects.map((hop, idx) => (
                        <div key={`${hop.from}-${idx}`} className="p-3 space-y-1">
                          <div className="flex items-center gap-2 text-xs">
                            <span className="font-mono font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                              HTTP {hop.status}
                            </span>
                            <span aria-hidden="true" className="text-slate-400">
                              ·
                            </span>
                            <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                              Hop {idx + 1}
                            </span>
                          </div>
                          <div className="text-xs font-mono text-slate-700 dark:text-slate-300 break-all">
                            {hop.to}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'headers' && (
              <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
                      <th className="py-2 px-3 text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Header
                      </th>
                      <th className="py-2 px-3 text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Value
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {Object.entries(report.headers).map(([key, val]) => (
                      <tr key={key} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-2 px-3 align-top text-xs font-mono font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap">
                          {key}
                        </td>
                        <td className="py-2 px-3 align-top text-xs font-mono text-slate-600 dark:text-slate-400 break-all">
                          {val}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {activeTab === 'source' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Raw upstream payload preview
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy(report.sourcePreview, 'source')}
                    className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1"
                  >
                    {copiedKey === 'source' ? (
                      <>
                        <Check className="w-3 h-3" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" /> Copy source
                      </>
                    )}
                  </button>
                </div>
                <pre className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-mono text-slate-800 dark:text-slate-200 overflow-x-auto max-h-[520px] leading-relaxed whitespace-pre-wrap break-all">
                  {report.sourcePreview}
                </pre>
              </div>
            )}
          </>
        ) : null}
      </div>
    </aside>
  );
}
