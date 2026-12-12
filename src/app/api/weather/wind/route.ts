import { NextRequest, NextResponse } from "next/server";

export interface WindVectorPoint {
  latitude: number;
  longitude: number;
  speedKmh: number;
  fromDeg: number; // Meteorological direction wind blows FROM (0-359)
  toDeg: number; // Direction wind blows TOWARD (0-359)
  fromLabel: string;
  toLabel: string;
  gustsKmh: number | null;
  time: string;
}

const COMPASS_LABELS = [
  "Utara",
  "Timur Laut",
  "Timur",
  "Tenggara",
  "Selatan",
  "Barat Daya",
  "Barat",
  "Barat Laut",
] as const;

function degToLabel(deg: number): string {
  const idx = Math.round(((deg % 360) + 360) / 45) % 8;
  return COMPASS_LABELS[idx];
}

// 24 representative grid points spanning the Indonesian archipelago
const INDONESIA_GRID_POINTS: [number, number][] = [
  // Sumatra
  [3.6, 98.7],
  [0.5, 101.4],
  [-0.9, 100.4],
  [-3.8, 102.3],
  [-5.4, 105.3],
  // Java & Bali & Nusa Tenggara
  [-6.2, 106.8],
  [-7.0, 107.6],
  [-7.8, 110.4],
  [-7.3, 112.7],
  [-8.6, 115.2],
  [-8.6, 116.1],
  [-8.5, 119.9],
  [-10.2, 123.6],
  // Kalimantan
  [0.0, 109.3],
  [-3.3, 114.6],
  [-1.2, 116.8],
  [2.1, 117.5],
  // Sulawesi
  [-5.1, 119.4],
  [-0.9, 119.9],
  [1.5, 124.8],
  [-4.0, 122.5],
  // Maluku & Papua
  [-3.7, 128.2],
  [0.8, 127.4],
  [-2.5, 140.7],
];

interface CachedWind {
  expiresAt: number;
  payload: unknown;
}

const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const windCache = new Map<string, CachedWind>();

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const mode = searchParams.get("mode") || "point";

  let coords: [number, number][];
  let cacheKey: string;

  if (mode === "indonesia") {
    coords = INDONESIA_GRID_POINTS;
    cacheKey = "indonesia-grid-v1";
  } else {
    const lat = Number(searchParams.get("lat"));
    const lng = Number(searchParams.get("lng"));
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      return NextResponse.json(
        { error: "Parameter koordinat lat/lng tidak valid." },
        { status: 400 }
      );
    }
    const rLat = Number(lat.toFixed(2));
    const rLng = Number(lng.toFixed(2));
    coords = [[rLat, rLng]];
    cacheKey = `pt:${rLat},${rLng}`;
  }

  const cached = windCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return NextResponse.json(cached.payload);
  }

  try {
    const latParam = coords.map((c) => c[0]).join(",");
    const lngParam = coords.map((c) => c[1]).join(",");
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${latParam}&longitude=${lngParam}&current=wind_speed_10m,wind_direction_10m,wind_gusts_10m&wind_speed_unit=kmh`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);

    const res = await fetch(url, {
      signal: controller.signal,
      cache: "no-store",
    });
    clearTimeout(timeoutId);

    if (!res.ok) {
      return NextResponse.json({
        status: "UNAVAILABLE",
        points: [],
        source: "Open-Meteo API",
        error: `Gagal mengambil data angin (HTTP ${res.status}).`,
      });
    }

    const raw = (await res.json()) as unknown;
    const rawList = Array.isArray(raw) ? raw : [raw];

    const points: WindVectorPoint[] = [];
    for (let i = 0; i < rawList.length; i++) {
      const entry = rawList[i] as {
        latitude?: number;
        longitude?: number;
        current?: {
          time?: string;
          wind_speed_10m?: number;
          wind_direction_10m?: number;
          wind_gusts_10m?: number;
        };
      };
      const speed = entry?.current?.wind_speed_10m;
      const fromDeg = entry?.current?.wind_direction_10m;
      if (typeof speed !== "number" || typeof fromDeg !== "number") continue;

      const normFrom = Math.round(((fromDeg % 360) + 360) % 360);
      const toDeg = (normFrom + 180) % 360;

      points.push({
        latitude: entry.latitude ?? coords[i]?.[0] ?? 0,
        longitude: entry.longitude ?? coords[i]?.[1] ?? 0,
        speedKmh: Number(speed.toFixed(1)),
        fromDeg: normFrom,
        toDeg,
        fromLabel: degToLabel(normFrom),
        toLabel: degToLabel(toDeg),
        gustsKmh:
          typeof entry.current?.wind_gusts_10m === "number"
            ? Number(entry.current.wind_gusts_10m.toFixed(1))
            : null,
        time: entry.current?.time ?? new Date().toISOString(),
      });
    }

    const payload = {
      status: points.length > 0 ? "AVAILABLE" : "UNAVAILABLE",
      mode,
      source: "Open-Meteo API (analisis cuaca per jam, ketinggian 10 m)",
      fetchedAt: new Date().toISOString(),
      points,
    };

    windCache.set(cacheKey, {
      expiresAt: Date.now() + CACHE_TTL_MS,
      payload,
    });

    return NextResponse.json(payload);
  } catch {
    return NextResponse.json({
      status: "UNAVAILABLE",
      mode,
      points: [],
      source: "Open-Meteo API",
      error: "Layanan data angin Open-Meteo tidak dapat dijangkau saat ini.",
    });
  }
}
