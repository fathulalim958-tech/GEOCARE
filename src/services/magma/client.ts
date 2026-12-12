import type {
  EarthquakeHazard,
  EruptionNoticeSummary,
  GeologyApiResponse,
  LandslideHazard,
  LocationAwarenessResult,
  TsunamiAdvisory,
  VolcanoAlertLevel,
  VolcanoHazard,
  VolcanoStatusLabel,
} from "@/types/geology";
import { isWithinIndonesiaMapBounds } from "@/lib/geo";
import type {
  MagmaEarthquakeItem,
  MagmaEarthquakeResponse,
  MagmaGroundMovementItem,
  MagmaGroundMovementResponse,
  MagmaLocationAwarenessResponse,
  MagmaVolcanoListItem,
  MagmaVolcanoVarItem,
  MagmaVolcanoVenItem,
  MagmaVolcanoVenResponse,
} from "@/types/magma";
import { geologyCache } from "./cache";
import { magmaRequestJson } from "./http";
import { buildMockGeologicalDataset } from "./mockData";
import { getMagmaApiBaseUrl, magmaTokenManager } from "./tokenManager";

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

const VOLCANO_STATUS_LABELS: Record<VolcanoAlertLevel, VolcanoStatusLabel> = {
  1: "Level I (Normal)",
  2: "Level II (Waspada)",
  3: "Level III (Siaga)",
  4: "Level IV (Awas)",
};

const KNOWN_TERMS = [
  "Awan Panas Guguran",
  "Tremor Harmonik",
  "Gempa Fase Banyak (Hybrid)",
  "Guguran Lava Pijar",
  "Banjir Lahar Hujan",
  "Radius Sektoral",
  "Lontaran Batu Pijar",
  "Aliran Lahar",
  "Gempa Hembusan",
  "Gas Solfatara",
  "Gempa Vulkanik Dalam",
  "Gempa Kerak Dangkal",
  "Skala MMI",
  "Sesar Aktif",
  "Zona Subduksi",
  "Gempa Susulan",
  "Titik Kumpul Vertikal",
  "Gerakan Tanah",
  "Retakan Tapal Kuda",
  "Pelapukan Tuf Vulkanik",
];

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, " ")
    .replace(/&ndash;/gi, "-")
    .replace(/&mdash;/gi, "-")
    .replace(/&deg;/gi, "°")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\u2014/g, ", ");
}

