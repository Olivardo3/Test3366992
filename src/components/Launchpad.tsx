import { FormEvent, useState } from 'react';
import { ArrowUpRight, Clock, Globe, Lock, ShieldCheck } from 'lucide-react';
import { HistoryEntry } from '../types/proxy';

interface LaunchpadProps {
  onNavigate: (url: string) => void;
  recentHistory: HistoryEntry[];
  scriptsEnabled: boolean;
}

const QUICK_DESTINATIONS = [
  {
    name: 'Wikipedia',
    url: 'https://en.wikipedia.org/wiki/Main_Page',
    host: 'en.wikipedia.org',
    summary: 'Encyclopedia articles with full link and search form rewriting.',
  },
  {
    name: 'Hacker News',
    url: 'https://news.ycombinator.com',
    host: 'news.ycombinator.com',
    summary: 'Tech discussion threads, comments, and lightweight HTML rendering.',
  },
  {
    name: 'MDN Web Docs',
    url: 'https://developer.mozilla.org/en-US/',
    host: 'developer.mozilla.org',
    summary: 'Web platform reference documentation and stylesheet assets.',
  },
  {
    name: 'NPR Text Edition',
    url: 'https://text.npr.org',
    host: 'text.npr.org',
    summary: 'Minimalist text-first journalism optimized for fast proxy loading.',
  },
  {
    name: 'HTTPBin Headers',
    url: 'https://httpbin.org/headers',
    host: 'httpbin.org',
    summary: 'Inspect outbound User-Agent and proxy request headers live.',
  },
  {
    name: 'Example Domain',
    url: 'https://example.com',
    host: 'example.com',
    summary: 'Clean baseline document for testing response status and latency.',
  },
];

export function Launchpad({ onNavigate, recentHistory, scriptsEnabled }: LaunchpadProps) {
  const [heroUrl, setHeroUrl] = useState('');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = heroUrl.trim();
    if (trimmed) {
      onNavigate(trimmed);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto px-6 py-12 bg-slate-50 dark:bg-slate-950">
      <div className="max-w-4xl mx-auto space-y-12">
        {/* Hero Search Section */}
        <section className="space-y-6">
          <div className="space-y-3 max-w-2xl">
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-slate-100 [text-wrap:balance]">
              Browse any public page through an isolated proxy
            </h1>
            <p className="text-base text-slate-600 dark:text-slate-400 leading-relaxed">
              Relay fetches pages server-side, rewrites links and assets to stay inside the session, strips tracking cookies, and lets you inspect live HTTP headers.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Globe className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={heroUrl}
                onChange={(e) => setHeroUrl(e.target.value)}
                placeholder="https://example.com or domain name"
                aria-label="Enter website URL"
                spellCheck={false}
                className="w-full h-12 pl-11 pr-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm font-mono text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
              />
            </div>
            <button
              type="submit"
              className="h-12 px-6 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              Open in Proxy
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-slate-400" />
              Opaque sandbox isolation
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-slate-400" />
              {scriptsEnabled ? 'Standard script sandbox active' : 'Safe Mode (scripts stripped)'}
            </span>
            <span aria-hidden="true">·</span>
            <span>Private &amp; local IPs blocked</span>
          </div>
        </section>

        {/* Quick Launch Destinations */}
        <section className="space-y-4">
          <div className="flex items-baseline justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Quick Destinations
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Select a site to load
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {QUICK_DESTINATIONS.map((dest) => (
              <button
                key={dest.url}
                type="button"
                onClick={() => onNavigate(dest.url)}
                className="group text-left p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-blue-600/50 dark:hover:border-blue-500/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors truncate">
                    {dest.name}
                  </span>
                  <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-blue-600 dark:group-hover:text-blue-400 shrink-0 transition-colors" />
                </div>
                <div className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate mb-2">
                  {dest.host}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2">
                  {dest.summary}
                </p>
              </button>
            ))}
          </div>
        </section>

        {/* Recent History */}
        {recentHistory.length > 0 && (
          <section className="space-y-4">
            <div className="flex items-baseline justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Recent Session Activity
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {recentHistory.length} visited
              </span>
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 overflow-hidden">
              {recentHistory.slice(0, 5).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.url)}
                  className="w-full px-4 py-3 flex items-center justify-between gap-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                >
                  <div className="min-w-0 flex items-center gap-3">
                    <Clock className="w-4 h-4 text-slate-400 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {item.title || item.url}
                      </div>
                      <div className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
                        {item.url}
                      </div>
                    </div>
                  </div>
                  <span className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0 tabular-nums">
                    {new Date(item.visitedAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
