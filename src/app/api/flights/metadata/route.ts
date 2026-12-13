import { NextRequest, NextResponse } from "next/server";

export interface AircraftMetadataResponse {
  icao24: string;
  callsign: string | null;
  source: "adsbdb.com";
  aircraft: {
    type: string | null;
    manufacturer: string | null;
    registration: string | null;
    registeredOwner: string | null;
  } | null;
  route: {
    airlineName: string | null;
    airlineIata: string | null;
    origin: {
      name: string | null;
      iata: string | null;
      icao: string | null;
      municipality: string | null;
      country: string | null;
    } | null;
    destination: {
      name: string | null;
      iata: string | null;
      icao: string | null;
      municipality: string | null;
      country: string | null;
    } | null;
  } | null;
}

interface CacheEntry {
  expiresAt: number;
  data: AircraftMetadataResponse;
}

const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const metadataCache = new Map<string, CacheEntry>();

function cleanText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

async function fetchJsonSafe(url: string): Promise<unknown | null> {
  try {
    const res = await fetch(url, {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const rawIcao = (searchParams.get("icao24") ?? "").trim().toLowerCase();
  const rawCallsign = (searchParams.get("callsign") ?? "").trim().toUpperCase();

  if (!/^[a-f0-9]{6}$/.test(rawIcao)) {
    return NextResponse.json(
      { error: "Parameter icao24 tidak valid." },
      { status: 400 }
    );
  }

  const validCallsign = /^[A-Z0-9]{2,10}$/.test(rawCallsign)
    ? rawCallsign
    : null;
  const cacheKey = `${rawIcao}:${validCallsign ?? ""}`;
  const cached = metadataCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return NextResponse.json(cached.data);
  }

  const [aircraftRaw, routeRaw] = await Promise.all([
    fetchJsonSafe(`https://api.adsbdb.com/v0/aircraft/${rawIcao}`),
    validCallsign
      ? fetchJsonSafe(`https://api.adsbdb.com/v0/callsign/${validCallsign}`)
      : Promise.resolve(null),
  ]);

  let aircraft: AircraftMetadataResponse["aircraft"] = null;
  if (aircraftRaw && typeof aircraftRaw === "object") {
    const resp = (aircraftRaw as { response?: { aircraft?: Record<string, unknown> } })
      .response?.aircraft;
    if (resp && typeof resp === "object") {
      aircraft = {
        type: cleanText(resp.type),
        manufacturer: cleanText(resp.manufacturer),
        registration: cleanText(resp.registration),
        registeredOwner: cleanText(resp.registered_owner),
      };
    }
  }

  let route: AircraftMetadataResponse["route"] = null;
  if (routeRaw && typeof routeRaw === "object") {
    const fr = (
      routeRaw as {
        response?: {
          flightroute?: {
            airline?: Record<string, unknown>;
            origin?: Record<string, unknown>;
            destination?: Record<string, unknown>;
          };
        };
      }
    ).response?.flightroute;
    if (fr && typeof fr === "object") {
      const origin = fr.origin;
      const dest = fr.destination;
      route = {
        airlineName: cleanText(fr.airline?.name),
        airlineIata: cleanText(fr.airline?.iata),
        origin: origin
          ? {
              name: cleanText(origin.name),
              iata: cleanText(origin.iata_code),
              icao: cleanText(origin.icao_code),
              municipality: cleanText(origin.municipality),
              country: cleanText(origin.country_name),
            }
          : null,
        destination: dest
          ? {
              name: cleanText(dest.name),
              iata: cleanText(dest.iata_code),
              icao: cleanText(dest.icao_code),
              municipality: cleanText(dest.municipality),
              country: cleanText(dest.country_name),
            }
          : null,
      };
    }
  }

  const data: AircraftMetadataResponse = {
    icao24: rawIcao,
    callsign: validCallsign,
    source: "adsbdb.com",
    aircraft,
    route,
  };

  metadataCache.set(cacheKey, {
    expiresAt: Date.now() + CACHE_TTL_MS,
    data,
  });

  return NextResponse.json(data);
}