function stripHtml(input: string | null | undefined): string {
  if (!input) return "";
  const withBreaks = input
    .replace(/<\/(p|div|li|br|h[1-6])>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  return decodeHtmlEntities(withBreaks)
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
}

function parseRecommendations(raw: string | null | undefined): string[] {
  const cleaned = stripHtml(raw);
  if (!cleaned) {
    return ["Ikuti informasi dan rekomendasi resmi dari pos pengamatan PVMBG setempat."];
  }

  const normalized = cleaned
    .replace(/^Rekomendasi\s*/i, "")
    .replace(/\s+(?=\d+\.\s+)/g, "\n");

  const lines = normalized
    .split(/\n+/)
    .map((line) => line.replace(/^\d+\.\s*/, "").trim())
    .filter((line) => line.length >= 12);

  return lines.length > 0 ? lines.slice(0, 5) : [cleaned];
}

function extractProvinceFromDescription(desc: string): string {
  const match =
    /Kab\/Kota\s+[^,]+,\s*([^,\n]+?)(?:\s+dengan\s+posisi|\s*$)/i.exec(desc);
  if (match && match[1]) {
    return match[1].trim();
  }
  return "Indonesia";
}

function extractVolcanoRadiusKm(
  rekomendasi: string,
  level: VolcanoAlertLevel
): number {
  const radiusMatch = /radius\s+(?:sekitar\s+)?(\d+(?:[.,]\d+)?)\s*km/i.exec(
    rekomendasi
  );
  if (radiusMatch && radiusMatch[1]) {
    const parsed = Number(radiusMatch[1].replace(",", "."));
    if (Number.isFinite(parsed) && parsed > 0 && parsed <= 30) {
      return parsed;
    }
  }
  if (level === 4) return 7;
  if (level === 3) return 5;
  if (level === 2) return 3;
  return 1;
}

function extractSectoralWarning(rekomendasi: string): string | undefined {
  const clean = stripHtml(rekomendasi);
  const sectorMatch = /([^.\n]*sektor[^.\n]*\d+(?:[.,]\d+)?\s*km[^.\n]*)/i.exec(
    clean
  );
  return sectorMatch?.[1]?.trim();
}

function detectTechnicalTerms(corpus: string, fallback: string[]): string[] {
  const lower = corpus.toLowerCase();
  const matched = KNOWN_TERMS.filter((term) => {
    const key = term.split("(")[0].trim().toLowerCase();
    return lower.includes(key);
  });
  return matched.length > 0 ? matched.slice(0, 4) : fallback;
}

function parseMagmaLocalDatetime(
  localDatetime?: string,
  timeZone?: string
): string {
  if (!localDatetime) {
    return new Date().toISOString();
  }
  const offset =
    timeZone === "WIT"
      ? "+09:00"
      : timeZone === "WITA"
        ? "+08:00"
        : "+07:00";
  const candidate = `${localDatetime.trim().replace(" ", "T")}${offset}`;
  const parsed = Date.parse(candidate);
  return Number.isFinite(parsed)
    ? new Date(parsed).toISOString()
    : new Date().toISOString();
}

function normalizeVolcanoLevel(rawLevel: unknown): VolcanoAlertLevel {
  const parsedLevel = Number(rawLevel);
  return Number.isInteger(parsedLevel) && parsedLevel >= 1 && parsedLevel <= 4
    ? (parsedLevel as VolcanoAlertLevel)
    : 1;
}

function getDisplayVolcanoName(rawName: string): string {
  const name = rawName.trim();
  return name.toLowerCase().startsWith("gunung ") ||
    name.toLowerCase().startsWith("g. ")
    ? name
    : `Gunung ${name}`;
}

function hasIndonesianCoordinates(latitude: unknown, longitude: unknown): boolean {
  return isWithinIndonesiaMapBounds({
    latitude: Number(latitude),
    longitude: Number(longitude),
  });
}

function mapVarItemToVolcanoHazard(
  item: MagmaVolcanoVarItem,
  latestEruptionMap: Map<string, EruptionNoticeSummary>
): VolcanoHazard {
  const g = item.gunung_api;
  const lap = item.laporan_terakhir;
  const level = normalizeVolcanoLevel(g.status);
  const name = getDisplayVolcanoName(g.nama || g.code || "Gunung Api");

  const visualDesc = stripHtml(lap?.visual?.deskripsi);
  const visualOther = stripHtml(lap?.visual?.lainnya);
  const visualObservation =
    visualDesc +
    (visualOther && visualOther.toLowerCase() !== "nihil"
      ? ` ${visualOther}`
      : "") ||
    "Pengamatan visual rutin oleh pos pengamatan PVMBG.";

  const seismicList = Array.isArray(lap?.gempa?.deskripsi)
    ? lap.gempa.deskripsi.map((s) => stripHtml(s)).filter(Boolean)
    : [];
  const seismicSummary =
    seismicList.length > 0
      ? seismicList.slice(0, 3).join(" ")
      : "Pemantauan kegempaan vulkanik berlangsung normal sesuai laporan harian.";

  const rawRec = lap?.rekomendasi || "";
  const officialRecommendations = parseRecommendations(rawRec);
  const exclusionRadiusKm = extractVolcanoRadiusKm(rawRec, level);
  const sectoralWarning = extractSectoralWarning(rawRec);

  const combinedText = `${visualObservation} ${seismicSummary} ${officialRecommendations.join(" ")}`;
  const technicalTerms = detectTechnicalTerms(combinedText, [
    "Gempa Hembusan",
    "Gas Solfatara",
  ]);

  const parsedDate = lap?.tanggal ? Date.parse(`${lap.tanggal}T00:00:00+07:00`) : NaN;
  const updatedAt = Number.isFinite(parsedDate)
    ? new Date(parsedDate).toISOString()
    : new Date().toISOString();

  return {
    id: `volc-${g.code.toLowerCase()}`,
    code: g.code,
    kind: "volcano",
    name,
    province: extractProvinceFromDescription(stripHtml(g.deskripsi)),
    coordinates: {
      latitude: Number(g.koordinat?.latitude ?? 0),
      longitude: Number(g.koordinat?.longitude ?? 0),
    },
    elevationMeters: Math.round(Number(g.elevation ?? 0)),
    level,
    statusLabel: VOLCANO_STATUS_LABELS[level],
    exclusionRadiusKm,
    sectoralWarning,
    visualObservation,
    seismicSummary,
    officialRecommendations,
    technicalTerms,
    observerPost: lap?.dibuat_oleh
      ? `Pos Pengamatan MAGMA (${lap.dibuat_oleh})`
      : "Pos Pengamatan Gunung Api PVMBG",
    updatedAt,
    latestEruption: g.code ? latestEruptionMap.get(g.code) : undefined,
    sourceUrl: item.share?.url || item.url,
    isReportAvailable: true,
    isSimulated: false,
  };
}

function mapVolcanoListItemToHazard(
  item: MagmaVolcanoListItem,
  latestEruptionMap: Map<string, EruptionNoticeSummary>
): VolcanoHazard {
  const level = normalizeVolcanoLevel(item.ga_status);
  const name = getDisplayVolcanoName(item.ga_nama_gapi || item.ga_code);
  const sinceDate = item.since?.date;
  const parsedSinceDate = sinceDate
    ? Date.parse(`${sinceDate}T00:00:00Z`)
    : NaN;

  return {
    id: `volc-${item.ga_code.toLowerCase()}`,
    code: item.ga_code,
    kind: "volcano",
    name,
    province: item.ga_prov_gapi || "Indonesia",
    coordinates: {
      latitude: Number(item.ga_lat_gapi),
      longitude: Number(item.ga_lon_gapi),
    },
    elevationMeters: Math.round(Number(item.ga_elev_gapi) || 0),
    level,
    statusLabel: VOLCANO_STATUS_LABELS[level],
    exclusionRadiusKm: 0,
    visualObservation:
      "Laporan aktivitas terbaru belum tersedia pada daftar laporan harian.",
    seismicSummary: "Data pengamatan kegempaan belum tersedia.",
    officialRecommendations: [
      "Ikuti informasi dan rekomendasi resmi PVMBG setempat.",
    ],
    technicalTerms: [],
    observerPost: "Pos Pengamatan Gunung Api PVMBG",
    updatedAt: Number.isFinite(parsedSinceDate)
      ? new Date(parsedSinceDate).toISOString()
      : new Date().toISOString(),
    latestEruption: latestEruptionMap.get(item.ga_code),
    sourceUrl: item.url,
    isReportAvailable: false,
    isSimulated: false,
  };
}

function mapEarthquakeItem(item: MagmaEarthquakeItem): EarthquakeHazard {
  const magnitude = Number(item.magnitude ?? 0);
  const depthKm = Number(item.kedalaman ?? 10);
  const region = (item.kota_terdekat || item.lokasi || "Indonesia").trim();
  const cleanTitle = `Gempa M ${magnitude.toFixed(1)} - ${region}`;
  const cleanMechanism = stripHtml(item.deskripsi);
  const recs = parseRecommendations(item.rekomendasi);

  return {
    id: `eq-${item.id}`,
    kind: "earthquake",
    title: cleanTitle,
    region,
    coordinates: {
      latitude: Number(item.latitude ?? 0),
      longitude: Number(item.longitude ?? 0),
    },
    magnitude,
    depthKm,
    tsunamiPotential: item.berpotensi_tsunami
      ? "WASPADA_TSUNAMI"
      : "TIDAK_BERPOTENSI",
    feltScaleMMI: item.intensitas
      ? stripHtml(item.intensitas)
      : "Tidak ada catatan intensitas MMI",
    impactRadiusKm: Math.max(10, Math.round(magnitude * 5)),
    tectonicMechanism:
      cleanMechanism || "Kajian geologi kejadian gempa bumi oleh PVMBG.",
    officialRecommendations: recs,
    technicalTerms: detectTechnicalTerms(
      `${cleanMechanism} ${recs.join(" ")}`,
      ["Skala MMI", "Gempa Susulan", "Sesar Aktif"]
    ),
    updatedAt: parseMagmaLocalDatetime(
      item.local_datetime || item.date,
      item.time_zone || item.zone
    ),
    isSimulated: false,
  };
}

function mapGroundMovementItem(item: MagmaGroundMovementItem): LandslideHazard {
  const desc = stripHtml(item.deskripsi);
  const kerentanan = stripHtml(item.kerentanan);
  const combined = `${kerentanan} ${desc}`.toLowerCase();

  let susceptibilityLevel: "RENDAH" | "MENENGAH" | "TINGGI" = "MENENGAH";
  if (combined.includes("tinggi")) {
    susceptibilityLevel = "TINGGI";
  } else if (combined.includes("rendah")) {
    susceptibilityLevel = "RENDAH";
  }

  const regionParts = [
    item.kelurahan,
    item.kecamatan,
    item.kabupaten_kota,
  ].filter(Boolean);

  return {
    id: `ls-${item.id}`,
    kind: "landslide",
    title: stripHtml(item.judul) || "Laporan Tanggapan Gerakan Tanah PVMBG",
    region: regionParts.join(", ") || item.provinsi || "Indonesia",
    province: item.provinsi || "Indonesia",
    coordinates: {
      latitude: Number(item.latitude ?? 0),
      longitude: Number(item.longitude ?? 0),
    },
    susceptibilityLevel,
    rainfallTrigger: "Curah hujan tinggi dan kondisi kemiringan lereng",
    impactRadiusKm: 5,
    geologicalCondition:
      kerentanan || desc || "Kajian tanggapan gerakan tanah oleh tim PVMBG.",
    officialRecommendations: parseRecommendations(item.rekomendasi),
    technicalTerms: [
      "Gerakan Tanah",
      "Retakan Tapal Kuda",
      "Pelapukan Tuf Vulkanik",
    ],
    updatedAt:
      item.iso_datetime ||
      parseMagmaLocalDatetime(item.local_datetime, item.time_zone),
    isSimulated: false,
  };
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
  private async fetchMagmaJson<T>(
    apiPath: string,
    allowRetry401 = true
  ): Promise<T> {
    const token = await magmaTokenManager.getValidBearerToken();
    const baseUrl = getMagmaApiBaseUrl();

    const response = await magmaRequestJson<T>(`${baseUrl}${apiPath}`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
      },
      timeoutMs: 12_000,
    });

    if (response.status === 401 && allowRetry401) {
      magmaTokenManager.invalidateTokenOnUnauthorized();
      return this.fetchMagmaJson<T>(apiPath, false);
    }

    if (!response.ok || response.data === null) {
      throw new Error(
        `Endpoint MAGMA ${apiPath} mengembalikan HTTP ${response.status}.`
      );
    }

    return response.data;
  }

  public async fetchAll(): Promise<CombinedGeologyPayload> {
    const volcanoListPath =
      process.env.MAGMA_VOLCANO_LIST_ENDPOINT || "/api/v2/volcano/list";
    const varPath = process.env.MAGMA_VOLCANO_ENDPOINT || "/api/v2/volcano/var";
    const venPath =
      process.env.MAGMA_ERUPTION_ENDPOINT || "/api/v2/volcano/ven?page=1";
    const eqPath =
      process.env.MAGMA_EARTHQUAKE_ENDPOINT ||
      "/api/v2/earthquake-tsunami?page=1";
    const lsPath =
      process.env.MAGMA_LANDSLIDE_ENDPOINT || "/api/v2/ground-movement?page=1";

    const [volcanoListRes, varRes, venRes, eqRes, lsRes] = await Promise.allSettled([
      this.fetchMagmaJson<MagmaVolcanoListItem[]>(volcanoListPath),
      this.fetchMagmaJson<MagmaVolcanoVarItem[]>(varPath),
      this.fetchMagmaJson<MagmaVolcanoVenResponse>(venPath),
      this.fetchMagmaJson<MagmaEarthquakeResponse>(eqPath),
      this.fetchMagmaJson<MagmaGroundMovementResponse>(lsPath),
    ]);

    if (
      volcanoListRes.status === "rejected" &&
      varRes.status === "rejected" &&
      eqRes.status === "rejected" &&
      lsRes.status === "rejected"
    ) {
      const reason =
        varRes.reason instanceof Error
          ? varRes.reason.message
          : "Seluruh endpoint MAGMA Open API v2 gagal dijangkau.";
      throw new Error(reason);
    }

    const latestEruptionMap = new Map<string, EruptionNoticeSummary>();
    if (venRes.status === "fulfilled" && Array.isArray(venRes.value?.data)) {
      venRes.value.data.forEach((ven: MagmaVolcanoVenItem) => {
        if (ven.code_ga && !latestEruptionMap.has(ven.code_ga)) {
          latestEruptionMap.set(ven.code_ga, {
            id: ven.id,
            localDatetime: ven.local_datetime,
            timeZone: ven.time_zone,
            visualDescription: stripHtml(ven.deskripsi?.visual),
            instrumentalDescription: stripHtml(ven.deskripsi?.instrumental),
            photoUrl: ven.foto,
          });
        }
      });
    }

    const rawVars =
      varRes.status === "fulfilled" && Array.isArray(varRes.value)
        ? varRes.value
        : [];
    const reportsByVolcanoCode = new Map<string, MagmaVolcanoVarItem>(
      rawVars
        .filter((item) => item?.gunung_api?.code)
        .map((item) => [item.gunung_api.code, item] as const)
    );
    const volcanoCatalog =
      volcanoListRes.status === "fulfilled" &&
      Array.isArray(volcanoListRes.value)
        ? volcanoListRes.value
        : [];
    const volcanoes =
      volcanoCatalog.length > 0
        ? volcanoCatalog
            .filter(
              (item) =>
                item?.ga_code &&
                hasIndonesianCoordinates(item.ga_lat_gapi, item.ga_lon_gapi)
            )
            .map((item) => {
              const report = reportsByVolcanoCode.get(item.ga_code);
              const hasReportCoordinates = hasIndonesianCoordinates(
                report?.gunung_api.koordinat?.latitude,
                report?.gunung_api.koordinat?.longitude
              );
              const hazard = report && hasReportCoordinates
                ? mapVarItemToVolcanoHazard(report, latestEruptionMap)
                : mapVolcanoListItemToHazard(item, latestEruptionMap);
              const level = normalizeVolcanoLevel(item.ga_status);
              return {
                ...hazard,
                level,
                statusLabel: VOLCANO_STATUS_LABELS[level],
              };
            })
        : rawVars
            .filter(
              (item) =>
                item?.gunung_api &&
                hasIndonesianCoordinates(
                  item.gunung_api.koordinat?.latitude,
                  item.gunung_api.koordinat?.longitude
                )
            )
            .map((item) =>
              mapVarItemToVolcanoHazard(item, latestEruptionMap)
            );
    const sortedVolcanoes = volcanoes
      .sort((a, b) => {
        if (b.level !== a.level) return b.level - a.level;
        const aHasVen = a.latestEruption ? 1 : 0;
        const bHasVen = b.latestEruption ? 1 : 0;
        if (bHasVen !== aHasVen) return bHasVen - aHasVen;
        return a.name.localeCompare(b.name, "id");
      });

    const rawEqs =
      eqRes.status === "fulfilled" && Array.isArray(eqRes.value?.data)
        ? eqRes.value.data
        : [];
    const earthquakes = rawEqs
      .filter(
        (e) =>
          Number.isFinite(Number(e.latitude)) &&
          Number.isFinite(Number(e.longitude))
      )
      .map(mapEarthquakeItem);

    const tsunamis: TsunamiAdvisory[] = earthquakes
      .filter((eq) => eq.tsunamiPotential === "WASPADA_TSUNAMI")
      .map((eq) => ({
        id: `tsu-${eq.id}`,
        kind: "tsunami",
        title: `Peringatan Potensi Tsunami: ${eq.region}`,
        sourceEarthquakeId: eq.id,
        coastalZones: [eq.region],
        coordinates: eq.coordinates,
        advisoryLevel: "WASPADA",
        impactRadiusKm: Math.max(25, eq.impactRadiusKm),
        officialRecommendations: eq.officialRecommendations,
        technicalTerms: ["Zona Subduksi", "Titik Kumpul Vertikal"],
        updatedAt: eq.updatedAt,
        isSimulated: false,
      }));

    const rawLs =
      lsRes.status === "fulfilled" && Array.isArray(lsRes.value?.data)
        ? lsRes.value.data
        : [];
    const landslides = rawLs
      .filter(
        (l) =>
          Number.isFinite(Number(l.latitude)) &&
          Number.isFinite(Number(l.longitude))
      )
      .map(mapGroundMovementItem);

    return {
      volcanoes: sortedVolcanoes,
      earthquakes,
      tsunamis,
      landslides,
      dataSourceMode: "LIVE_MAGMA_API",
    };
  }
}

