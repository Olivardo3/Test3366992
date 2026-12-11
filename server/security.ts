import dns from 'node:dns/promises';
import net from 'node:net';

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  'metadata',
  'metadata.google.internal',
  'metadata.goog',
]);

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let result = 0;
  for (const part of parts) {
    if (!/^\d+$/.test(part)) return null;
    const num = Number(part);
    if (num < 0 || num > 255) return null;
    result = (result << 8) | num;
  }
  return result >>> 0;
}

function inCidr4(ipInt: number, baseStr: string, prefixLen: number): boolean {
  const baseInt = ipv4ToInt(baseStr);
  if (baseInt === null) return false;
  const mask = prefixLen === 0 ? 0 : (~0 << (32 - prefixLen)) >>> 0;
  return (ipInt & mask) === (baseInt & mask);
}

function isBlockedIpv4(ip: string): boolean {
  const ipInt = ipv4ToInt(ip);
  if (ipInt === null) return true;

  const blockedRanges: Array<[string, number]> = [
    ['0.0.0.0', 8],       // Current network
    ['10.0.0.0', 8],      // Private RFC1918
    ['100.64.0.0', 10],   // Shared Address Space (CGNAT)
    ['127.0.0.0', 8],     // Loopback
    ['169.254.0.0', 16],  // Link-local & cloud metadata
    ['172.16.0.0', 12],   // Private RFC1918
    ['192.0.0.0', 24],    // IETF Protocol Assignments
    ['192.0.2.0', 24],    // TEST-NET-1
    ['192.168.0.0', 16],  // Private RFC1918
    ['198.18.0.0', 15],   // Benchmarking
    ['198.51.100.0', 24], // TEST-NET-2
    ['203.0.113.0', 24],  // TEST-NET-3
    ['224.0.0.0', 4],     // Multicast
    ['240.0.0.0', 4],     // Reserved / Broadcast
  ];

  return blockedRanges.some(([base, prefix]) => inCidr4(ipInt, base, prefix));
}

function expandIpv6(ip: string): number[] | null {
  const zoneIdx = ip.indexOf('%');
  const clean = zoneIdx >= 0 ? ip.slice(0, zoneIdx) : ip;
  const parts = clean.split('::');
  if (parts.length > 2) return null;

  const parseGroupList = (str: string): number[] | null => {
    if (!str) return [];
    const tokens = str.split(':');
    const nums: number[] = [];
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];
      if (token.includes('.')) {
        if (i !== tokens.length - 1) return null;
        const v4Int = ipv4ToInt(token);
        if (v4Int === null) return null;
        nums.push((v4Int >>> 16) & 0xffff, v4Int & 0xffff);
      } else {
        if (!/^[0-9a-fA-F]{1,4}$/.test(token)) return null;
        nums.push(parseInt(token, 16));
      }
    }
    return nums;
  };

  if (parts.length === 1) {
    const groups = parseGroupList(parts[0]);
    if (!groups || groups.length !== 8) return null;
    return groups;
  }

  const head = parseGroupList(parts[0]);
  const tail = parseGroupList(parts[1]);
  if (!head || !tail) return null;
  const missing = 8 - (head.length + tail.length);
  if (missing < 1) return null;
  return [...head, ...new Array<number>(missing).fill(0), ...tail];
}

