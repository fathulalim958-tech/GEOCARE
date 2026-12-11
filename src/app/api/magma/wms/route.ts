import { NextRequest, NextResponse } from "next/server";
import { magmaRequestBuffer } from "@/services/magma/http";

const UPSTREAM_WMS_URL =
  "https://vsi.esdm.go.id/data/api/public/geohazard/map-layer/wms";

const ALLOWED_QUERY_PARAMS = [
  "service",
  "request",
  "layers",
  "layer",
  "styles",
  "format",
  "transparent",
  "version",
  "tiled",
  "width",
  "height",
  "srs",
  "bbox",
  "query_layers",
  "info_format",
  "i",
  "j",
] as const;

const ALLOWED_REQUESTS = new Set([
  "getmap",
  "getfeatureinfo",
  "getlegendgraphic",
]);

const ALLOWED_WORKSPACES = ["pmbgi:", "stakeholder_pvmbg:"];

const CACHE_TTL_MS = 3600 * 1000;
const MAX_CACHE_ENTRIES = 500;

interface WmsCacheEntry {
  buffer: Buffer;
  contentType: string;
  expiresAtMs: number;
}

const wmsCache = new Map<string, WmsCacheEntry>();

function isAllowedLayerList(value: string | null): boolean {
  if (!value || !value.trim()) return false;
  const items = value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  if (items.length === 0) return false;
  return items.every((item) =>
    ALLOWED_WORKSPACES.some((prefix) => item.startsWith(prefix))
  );
}

function getCachedEntry(key: string): WmsCacheEntry | null {
  const entry = wmsCache.get(key);
  if (!entry) return null;
  if (entry.expiresAtMs <= Date.now()) {
    wmsCache.delete(key);
    return null;
  }
  // Refresh LRU order
  wmsCache.delete(key);
  wmsCache.set(key, entry);
  return entry;
}

function setCachedEntry(key: string, entry: WmsCacheEntry): void {
  if (wmsCache.has(key)) {
    wmsCache.delete(key);
  } else if (wmsCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = wmsCache.keys().next().value;
    if (oldestKey !== undefined) {
      wmsCache.delete(oldestKey);
    }
  }
  wmsCache.set(key, entry);
}

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const wmsRequest = sp.get("request")?.trim() ?? "";
  const normalizedRequest = wmsRequest.toLowerCase();

  if (!ALLOWED_REQUESTS.has(normalizedRequest)) {
    return NextResponse.json(
      {
        error:
          "WMS request tidak diizinkan. Hanya GetMap, GetFeatureInfo, dan GetLegendGraphic yang diperbolehkan.",
      },
      { status: normalizedRequest === "getcapabilities" ? 403 : 400 }
    );
  }

  const layersParam = sp.get("layers");
  const layerParam = sp.get("layer");
  const queryLayersParam = sp.get("query_layers");

  const hasValidPrimaryLayer =
    isAllowedLayerList(layersParam) || isAllowedLayerList(layerParam);

  if (
    !hasValidPrimaryLayer ||
    (layersParam && !isAllowedLayerList(layersParam)) ||
    (layerParam && !isAllowedLayerList(layerParam)) ||
    (queryLayersParam && !isAllowedLayerList(queryLayersParam))
  ) {
    return NextResponse.json(
      {
        error:
          "Workspace layer WMS tidak diizinkan. Gunakan prefix pmbgi: atau stakeholder_pvmbg:.",
      },
      { status: 403 }
    );
  }

  const upstreamParams = new URLSearchParams();
  for (const key of ALLOWED_QUERY_PARAMS) {
    const val = sp.get(key);
    if (val !== null) {
      upstreamParams.set(key, val);
    }
  }

  const upstreamUrl = `${UPSTREAM_WMS_URL}?${upstreamParams.toString()}`;
  const isCacheable =
    normalizedRequest === "getmap" || normalizedRequest === "getlegendgraphic";
  const cacheKey = upstreamParams.toString();

  if (isCacheable) {
    const cached = getCachedEntry(cacheKey);
    if (cached) {
      return new NextResponse(new Uint8Array(cached.buffer), {
        status: 200,
        headers: {
          "Content-Type": cached.contentType,
          "Cache-Control": "public, max-age=3600",
          "X-Geocare-Wms-Cache": "HIT",
        },
      });
    }
  }

  try {
    const upstream = await magmaRequestBuffer(upstreamUrl, {
      timeoutMs: 15_000,
    });

    if (!upstream.ok) {
      return NextResponse.json(
        { error: `Upstream WMS error (${upstream.status}).` },
        { status: upstream.status >= 400 ? upstream.status : 502 }
      );
    }

    if (isCacheable) {
      setCachedEntry(cacheKey, {
        buffer: upstream.buffer,
        contentType: upstream.contentType,
        expiresAtMs: Date.now() + CACHE_TTL_MS,
      });
    }

    return new NextResponse(new Uint8Array(upstream.buffer), {
      status: 200,
      headers: {
        "Content-Type": upstream.contentType,
        "Cache-Control": isCacheable ? "public, max-age=3600" : "no-store",
        "X-Geocare-Wms-Cache": isCacheable ? "MISS" : "BYPASS",
      },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal menghubungi server WMS PVMBG.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
