export type UserAgentMode = 'desktop' | 'mobile' | 'reader';

export type WorkspaceView = 'browser' | 'inspector' | 'bookmarks' | 'history';

export interface HistoryEntry {
  id: string;
  url: string;
  title: string;
  visitedAt: number;
  scriptsEnabled: boolean;
}

export interface BookmarkEntry {
  id: string;
  url: string;
  title: string;
  addedAt: number;
}

export interface RedirectHop {
  from: string;
  to: string;
  status: number;
}

export interface InspectionReport {
  requestedUrl: string;
  finalUrl: string;
  status: number;
  statusText: string;
  durationMs: number;
  sizeBytes: number;
  contentType: string;
  redirects: RedirectHop[];
  headers: Record<string, string>;
  sourcePreview: string;
}