function isBlockedIpv6(ip: string): boolean {
  const groups = expandIpv6(ip);
  if (!groups) return true;

  // :: (unspecified)
  if (groups.every((g) => g === 0)) return true;
  // ::1 (loopback)
  if (groups.slice(0, 7).every((g) => g === 0) && groups[7] === 1) return true;
  // ::ffff:0:0/96 (IPv4-mapped IPv6)
  if (
    groups[0] === 0 &&
    groups[1] === 0 &&
    groups[2] === 0 &&
    groups[3] === 0 &&
    groups[4] === 0 &&
    groups[5] === 0xffff
  ) {
    const v4 = `${(groups[6] >>> 8) & 0xff}.${groups[6] & 0xff}.${(groups[7] >>> 8) & 0xff}.${groups[7] & 0xff}`;
    return isBlockedIpv4(v4);
  }
  // ::/96 (deprecated IPv4-compatible)
  if (groups.slice(0, 6).every((g) => g === 0)) {
    const v4 = `${(groups[6] >>> 8) & 0xff}.${groups[6] & 0xff}.${(groups[7] >>> 8) & 0xff}.${groups[7] & 0xff}`;
    return isBlockedIpv4(v4);
  }
  // 64:ff9b::/96 (NAT64)
  if (groups[0] === 0x0064 && groups[1] === 0xff9b && groups.slice(2, 6).every((g) => g === 0)) {
    const v4 = `${(groups[6] >>> 8) & 0xff}.${groups[6] & 0xff}.${(groups[7] >>> 8) & 0xff}.${groups[7] & 0xff}`;
    return isBlockedIpv4(v4);
  }
  // fc00::/7 (Unique local)
  if ((groups[0] & 0xfe00) === 0xfc00) return true;
  // fe80::/10 (Link-local)
  if ((groups[0] & 0xffc0) === 0xfe80) return true;
  // ff00::/8 (Multicast)
  if ((groups[0] & 0xff00) === 0xff00) return true;
  // 100::/64 (Discard-only)
  if (groups[0] === 0x0100 && groups[1] === 0 && groups[2] === 0 && groups[3] === 0) return true;
  // 2001:db8::/32 (Documentation)
  if (groups[0] === 0x2001 && groups[1] === 0x0db8) return true;

  return false;
}

export function isPrivateOrReservedIp(ip: string): boolean {
  const family = net.isIP(ip);
  if (family === 4) return isBlockedIpv4(ip);
  if (family === 6) return isBlockedIpv6(ip);
  return true;
}

export class ProxyPolicyError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'ProxyPolicyError';
    this.statusCode = statusCode;
  }
}

export async function validateTargetUrl(rawUrl: string): Promise<URL> {
  if (!rawUrl || typeof rawUrl !== 'string') {
    throw new ProxyPolicyError('A valid target URL is required.', 400);
  }

  let trimmed = rawUrl.trim();
  if (trimmed.length > 4096) {
    throw new ProxyPolicyError('Target URL exceeds maximum allowed length.', 400);
  }

  if (!/^https?:\/\//i.test(trimmed)) {
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
      throw new ProxyPolicyError('Only HTTP and HTTPS protocols are supported.', 400);
    }
    trimmed = `https://${trimmed}`;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new ProxyPolicyError('The provided URL is malformed.', 400);
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new ProxyPolicyError('Only HTTP and HTTPS protocols are supported.', 400);
  }

  if (parsed.username || parsed.password) {
    throw new ProxyPolicyError('URLs with embedded credentials are not permitted.', 400);
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !host ||
    BLOCKED_HOSTNAMES.has(host) ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    throw new ProxyPolicyError('Access to local or internal network hosts is restricted.', 403);
  }

  const ipFamily = net.isIP(host);
  if (ipFamily !== 0) {
    if (isPrivateOrReservedIp(host)) {
      throw new ProxyPolicyError('Access to private or reserved IP ranges is restricted.', 403);
    }
    return parsed;
  }

  let records: Array<{ address: string; family: number }>;
  try {
    records = await dns.lookup(host, { all: true, verbatim: true });
  } catch {
    throw new ProxyPolicyError(`Could not resolve host "${host}".`, 502);
  }

  if (!records || records.length === 0) {
    throw new ProxyPolicyError(`No DNS records found for "${host}".`, 502);
  }

  for (const record of records) {
    if (isPrivateOrReservedIp(record.address)) {
      throw new ProxyPolicyError('Target host resolves to a restricted network address.', 403);
    }
  }

  return parsed;
}

export interface RedirectHop {
  from: string;
  to: string;
  status: number;
}

export interface SafeFetchResult {
  finalUrl: string;
  status: number;
  statusText: string;
  headers: Record<string, string>;
  body: Buffer;
  durationMs: number;
  redirects: RedirectHop[];
}

