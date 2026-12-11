import dns from "node:dns";
import https from "node:https";

interface DnsCacheEntry {
  ip: string;
  expiresAtMs: number;
}

const dnsFallbackCache = new Map<string, DnsCacheEntry>();

async function resolveWithFallbackDns(hostname: string): Promise<string> {
  const now = Date.now();
  const cached = dnsFallbackCache.get(hostname);
  if (cached && cached.expiresAtMs > now) {
    return cached.ip;
  }

  try {
    const sysResult = await dns.promises.lookup(hostname, { family: 4 });
    dnsFallbackCache.set(hostname, {
      ip: sysResult.address,
      expiresAtMs: now + 5 * 60_000,
    });
    return sysResult.address;
  } catch {
    const resolver = new dns.Resolver();
    resolver.setServers(["1.1.1.1", "8.8.8.8"]);
    const addrs = await new Promise<string[]>((resolve, reject) => {
      resolver.resolve4(hostname, (err, addresses) => {
        if (err || !addresses?.length) {
          reject(err || new Error(`DNS resolution failed for ${hostname}`));
          return;
        }
        resolve(addresses);
      });
    });
    dnsFallbackCache.set(hostname, {
      ip: addrs[0],
      expiresAtMs: now + 5 * 60_000,
    });
    return addrs[0];
  }
}

export interface MagmaHttpResult<T> {
  status: number;
  ok: boolean;
  data: T | null;
}

export interface MagmaBufferResult {
  status: number;
  ok: boolean;
  contentType: string;
  buffer: Buffer;
}

export async function magmaRequestBuffer(
  rawUrl: string,
  options: {
    method?: "GET" | "POST";
    headers?: Record<string, string>;
    timeoutMs?: number;
  } = {}
): Promise<MagmaBufferResult> {
  const url = new URL(rawUrl);
  const timeoutMs = options.timeoutMs ?? 15_000;
  const method = options.method ?? "GET";

  const targetIp = await resolveWithFallbackDns(url.hostname);

  return new Promise<MagmaBufferResult>((resolve, reject) => {
    const req = https.request(
      {
        host: targetIp,
        port: url.port ? Number(url.port) : 443,
        servername: url.hostname,
        method,
        path: `${url.pathname}${url.search}`,
        headers: {
          Host: url.host,
          Accept: "*/*",
          "User-Agent": "GEOCARE-MagmaClient/2.0",
          ...(options.headers ?? {}),
        },
        timeout: timeoutMs,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () => {
          const status = res.statusCode ?? 500;
          const contentTypeHeader = res.headers["content-type"];
          const contentType = Array.isArray(contentTypeHeader)
            ? contentTypeHeader[0]
            : contentTypeHeader ?? "application/octet-stream";

          resolve({
            status,
            ok: status >= 200 && status < 300,
            contentType,
            buffer: Buffer.concat(chunks),
          });
        });
      }
    );

    req.on("timeout", () => {
      req.destroy(new Error(`Timeout after ${timeoutMs}ms contacting MAGMA WMS.`));
    });
    req.on("error", (err) => {
      reject(err);
    });
    req.end();
  });
}

// Strict-TLS HTTPS request with automatic public DNS fallback when local /etc/resolv.conf fails on vsi.esdm.go.id.
export async function magmaRequestJson<T>(
  rawUrl: string,
  options: {
    method?: "GET" | "POST";
    headers?: Record<string, string>;
    timeoutMs?: number;
  } = {}
): Promise<MagmaHttpResult<T>> {
  const url = new URL(rawUrl);
  const timeoutMs = options.timeoutMs ?? 12_000;
  const method = options.method ?? "GET";

  const targetIp = await resolveWithFallbackDns(url.hostname);

  return new Promise<MagmaHttpResult<T>>((resolve, reject) => {
    const req = https.request(
      {
        host: targetIp,
        port: url.port ? Number(url.port) : 443,
        servername: url.hostname,
        method,
        path: `${url.pathname}${url.search}`,
        headers: {
          Host: url.host,
          Accept: "application/json",
          "User-Agent": "GEOCARE-MagmaClient/2.0",
          ...(options.headers ?? {}),
        },
        timeout: timeoutMs,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () => {
          const status = res.statusCode ?? 500;
          const rawBody = Buffer.concat(chunks).toString("utf8");
          let parsed: T | null = null;
          try {
            parsed = rawBody ? (JSON.parse(rawBody) as T) : null;
          } catch {
            parsed = null;
          }
          resolve({
            status,
            ok: status >= 200 && status < 300,
            data: parsed,
          });
        });
      }
    );

    req.on("timeout", () => {
      req.destroy(new Error(`Timeout after ${timeoutMs}ms contacting MAGMA API.`));
    });
    req.on("error", (err) => {
      reject(err);
    });
    req.end();
  });
}
