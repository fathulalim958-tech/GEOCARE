import type {
  EarthquakeHazard,
  GeologyApiResponse,
  LandslideHazard,
  TsunamiAdvisory,
  VolcanoHazard,
} from "@/types/geology";
import { geologyCache } from "./cache";
import { buildMockGeologicalDataset } from "./mockData";
import { magmaTokenManager } from "./tokenManager";

interface CombinedGeologyPayload {
  volcanoes: VolcanoHazard[];
  earthquakes: EarthquakeHazard[];
  tsunamis: TsunamiAdvisory[];
  landslides: LandslideHazard[];
  dataSourceMode: "SIMULATION_MOCK" | "LIVE_MAGMA_API";
}

interface MagmaDataAdapter {
  fetchAll(): Promise<CombinedGeologyPayload>;
}

class MockMagmaAdapter implements MagmaDataAdapter {
  public async fetchAll(): Promise<CombinedGeologyPayload> {
    const dataset = buildMockGeologicalDataset(new Date().toISOString());
    return {
      ...dataset,
      dataSourceMode: "SIMULATION_MOCK",
    };
  }
}

class LiveMagmaApiAdapter implements MagmaDataAdapter {
  public async fetchAll(): Promise<CombinedGeologyPayload> {
    const token = await magmaTokenManager.getValidBearerToken();
    const baseUrl =
      process.env.MAGMA_BASE_URL || "https://magma.esdm.go.id/api/v1";
    const volcanoPath =
      process.env.MAGMA_VOLCANO_ENDPOINT || "/volcanoes/latest";
    const eqPath =
      process.env.MAGMA_EARTHQUAKE_ENDPOINT || "/earthquakes/latest";
    const lsPath =
      process.env.MAGMA_LANDSLIDE_ENDPOINT || "/landslides/latest";

    const headers = {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
    };

    const [volcRes, eqRes, lsRes] = await Promise.all([
      fetch(`${baseUrl}${volcanoPath}`, { headers, cache: "no-store" }),
      fetch(`${baseUrl}${eqPath}`, { headers, cache: "no-store" }),
      fetch(`${baseUrl}${lsPath}`, { headers, cache: "no-store" }),
    ]);

    if (!volcRes.ok || !eqRes.ok || !lsRes.ok) {
      throw new Error(
        `Gagal menarik data MAGMA API (HTTP ${volcRes.status}/${eqRes.status}/${lsRes.status}).`
      );
    }

    const [volcJson, eqJson, lsJson] = await Promise.all([
      volcRes.json(),
      eqRes.json(),
      lsRes.json(),
    ]);

    return {
      volcanoes: Array.isArray(volcJson?.data)
        ? (volcJson.data as VolcanoHazard[])
        : [],
      earthquakes: Array.isArray(eqJson?.data)
        ? (eqJson.data as EarthquakeHazard[])
        : [],
      tsunamis: [] as TsunamiAdvisory[],
      landslides: Array.isArray(lsJson?.data)
        ? (lsJson.data as LandslideHazard[])
        : [],
      dataSourceMode: "LIVE_MAGMA_API",
    };
  }
}

const CACHE_KEY = "magma:combined-geology:v1";

export class MagmaService {
  private getAdapter(): MagmaDataAdapter {
    const useMock = process.env.USE_MOCK_MAGMA !== "false";
    return useMock ? new MockMagmaAdapter() : new LiveMagmaApiAdapter();
  }

  public async getCombinedGeology(): Promise<GeologyApiResponse> {
    const now = Date.now();
    const ttlMs = geologyCache.getTtlMs();
    const cached = geologyCache.get<CombinedGeologyPayload>(CACHE_KEY);

    if (cached) {
      return {
        volcanoes: cached.data.volcanoes,
        earthquakes: cached.data.earthquakes,
        tsunamis: cached.data.tsunamis,
        landslides: cached.data.landslides,
        meta: {
          fetchedAt: new Date(cached.fetchedAtMs).toISOString(),
          expiresAt: new Date(cached.expiresAtMs).toISOString(),
          cacheAgeSeconds: Math.max(
            0,
            Math.floor((now - cached.fetchedAtMs) / 1000)
          ),
          ttlSeconds: Math.floor(ttlMs / 1000),
          cacheHit: true,
          dataSourceMode: cached.data.dataSourceMode,
          attributionSource: "MAGMA Indonesia, PVMBG",
          disclaimer: "Aplikasi ini bukan kanal peringatan resmi PVMBG",
          tokenStatus: magmaTokenManager.getStatus(),
        },
      };
    }

    const freshPayload = await this.getAdapter().fetchAll();
    const stored = geologyCache.set(CACHE_KEY, freshPayload, ttlMs);

    return {
      volcanoes: stored.data.volcanoes,
      earthquakes: stored.data.earthquakes,
      tsunamis: stored.data.tsunamis,
      landslides: stored.data.landslides,
      meta: {
        fetchedAt: new Date(stored.fetchedAtMs).toISOString(),
        expiresAt: new Date(stored.expiresAtMs).toISOString(),
        cacheAgeSeconds: 0,
        ttlSeconds: Math.floor(ttlMs / 1000),
        cacheHit: false,
        dataSourceMode: stored.data.dataSourceMode,
        attributionSource: "MAGMA Indonesia, PVMBG",
        disclaimer: "Aplikasi ini bukan kanal peringatan resmi PVMBG",
        tokenStatus: magmaTokenManager.getStatus(),
      },
    };
  }
}

export const magmaService = new MagmaService();
