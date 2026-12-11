import * as cheerio from 'cheerio';

export interface RewriteOptions {
  scriptsEnabled: boolean;
  uaMode: string;
}

function resolveHttpUrl(raw: string | undefined, baseUrl: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (
    !trimmed ||
    trimmed.startsWith('#') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('mailto:') ||
    trimmed.startsWith('tel:') ||
    trimmed.startsWith('javascript:') ||
    trimmed.startsWith('about:')
  ) {
    return null;
  }
  try {
    const resolved = new URL(trimmed, baseUrl);
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') {
      return null;
    }
    return resolved.toString();
  } catch {
    return null;
  }
}

function makeProxyHref(targetUrl: string, options: RewriteOptions): string {
  const params = new URLSearchParams({
    url: targetUrl,
    scripts: options.scriptsEnabled ? '1' : '0',
    ua: options.uaMode,
  });
  return `/api/proxy?${params.toString()}`;
}

function makeAssetHref(targetUrl: string): string {
  const params = new URLSearchParams({ url: targetUrl });
  return `/api/asset?${params.toString()}`;
}

export function rewriteCss(cssText: string, baseUrl: string): string {
  // Rewrite @import "..." and @import '...'
  let out = cssText.replace(
    /@import\s+(?:url\(\s*)?(['"])([^'"]+)\1\s*\)?/gi,
    (match, quote, rawTarget) => {
      const resolved = resolveHttpUrl(rawTarget, baseUrl);
      if (!resolved) return match;
      return `@import ${quote}${makeAssetHref(resolved)}${quote}`;
    }
  );

  // Rewrite url(...)
  out = out.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi, (match, quote, rawTarget) => {
    const resolved = resolveHttpUrl(rawTarget, baseUrl);
    if (!resolved) return match;
    const q = quote || '';
    return `url(${q}${makeAssetHref(resolved)}${q})`;
  });

  return out;
}

function rewriteSrcset(srcsetValue: string, baseUrl: string): string {
  return srcsetValue
    .split(',')
    .map((entry) => {
      const trimmed = entry.trim();
      if (!trimmed) return trimmed;
      const parts = trimmed.split(/\s+/);
      const rawUrl = parts[0];
      const descriptor = parts.slice(1).join(' ');
      const resolved = resolveHttpUrl(rawUrl, baseUrl);
      if (!resolved) return trimmed;
      return descriptor ? `${makeAssetHref(resolved)} ${descriptor}` : makeAssetHref(resolved);
    })
    .join(', ');
}

export function rewriteHtml(html: string, baseUrl: string, options: RewriteOptions): string {
  const $ = cheerio.load(html);

  let effectiveBase = baseUrl;
  const baseEl = $('base[href]').first();
  if (baseEl.length) {
    const candidate = resolveHttpUrl(baseEl.attr('href'), baseUrl);
    if (candidate) {
      effectiveBase = candidate;
    }
    baseEl.remove();
  }

  // Strip framing/CSP meta tags that block rendering inside sandboxed preview
  $('meta[http-equiv]').each((_, el) => {
    const val = ($(el).attr('http-equiv') || '').toLowerCase();
    if (
      val === 'content-security-policy' ||
      val === 'content-security-policy-report-only' ||
      val === 'x-frame-options'
    ) {
      $(el).remove();
    }
  });

  // Remove SRI integrity checks since proxied responses pass through Relay
  $('[integrity]').removeAttr('integrity');

  // Rewrite navigation links
  $('a[href], area[href]').each((_, el) => {
    const raw = $(el).attr('href');
    if (raw && raw.trim().toLowerCase().startsWith('javascript:')) {
      if (!options.scriptsEnabled) {
        $(el).attr('href', '#');
      }
      return;
    }
    const resolved = resolveHttpUrl(raw, effectiveBase);
    if (resolved) {
      $(el).attr('href', makeProxyHref(resolved, options));
      const target = ($(el).attr('target') || '').toLowerCase();
      if (target === '_top' || target === '_parent' || target === '_blank') {
        $(el).attr('target', '_self');
      }
    }
  });

  // Rewrite forms so submissions stay inside the proxy
  $('form').each((_, el) => {
    const rawAction = $(el).attr('action') || effectiveBase;
    const resolved = resolveHttpUrl(rawAction, effectiveBase) || effectiveBase;
    const method = ($(el).attr('method') || 'GET').toUpperCase();
    const target = ($(el).attr('target') || '').toLowerCase();
    if (target === '_top' || target === '_parent' || target === '_blank') {
      $(el).attr('target', '_self');
    }

    if (method === 'GET') {
      $(el).attr('action', '/api/proxy');
      $(el).prepend(
        `<input type="hidden" name="__proxy_target" value="${escapeAttr(resolved)}" />` +
          `<input type="hidden" name="scripts" value="${options.scriptsEnabled ? '1' : '0'}" />` +
          `<input type="hidden" name="ua" value="${escapeAttr(options.uaMode)}" />`
      );
    } else {
      $(el).attr('action', makeProxyHref(resolved, options));
    }
  });

  // Rewrite stylesheet / icon / preload links
  $('link[href]').each((_, el) => {
    const rel = ($(el).attr('rel') || '').toLowerCase();
    const resolved = resolveHttpUrl($(el).attr('href'), effectiveBase);
    if (!resolved) return;

    if (rel === 'canonical' || rel === 'alternate') return;
    $(el).attr('href', makeAssetHref(resolved));
  });

  // Rewrite media sources
  $('img[src], source[src], video[src], audio[src], track[src], embed[src], input[src]').each(
    (_, el) => {
      const resolved = resolveHttpUrl($(el).attr('src'), effectiveBase);
      if (resolved) {
        $(el).attr('src', makeAssetHref(resolved));
      }
    }
  );

  $('img[srcset], source[srcset]').each((_, el) => {
    const srcset = $(el).attr('srcset');
    if (srcset) {
      $(el).attr('srcset', rewriteSrcset(srcset, effectiveBase));
    }
  });

  $('video[poster]').each((_, el) => {
    const resolved = resolveHttpUrl($(el).attr('poster'), effectiveBase);
    if (resolved) {
      $(el).attr('poster', makeAssetHref(resolved));
    }
  });

  // Nested frames route through proxy
  $('iframe[src], frame[src]').each((_, el) => {
    const resolved = resolveHttpUrl($(el).attr('src'), effectiveBase);
    if (resolved) {
      $(el).attr('src', makeProxyHref(resolved, options));
    }
  });

  // Inline <style> blocks and style="" attributes
  $('style').each((_, el) => {
    const css = $(el).html();
    if (css) {
      $(el).html(rewriteCss(css, effectiveBase));
    }
  });

  $('[style]').each((_, el) => {
    const inlineCss = $(el).attr('style');
    if (inlineCss && inlineCss.toLowerCase().includes('url(')) {
      $(el).attr('style', rewriteCss(inlineCss, effectiveBase));
    }
  });

  if (!options.scriptsEnabled) {
    // Strip all scripts and inline event handlers in Safe Mode
    $('script').remove();
    $('*').each((_, el) => {
      const attribs = 'attribs' in el ? el.attribs : undefined;
      if (!attribs) return;
      for (const attrName of Object.keys(attribs)) {
        if (attrName.toLowerCase().startsWith('on')) {
          $(el).removeAttr(attrName);
        }
      }
    });
  } else {
    $('script[src]').each((_, el) => {
      const resolved = resolveHttpUrl($(el).attr('src'), effectiveBase);
      if (resolved) {
        $(el).attr('src', makeAssetHref(resolved));
      }
    });

    // Inject lightweight parent-sync bridge script (isolated inside iframe sandbox)
    const bridgeScript = buildBridgeScript(baseUrl, options);
    const head = $('head');
    if (head.length) {
      head.prepend(bridgeScript);
    } else {
      $.root().prepend(bridgeScript);
    }
  }

  return $.html();
}

function escapeAttr(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function buildBridgeScript(baseUrl: string, options: RewriteOptions): string {
  const configJson = JSON.stringify({
    originalUrl: baseUrl,
    scripts: options.scriptsEnabled ? '1' : '0',
    ua: options.uaMode,
  }).replace(/</g, '\\u003c');

  return `<script data-relay-bridge="1">
(function() {
  var cfg = ${configJson};
  function notifyParent() {
    try {
      window.parent.postMessage({
        type: 'RELAY_PAGE_INFO',
        url: cfg.originalUrl,
        title: document.title || cfg.originalUrl
      }, '*');
    } catch (e) {}
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', notifyParent);
  } else {
    notifyParent();
  }
  window.addEventListener('load', notifyParent);

  function toAssetUrl(input) {
    if (typeof input !== 'string') return input;
    if (!input || input.indexOf('/api/') === 0 || input.indexOf('data:') === 0 || input.indexOf('blob:') === 0) {
      return input;
    }
    try {
      var resolved = new URL(input, cfg.originalUrl);
      if (resolved.protocol === 'http:' || resolved.protocol === 'https:') {
        return '/api/asset?url=' + encodeURIComponent(resolved.toString());
      }
    } catch (e) {}
    return input;
  }

  function toProxyUrl(input) {
    if (typeof input !== 'string') return input;
    if (!input || input.indexOf('/api/') === 0) return input;
    try {
      var resolved = new URL(input, cfg.originalUrl);
      if (resolved.protocol === 'http:' || resolved.protocol === 'https:') {
        return '/api/proxy?url=' + encodeURIComponent(resolved.toString()) + '&scripts=' + cfg.scripts + '&ua=' + encodeURIComponent(cfg.ua);
      }
    } catch (e) {}
    return input;
  }

  window.open = function(u) {
    if (u) {
      window.location.href = toProxyUrl(String(u));
    }
    return null;
  };

  if (typeof window.fetch === 'function') {
    var origFetch = window.fetch.bind(window);
    window.fetch = function(input, init) {
      if (typeof input === 'string') {
        return origFetch(toAssetUrl(input), init);
      }
      return origFetch(input, init);
    };
  }
})();
</script>`;
}
