import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { ProxyPolicyError, safeFetch } from './server/security.ts';
import { rewriteCss, rewriteHtml } from './server/rewriter.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

function buildTargetFromFormGet(query: express.Request['query']): string | null {
  const baseTarget = typeof query.__proxy_target === 'string' ? query.__proxy_target : null;
  if (!baseTarget) return null;

  try {
    const parsed = new URL(baseTarget);
    for (const [key, value] of Object.entries(query)) {
      if (key === '__proxy_target' || key === 'scripts' || key === 'ua') continue;
      if (typeof value === 'string') {
        parsed.searchParams.set(key, value);
      } else if (Array.isArray(value)) {
        parsed.searchParams.delete(key);
        for (const item of value) {
          if (typeof item === 'string') parsed.searchParams.append(key, item);
        }
      }
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function renderProxyErrorHtml(targetUrl: string, message: string, status: number): string {
  const esc = (s: string) =>
    s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Proxy Error (${status})</title>
    <style>
      body {
        margin: 0;
        min-height: 100vh;
        display: flex;
        align-items: center;
        justify-content: center;
        background: #f8fafc;
        color: #0f172a;
        font-family: system-ui, -apple-system, sans-serif;
        padding: 24px;
      }
      .card {
        max-width: 520px;
        width: 100%;
        background: #ffffff;
        border: 1px solid #e2e8f0;
        border-radius: 12px;
        padding: 28px;
      }
      .code {
        font-family: ui-monospace, SFMono-Regular, monospace;
        font-size: 13px;
        color: #dc2626;
        margin-bottom: 8px;
      }
      h1 {
        margin: 0 0 8px 0;
        font-size: 20px;
        font-weight: 600;
      }
      p {
        margin: 0 0 16px 0;
        font-size: 14px;
        line-height: 1.6;
        color: #475569;
      }
      .target {
        font-family: ui-monospace, SFMono-Regular, monospace;
        font-size: 12px;
        background: #f1f5f9;
        padding: 10px 12px;
        border-radius: 8px;
        word-break: break-all;
        color: #334155;
      }
    </style>
  </head>
  <body>
    <div class="card">
      <div class="code">HTTP ${status}</div>
      <h1>Unable to reach target page</h1>
      <p>${esc(message)}</p>
      <div class="target">${esc(targetUrl || 'No URL provided')}</div>
    </div>
    <script>
      try {
        window.parent.postMessage({
          type: 'RELAY_PAGE_ERROR',
          url: ${JSON.stringify(targetUrl)},
          status: ${status},
          message: ${JSON.stringify(message)}
        }, '*');
      } catch (e) {}
    </script>
  </body>
</html>`;
}

function sendSafeDocumentHeaders(
  res: express.Response,
  contentType: string,
  scriptsEnabled: boolean
) {
  res.setHeader('Content-Type', contentType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader(
    'Content-Security-Policy',
    scriptsEnabled ? 'sandbox allow-scripts allow-forms;' : 'sandbox allow-forms;'
  );
}

function sendSafeAssetHeaders(res: express.Response, contentType: string) {
  res.setHeader('Content-Type', contentType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'none'; style-src 'unsafe-inline'; img-src * data: blob:; font-src * data:;"
  );
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Main page proxy endpoint (GET and proxied form POST)
  app.all('/api/proxy', async (req, res) => {
    const formTarget = buildTargetFromFormGet(req.query);
    const rawUrl =
      formTarget ||
      (typeof req.query.url === 'string' ? req.query.url : '');
    const scriptsEnabled = req.query.scripts !== '0';
    const uaMode = typeof req.query.ua === 'string' ? req.query.ua : 'desktop';

    if (!rawUrl) {
      res.status(400);
      sendSafeDocumentHeaders(res, 'text/html; charset=utf-8', true);
      res.send(renderProxyErrorHtml('', 'Please provide a target URL.', 400));
      return;
    }

    try {
      let outboundBody: string | undefined;
      let outboundContentType: string | undefined;
      if (req.method === 'POST' && req.body && typeof req.body === 'object') {
        const params = new URLSearchParams();
        for (const [k, v] of Object.entries(req.body as Record<string, unknown>)) {
          if (typeof v === 'string') params.append(k, v);
        }
        outboundBody = params.toString();
        outboundContentType = 'application/x-www-form-urlencoded';
      }

      const result = await safeFetch(rawUrl, {
        method: req.method === 'POST' ? 'POST' : 'GET',
        body: outboundBody,
        contentType: outboundContentType,
        uaMode,
        maxBytes: 12 * 1024 * 1024,
      });

      const contentType = result.headers['content-type'] || 'application/octet-stream';
      const lowerType = contentType.toLowerCase();

      if (lowerType.includes('text/html') || lowerType.includes('application/xhtml+xml')) {
        const htmlText = result.body.toString('utf-8');
        const rewritten = rewriteHtml(htmlText, result.finalUrl, {
          scriptsEnabled,
          uaMode,
        });
        res.status(result.status);
        sendSafeDocumentHeaders(res, 'text/html; charset=utf-8', scriptsEnabled);
        res.send(rewritten);
        return;
      }

      if (lowerType.includes('text/css')) {
        const rewritten = rewriteCss(result.body.toString('utf-8'), result.finalUrl);
        res.status(result.status);
        sendSafeAssetHeaders(res, 'text/css; charset=utf-8');
        res.send(rewritten);
        return;
      }

      if (
        lowerType.startsWith('text/plain') ||
        lowerType.includes('application/json') ||
        lowerType.includes('application/xml') ||
        lowerType.includes('image/svg+xml')
      ) {
        res.status(result.status);
        sendSafeDocumentHeaders(
          res,
          lowerType.includes('image/svg+xml') && !scriptsEnabled
            ? 'text/plain; charset=utf-8'
            : contentType,
          scriptsEnabled
        );
        res.send(result.body);
        return;
      }

      res.status(result.status);
      sendSafeDocumentHeaders(res, contentType, false);
      res.send(result.body);
    } catch (err) {
      const status = err instanceof ProxyPolicyError ? err.statusCode : 502;
      const message =
        err instanceof ProxyPolicyError
          ? err.message
          : 'An unexpected error occurred while fetching the page.';
      res.status(status);
      sendSafeDocumentHeaders(res, 'text/html; charset=utf-8', true);
      res.send(renderProxyErrorHtml(rawUrl, message, status));
    }
  });

  // Sub-resource proxy endpoint (CSS, images, fonts, scripts)
  app.get('/api/asset', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    if (!rawUrl) {
      res.status(400).send('Missing asset url');
      return;
    }

    try {
      const result = await safeFetch(rawUrl, {
        method: 'GET',
        accept: '*/*',
        maxBytes: 12 * 1024 * 1024,
      });

      const contentType = result.headers['content-type'] || 'application/octet-stream';
      const lowerType = contentType.toLowerCase();

      if (lowerType.includes('text/html') || lowerType.includes('application/xhtml+xml')) {
        res.status(result.status);
        sendSafeAssetHeaders(res, 'text/plain; charset=utf-8');
        res.send(result.body);
        return;
      }

      if (lowerType.includes('text/css')) {
        const rewritten = rewriteCss(result.body.toString('utf-8'), result.finalUrl);
        res.status(result.status);
        sendSafeAssetHeaders(res, 'text/css; charset=utf-8');
        res.send(rewritten);
        return;
      }

      res.status(result.status);
      sendSafeAssetHeaders(res, contentType);
      res.send(result.body);
    } catch (err) {
      const status = err instanceof ProxyPolicyError ? err.statusCode : 502;
      const message = err instanceof ProxyPolicyError ? err.message : 'Asset fetch failed';
      res.status(status).type('text/plain').send(message);
    }
  });

  // HTTP Header, Redirect, Timing & Source Inspector endpoint
  app.get('/api/inspect', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    const uaMode = typeof req.query.ua === 'string' ? req.query.ua : 'desktop';

    if (!rawUrl) {
      res.status(400).json({ error: 'A target URL is required.' });
      return;
    }

    try {
      const result = await safeFetch(rawUrl, {
        method: 'GET',
        uaMode,
        maxBytes: 4 * 1024 * 1024,
      });

      const contentType = result.headers['content-type'] || 'unknown';
      const isText =
        contentType.includes('text/') ||
        contentType.includes('json') ||
        contentType.includes('xml') ||
        contentType.includes('javascript');

      const sourcePreview = isText
        ? result.body.toString('utf-8').slice(0, 60000)
        : `[Binary payload: ${contentType}, ${result.body.byteLength} bytes]`;

      // Redact set-cookie values in JSON inspection summary if present
      const safeHeaders: Record<string, string> = {};
      for (const [k, v] of Object.entries(result.headers)) {
        safeHeaders[k] = k === 'set-cookie' ? '[stripped by proxy]' : v;
      }

      res.json({
        requestedUrl: rawUrl,
        finalUrl: result.finalUrl,
        status: result.status,
        statusText: result.statusText,
        durationMs: result.durationMs,
        sizeBytes: result.body.byteLength,
        contentType,
        redirects: result.redirects,
        headers: safeHeaders,
        sourcePreview,
      });
    } catch (err) {
      const status = err instanceof ProxyPolicyError ? err.statusCode : 502;
      const message =
        err instanceof ProxyPolicyError ? err.message : 'Failed to inspect target URL.';
      res.status(status).json({ error: message, status });
    }
  });

  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Relay proxy server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Relay proxy server:', err);
  process.exit(1);
});