const CACHE_KEY = "magma:combined-geology:v2";

export class MagmaService {
  private getAdapter(): MagmaDataAdapter {
    const useMock = process.env.USE_MOCK_MAGMA !== "false";
    return useMock ? new MockMagmaAdapter() : new LiveMagmaApiAdapter();
  }

  public async getCombinedGeology(): Promise<GeologyApiResponse> {
    const now = Date.now();
    const ttlMs = geologyCache.getTtlMs();
    const useMock = process.env.USE_MOCK_MAGMA !== "false";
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
          upstreamStatus:
            cached.data.dataSourceMode === "LIVE_MAGMA_API"
              ? "LIVE"
              : "SIMULATION",
          isStaleFallback: false,
          attributionSource: "MAGMA Indonesia, PVMBG",
          disclaimer: "Aplikasi ini bukan kanal peringatan resmi PVMBG",
          tokenStatus: magmaTokenManager.getStatus(),
        },
      };
    }

    try {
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
          upstreamStatus: useMock ? "SIMULATION" : "LIVE",
          isStaleFallback: false,
          attributionSource: "MAGMA Indonesia, PVMBG",
          disclaimer: "Aplikasi ini bukan kanal peringatan resmi PVMBG",
          tokenStatus: magmaTokenManager.getStatus(),
        },
      };
    } catch {
      const stale = geologyCache.getStale<CombinedGeologyPayload>(CACHE_KEY);
      if (stale) {
        return {
          volcanoes: stale.data.volcanoes,
          earthquakes: stale.data.earthquakes,
          tsunamis: stale.data.tsunamis,
          landslides: stale.data.landslides,
          meta: {
            fetchedAt: new Date(stale.fetchedAtMs).toISOString(),
            expiresAt: new Date(stale.expiresAtMs).toISOString(),
            cacheAgeSeconds: Math.max(
              0,
              Math.floor((now - stale.fetchedAtMs) / 1000)
            ),
            ttlSeconds: Math.floor(ttlMs / 1000),
            cacheHit: true,
            dataSourceMode: stale.data.dataSourceMode,
            upstreamStatus: "STALE_CACHE",
            isStaleFallback: true,
            attributionSource: "MAGMA Indonesia, PVMBG",
            disclaimer: "Aplikasi ini bukan kanal peringatan resmi PVMBG",
            tokenStatus: magmaTokenManager.getStatus(),
          },
        };
      }

      const fallbackMock = await new MockMagmaAdapter().fetchAll();
      return {
        volcanoes: fallbackMock.volcanoes,
        earthquakes: fallbackMock.earthquakes,
        tsunamis: fallbackMock.tsunamis,
        landslides: fallbackMock.landslides,
        meta: {
          fetchedAt: new Date(now).toISOString(),
          expiresAt: new Date(now + 60_000).toISOString(),
          cacheAgeSeconds: 0,
          ttlSeconds: Math.floor(ttlMs / 1000),
          cacheHit: false,
          dataSourceMode: "SIMULATION_MOCK",
          upstreamStatus: "MOCK_FALLBACK",
          isStaleFallback: true,
          attributionSource: "MAGMA Indonesia, PVMBG",
          disclaimer: "Aplikasi ini bukan kanal peringatan resmi PVMBG",
          tokenStatus: magmaTokenManager.getStatus(),
        },
      };
    }
  }

  // Server-side proxy for public KRB Point-in-Polygon lookup (no Bearer token, 60s cache by 3-decimal coords).
  public async getLocationAwareness(
    lat: number,
    lng: number
  ): Promise<LocationAwarenessResult> {
    const latRounded = Number(lat.toFixed(3));
    const lngRounded = Number(lng.toFixed(3));
    const cacheKey = `magma:location:${latRounded.toFixed(3)}:${lngRounded.toFixed(3)}`;
    const ttlMs = geologyCache.getLocationTtlMs();

    const cached = geologyCache.get<LocationAwarenessResult>(cacheKey);
    if (cached) {
      return {
        ...cached.data,
        cacheHit: true,
      };
    }

    const baseUrl = getMagmaApiBaseUrl();
    const query = new URLSearchParams({
      lat: latRounded.toFixed(3),
      lng: lngRounded.toFixed(3),
    });

    try {
      const response = await magmaRequestJson<MagmaLocationAwarenessResponse>(
        `${baseUrl}/api/public/geohazard/my-location?${query.toString()}`,
        {
          method: "GET",
          timeoutMs: 8_000,
        }
      );

      if (!response.ok || !response.data) {
        throw new Error(
          `Endpoint my-location mengembalikan HTTP ${response.status}.`
        );
      }

      const json = response.data;
      const d = json.data;

      const mapped: LocationAwarenessResult = {
        coordinates: { latitude: latRounded, longitude: lngRounded },
        provinsi: d?.provinsi ?? null,
        kabKota: d?.kab_kota ?? null,
        volcanoKrb: d?.volcano
          ? {
              name: d.volcano.namobj,
              krbLevel: Number(d.volcano.indga ?? 1),
              remark: d.volcano.remark,
            }
          : null,
        volcanoAdvisory: d?.volcano_advisory
          ? {
              remark: d.volcano_advisory.remark,
            }
          : null,
        groundMovementZone: d?.ground_movement
          ? {
              level: d.ground_movement.unsur,
              description: d.ground_movement.keterangan,
              area: d.ground_movement.wilayah,
              zoneCode: d.ground_movement.zona,
            }
          : null,
        earthquakeKrb: d?.earthquake
          ? {
              className: d.earthquake.kelas,
              description: d.earthquake.namobj,
            }
          : null,
        tsunamiKrb: d?.tsunami
          ? {
              level: d.tsunami.unsur,
              area: d.tsunami.wilayah,
              year:
                d.tsunami.tahun !== undefined
                  ? String(d.tsunami.tahun)
                  : undefined,
            }
          : null,
        cacheHit: false,
        upstreamStatus: "LIVE",
        fetchedAt: new Date().toISOString(),
      };

      geologyCache.set(cacheKey, mapped, ttlMs);
      return mapped;
    } catch {
      const stale = geologyCache.getStale<LocationAwarenessResult>(cacheKey);
      if (stale) {
        return {
          ...stale.data,
          cacheHit: true,
          upstreamStatus: "STALE_CACHE",
        };
      }

      return {
        coordinates: { latitude: latRounded, longitude: lngRounded },
        provinsi: null,
        kabKota: null,
        volcanoKrb: null,
        volcanoAdvisory: null,
        groundMovementZone: null,
        earthquakeKrb: null,
        tsunamiKrb: null,
        cacheHit: false,
        upstreamStatus: "UNAVAILABLE_FALLBACK",
        fetchedAt: new Date().toISOString(),
      };
    }
  }
}

export const magmaService = new MagmaService();
