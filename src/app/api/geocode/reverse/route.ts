import { NextRequest, NextResponse } from "next/server";

interface ReverseCacheEntry {
  locationName: string;
  expiresAtMs: number;
}

const CACHE_TTL_MS = 10 * 60 * 1000;
const cache = new Map<string, ReverseCacheEntry>();

export async function GET(request: NextRequest) {
  const latRaw = request.nextUrl.searchParams.get("lat");
  const lngRaw = request.nextUrl.searchParams.get("lng");

  const lat = Number(latRaw);
  const lng = Number(lngRaw);

  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -12 ||
    lat > 7 ||
    lng < 94 ||
    lng > 142
  ) {
    return NextResponse.json(
      { error: "Koordinat tidak valid untuk wilayah Indonesia." },
      { status: 400 }
    );
  }

  const cacheKey = `${lat.toFixed(3)},${lng.toFixed(3)}`;
  const cached = cache.get(cacheKey);
  if (cached && cached.expiresAtMs > Date.now()) {
    return NextResponse.json({ locationName: cached.locationName });
  }

  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
      lat.toFixed(5)
    )}&lon=${encodeURIComponent(lng.toFixed(5))}&zoom=14&addressdetails=1&accept-language=id`;

    const res = await fetch(url, {
      headers: {
        "User-Agent": "GEoCARE-MAGMA-App/1.0",
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(5000),
    });

    if (!res.ok) {
      return NextResponse.json({ locationName: null }, { status: 200 });
    }

    const data = (await res.json()) as {
      address?: Record<string, string | undefined>;
      name?: string;
    };
    const addr = data.address ?? {};

    const village =
      addr.village ||
      addr.suburb ||
      addr.neighbourhood ||
      addr.hamlet ||
      addr.town;
    const district =
      addr.city_district || addr.municipality || addr.subdistrict;
    const city = addr.county || addr.city || addr.regency;
    const state = addr.state;

    const parts: string[] = [];
    for (const part of [village, district, city, state]) {
      if (part && !parts.includes(part)) {
        parts.push(part);
      }
    }

    const locationName =
      parts.length > 0 ? parts.slice(0, 3).join(", ") : data.name || null;

    if (locationName) {
      cache.set(cacheKey, {
        locationName,
        expiresAtMs: Date.now() + CACHE_TTL_MS,
      });
    }

    return NextResponse.json({ locationName });
  } catch {
    return NextResponse.json({ locationName: null }, { status: 200 });
  }
}