const USER_AGENTS: Record<string, string> = {
  desktop:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  mobile:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
  reader: 'RelayProxy/1.0 (+https://localhost; Web Reader)',
};

export function resolveUserAgent(uaMode?: string): string {
  if (uaMode && uaMode in USER_AGENTS) {
    return USER_AGENTS[uaMode];
  }
  return USER_AGENTS.desktop;
}

export async function safeFetch(
  rawUrl: string,
  options: {
    method?: string;
    body?: string | Buffer;
    contentType?: string;
    uaMode?: string;
    accept?: string;
    maxBytes?: number;
    timeoutMs?: number;
  } = {}
): Promise<SafeFetchResult> {
  const maxBytes = options.maxBytes ?? 12 * 1024 * 1024;
  const timeoutMs = options.timeoutMs ?? 15000;
  const startTime = Date.now();
  const redirects: RedirectHop[] = [];

  let currentUrl = await validateTargetUrl(rawUrl);
  let method = (options.method || 'GET').toUpperCase();
  let reqBody = options.body;

  for (let hop = 0; hop <= 6; hop++) {
    const reqHeaders: Record<string, string> = {
      'User-Agent': resolveUserAgent(options.uaMode),
      Accept:
        options.accept ||
        'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.9',
    };

    if (options.contentType && reqBody && method !== 'GET' && method !== 'HEAD') {
      reqHeaders['Content-Type'] = options.contentType;
    }

    let response: Response;
    try {
      response = await fetch(currentUrl.toString(), {
        method,
        headers: reqHeaders,
        body: method !== 'GET' && method !== 'HEAD' ? (reqBody as BodyInit | undefined) : undefined,
        redirect: 'manual',
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      const msg = err instanceof Error && err.name === 'TimeoutError'
        ? 'Upstream request timed out.'
        : 'Failed to connect to the upstream server.';
      throw new ProxyPolicyError(msg, 504);
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (location && hop < 6) {
        let nextUrl: URL;
        try {
          nextUrl = new URL(location, currentUrl);
        } catch {
          throw new ProxyPolicyError('Upstream server returned an invalid redirect location.', 502);
        }

        const validatedNext = await validateTargetUrl(nextUrl.toString());
        redirects.push({
          from: currentUrl.toString(),
          to: validatedNext.toString(),
          status: response.status,
        });

        // 301/302/303 convert POST to GET per HTTP spec
        if (response.status === 301 || response.status === 302 || response.status === 303) {
          method = 'GET';
          reqBody = undefined;
        }
        currentUrl = validatedNext;
        continue;
      }
    }

    const headerMap: Record<string, string> = {};
    response.headers.forEach((value, key) => {
      headerMap[key.toLowerCase()] = value;
    });

    const contentLength = Number(headerMap['content-length'] || 0);
    if (contentLength > maxBytes) {
      throw new ProxyPolicyError(
        `Response exceeds maximum allowed size (${Math.round(maxBytes / (1024 * 1024))} MB).`,
        413
      );
    }

    const chunks: Uint8Array[] = [];
    let totalBytes = 0;

    if (response.body) {
      const reader = response.body.getReader();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            totalBytes += value.byteLength;
            if (totalBytes > maxBytes) {
              await reader.cancel();
              throw new ProxyPolicyError(
                `Response stream exceeded maximum allowed size (${Math.round(maxBytes / (1024 * 1024))} MB).`,
                413
              );
            }
            chunks.push(value);
          }
        }
      } catch (err) {
        if (err instanceof ProxyPolicyError) throw err;
        throw new ProxyPolicyError('Connection interrupted while reading upstream response.', 502);
      }
    }

    return {
      finalUrl: currentUrl.toString(),
      status: response.status,
      statusText: response.statusText || '',
      headers: headerMap,
      body: Buffer.concat(chunks),
      durationMs: Date.now() - startTime,
      redirects,
    };
  }

  throw new ProxyPolicyError('Too many redirects from upstream server.', 508);
}
