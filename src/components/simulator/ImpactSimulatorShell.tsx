"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  Compass,
  Eye,
  Layers,
  Navigation,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Wind,
} from "lucide-react";
import { GeocareLogo } from "@/components/brand/GeocareLogo";
import {
  HybridParameterPanel,
  type GeoPreviewData,
} from "@/components/simulator/HybridParameterPanel";
import { HybridResultPanel } from "@/components/simulator/HybridResultPanel";
import type {
  EarthquakeInput,
  HybridSimulationResult,
  LandslideInput,
  SimulationHistoryRecord,
  TsunamiInput,
} from "@/services/simulator/types";
import {
  SimulatorMapCanvas,
  type SimulatorBasemap,
  type SimulatorDirectionSector,
  type SimulatorMapFacility,
} from "@/components/simulator/SimulatorMapCanvas";
import type { GeologyApiResponse } from "@/types/geology";

type HazardType = "volcano" | "earthquake" | "tsunami" | "landslide";
type ScenarioId = "official_radius" | "eruption_buffer" | "custom" | "reference";

const DIRECTION_LABEL_MAP: Record<SimulatorDirectionSector, string> = {
  ALL: "Semua Arah",
  N: "Utara (0°)",
  NE: "Timur Laut (45°)",
  E: "Timur (90°)",
  SE: "Tenggara (135°)",
  S: "Selatan (180°)",
  SW: "Barat Daya (225°)",
  W: "Barat (270°)",
  NW: "Barat Laut (315°)",
};

const COMPASS_ORDER: Exclude<SimulatorDirectionSector, "ALL">[] = [
  "N",
  "NE",
  "E",
  "SE",
  "S",
  "SW",
  "W",
  "NW",
];

function bearingToDirectionSector(
  deg: number
): Exclude<SimulatorDirectionSector, "ALL"> {
  const idx = Math.round(((deg % 360) + 360) / 45) % 8;
  return COMPASS_ORDER[idx];
}

interface LiveWindInfo {
  speedKmh: number;
  fromDeg: number;
  toDeg: number;
  fromLabel: string;
  toLabel: string;
  gustsKmh: number | null;
  time: string;
}

interface AnalysisResult {
  modelAvailable: boolean;
  hazardType: HazardType;
  scenario: string;
  scenarioLabel: string;
  unavailableReason?: string;
  usedParameters?: {
    searchRadiusKm: number;
    officialExclusionRadiusKm: number;
    directionSector?: SimulatorDirectionSector;
    directionLabel?: string;
    selectedHazardTypes?: string[];
    selectedObjects?: string[];
  };
  subject: {
    id: string;
    name: string;
    province?: string;
    statusLabel?: string;
    level?: number;
    elevationMeters?: number;
    coordinates: { latitude: number; longitude: number };
    observerPost?: string;
    visualObservation?: string;
    officialRecommendations?: string[];
    updatedAt: string;
  } | null;
  zones?: {
    exclusionRadiusKm: number;
    analysisRadiusKm: number;
    hasOfficialPolygon: boolean;
    krbLookup: {
      provinsi: string | null;
      kabKota: string | null;
      volcanoKrb: { name: string; krbLevel: number; remark: string } | null;
      groundMovementZone: {
        level: string;
        description: string;
        area: string;
      } | null;
    } | null;
    hazardPotentials: string[];
  };
  facilities?: {
    status: "AVAILABLE" | "UNAVAILABLE";
    source: string;
    items: SimulatorMapFacility[];
    summary?: {
      total: number;
      inExclusionZone: number;
      inSelectedSector: number;
      categoryCounts: Record<string, number>;
      sectorCounts: {
        id: Exclude<SimulatorDirectionSector, "ALL">;
        label: string;
        total: number;
        inExclusionZone: number;
      }[];
    };
  };
  metadata: {
    modelVersion?: string;
    source: string;
    dataMode: string;
    cacheHit: boolean;
    fetchedAt: string;
    disclaimer: string;
  };
}

interface ImpactSimulatorShellProps {
  initialGeology: GeologyApiResponse;
}

export function ImpactSimulatorShell({
  initialGeology,
}: ImpactSimulatorShellProps) {
  const [hazardType, setHazardType] = useState<HazardType>("volcano");
  const [scenario, setScenario] = useState<ScenarioId>("eruption_buffer");
  const [customRadiusKm, setCustomRadiusKm] = useState<number>(10);
  const [directionSector, setDirectionSector] =
    useState<SimulatorDirectionSector>("ALL");

  const options = useMemo(() => {
    if (hazardType === "volcano") {
      return initialGeology.volcanoes.map((v) => ({
        id: v.id,
        label: `${v.name} (${v.statusLabel})`,
        coords: v.coordinates,
        exclusionRadiusKm: v.exclusionRadiusKm,
      }));
    }
    if (hazardType === "earthquake") {
      return initialGeology.earthquakes.map((q) => ({
        id: q.id,
        label: `${q.title} (M${q.magnitude.toFixed(1)})`,
        coords: q.coordinates,
        exclusionRadiusKm: 0,
      }));
    }
    if (hazardType === "tsunami") {
      return initialGeology.tsunamis.map((t) => ({
        id: t.id,
        label: `${t.title} (${t.advisoryLevel})`,
        coords: t.coordinates,
        exclusionRadiusKm: 0,
      }));
    }
    return initialGeology.landslides.map((l) => ({
      id: l.id,
      label: `${l.title} (${l.susceptibilityLevel})`,
      coords: l.coordinates,
      exclusionRadiusKm: 0,
    }));
  }, [hazardType, initialGeology]);

  const [selectedId, setSelectedId] = useState<string>(
    initialGeology.volcanoes[0]?.id ?? ""
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AnalysisResult | null>(null);

  // Hybrid Disaster Simulation Engine state (earthquake / tsunami / landslide)
  const DEFAULT_SIM_COORDS = { latitude: -7.54, longitude: 110.44 };
  const [eqInput, setEqInput] = useState<EarthquakeInput>({
    magnitude: 6.5,
    depthKm: 20,
    ...DEFAULT_SIM_COORDS,
    soilType: "medium",
  });
  const [tsuInput, setTsuInput] = useState<TsunamiInput>({
    magnitude: 7.5,
    depthKm: 20,
    latitude: -8.5,
    longitude: 114.5,
    deformation: "unknown",
    initialWaveHeightM: 0,
  });
  const [lsInput, setLsInput] = useState<LandslideInput>({
    ...DEFAULT_SIM_COORDS,
    rainfallMm24h: 100,
    slopeDeg: 25,
    soilType: "clay",
    landCover: "settlement",
    drainage: "moderate",
    disturbance: "none",
  });
  const [hybridResult, setHybridResult] =
    useState<HybridSimulationResult | null>(null);
  const [pickPointMode, setPickPointMode] = useState(false);
  const [geoPreview, setGeoPreview] = useState<GeoPreviewData | null>(null);
  const [geoPreviewLoading, setGeoPreviewLoading] = useState(false);
  const [geoPreviewNonce, setGeoPreviewNonce] = useState(0);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyItems, setHistoryItems] = useState<SimulationHistoryRecord[]>(
    []
  );
  const [savingHistory, setSavingHistory] = useState(false);
  const [savedJustNow, setSavedJustNow] = useState(false);

  const hybridCoords =
    hazardType === "earthquake"
      ? { latitude: eqInput.latitude, longitude: eqInput.longitude }
      : hazardType === "tsunami"
        ? { latitude: tsuInput.latitude, longitude: tsuInput.longitude }
        : { latitude: lsInput.latitude, longitude: lsInput.longitude };

  const [basemap, setBasemap] = useState<SimulatorBasemap>("topo");
  const [showZones, setShowZones] = useState(true);
  const [showFacilities, setShowFacilities] = useState(true);
  const [showWind, setShowWind] = useState(true);

  const [aiLoading, setAiLoading] = useState(false);
  const [aiInsight, setAiInsight] = useState<string | null>(null);
  const [aiBadge, setAiBadge] = useState<string | null>(null);

  const [liveWind, setLiveWind] = useState<LiveWindInfo | null>(null);
  const [windLoading, setWindLoading] = useState(false);
  const [windError, setWindError] = useState(false);
  const [windRefreshNonce, setWindRefreshNonce] = useState(0);

  const selectedOption = options.find((o) => o.id === selectedId);

  const fetchLiveWind = useCallback(
    async (lat: number, lng: number, signal?: AbortSignal) => {
      setWindLoading(true);
      setWindError(false);
      try {
        const res = await fetch(
          `/api/weather/wind?mode=point&lat=${lat}&lng=${lng}`,
          { signal }
        );
        if (!res.ok) throw new Error("wind fetch failed");
        const json = (await res.json()) as {
          status?: string;
          points?: LiveWindInfo[];
        };
        const pt = json?.points?.[0];
        if (json?.status === "AVAILABLE" && pt) {
          setLiveWind(pt);
          setDirectionSector(bearingToDirectionSector(pt.toDeg));
        } else {
          setLiveWind(null);
          setDirectionSector("ALL");
          setWindError(true);
        }
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
        setLiveWind(null);
        setDirectionSector("ALL");
        setWindError(true);
      } finally {
        setWindLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (hazardType !== "volcano" || !selectedOption) return;
    const controller = new AbortController();
    void fetchLiveWind(
      selectedOption.coords.latitude,
      selectedOption.coords.longitude,
      controller.signal
    );
    return () => controller.abort();
  }, [
    hazardType,
    selectedOption?.coords.latitude,
    selectedOption?.coords.longitude,
    windRefreshNonce,
    fetchLiveWind,
  ]);
  const effectiveRadiusPreview = useMemo(() => {
    if (hazardType !== "volcano") return 0;
    const excl = selectedOption?.exclusionRadiusKm ?? 3;
    if (scenario === "custom") return customRadiusKm;
    if (scenario === "eruption_buffer")
      return Number(Math.max(excl * 2.5, 8).toFixed(1));
    return Number(Math.max(excl, 3).toFixed(1));
  }, [hazardType, scenario, customRadiusKm, selectedOption]);

  const handleHazardTypeChange = (next: HazardType) => {
    setHazardType(next);
    setResult(null);
    setHybridResult(null);
    setPickPointMode(false);
    setAiInsight(null);
    setError(null);
    if (next === "volcano") {
      setSelectedId(initialGeology.volcanoes[0]?.id ?? "");
      setScenario("eruption_buffer");
    } else if (next === "earthquake") {
      setSelectedId(initialGeology.earthquakes[0]?.id ?? "");
      setScenario("reference");
    } else if (next === "tsunami") {
      setSelectedId(initialGeology.tsunamis[0]?.id ?? "");
      setScenario("reference");
    } else {
      setSelectedId(initialGeology.landslides[0]?.id ?? "");
      setScenario("reference");
    }
  };

  // Automatic geographic preview (DEM elevation, slope, rainfall, PVMBG KRB)
  useEffect(() => {
    if (hazardType === "volcano") return;
    const { latitude, longitude } = hybridCoords;
    if (
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      latitude < -15 ||
      latitude > 10 ||
      longitude < 90 ||
      longitude > 145
    ) {
      setGeoPreview(null);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setGeoPreviewLoading(true);
      try {
        const res = await fetch(
          `/api/simulator/geo-preview?lat=${latitude}&lng=${longitude}&includeSlope=${hazardType === "landslide"}`,
          { signal: controller.signal }
        );
        if (!res.ok) throw new Error("geo-preview failed");
        setGeoPreview((await res.json()) as GeoPreviewData);
      } catch (err) {
        if ((err as { name?: string })?.name !== "AbortError") {
          setGeoPreview(null);
        }
      } finally {
        if (!controller.signal.aborted) setGeoPreviewLoading(false);
      }
    }, 600);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [hazardType, hybridCoords.latitude, hybridCoords.longitude, geoPreviewNonce]);

  const handlePickPoint = (coords: { latitude: number; longitude: number }) => {
    if (hazardType === "earthquake") {
      setEqInput((prev) => ({ ...prev, ...coords }));
    } else if (hazardType === "tsunami") {
      setTsuInput((prev) => ({ ...prev, ...coords }));
    } else if (hazardType === "landslide") {
      setLsInput((prev) => ({ ...prev, ...coords }));
    }
    setHybridResult(null);
    setPickPointMode(false);
  };

  const handleRunHybridSimulation = async () => {
    if (hazardType === "volcano") return;
    setLoading(true);
    setError(null);
    setAiInsight(null);
    setAiBadge(null);
    setSavedJustNow(false);

    try {
      const body =
        hazardType === "earthquake"
          ? { hazardType, ...eqInput }
          : hazardType === "tsunami"
            ? { hazardType, ...tsuInput }
            : { hazardType, ...lsInput };

      const res = await fetch("/api/simulator/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = (await res.json()) as HybridSimulationResult & {
        error?: string;
        issues?: Record<string, string[]>;
      };
      if (!res.ok) {
        const firstIssue = json.issues
          ? Object.entries(json.issues)[0]
          : undefined;
        throw new Error(
          firstIssue
            ? `${json.error} (${firstIssue[0]}: ${firstIssue[1]?.[0]})`
            : json.error || "Gagal menjalankan simulasi."
        );
      }
      setHybridResult(json);

      let prompt = "";
      if (json.hazardType === "earthquake") {
        prompt = `Jelaskan singkat hasil simulasi gempa Mw ${json.inputParameters.magnitude} kedalaman ${json.inputParameters.depthKm} km di ${json.locationName}: PGA episentrum ${json.epicenterPgaG} g, MMI ${json.epicenterMmiRoman}. Berikan kesiapsiagaan; ini skenario, bukan prediksi.`;
      } else if (json.hazardType === "tsunami") {
        prompt = `Jelaskan singkat hasil screening tsunami Tier 1 skenario Mw ${json.inputParameters.magnitude} di ${json.locationName}: ${json.potentialLabel}, ${json.coastalExposureCount} titik pesisir rendah. Inundasi numerik belum tersedia. Beri langkah evakuasi.`;
      } else {
        prompt = `Jelaskan singkat hasil indeks kerawanan gerakan tanah ${json.overallIndex}/5 (${json.classification}) di ${json.locationName}, hujan ${json.inputParameters.rainfallMm24h} mm/24j, lereng ${json.inputParameters.slopeDeg} derajat. Ini indeks skenario, bukan prediksi. Beri mitigasi.`;
      }

      setAiLoading(true);
      fetch("/api/ai/copilot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hazardId: null,
          userCoordinates: json.coordinates,
          customQuestion: prompt.slice(0, 390),
          conversationHistory: [],
        }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then(
          (aiJson: {
            assistantReply?: string;
            engineBadgeLabel?: string;
          } | null) => {
            if (aiJson?.assistantReply) {
              setAiInsight(aiJson.assistantReply);
              setAiBadge(aiJson.engineBadgeLabel ?? null);
            }
          }
        )
        .catch(() => {})
        .finally(() => setAiLoading(false));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Terjadi kesalahan.");
    } finally {
      setLoading(false);
    }
  };

  const loadHistory = async () => {
    try {
      const res = await fetch("/api/simulator/history");
      if (!res.ok) return;
      const json = (await res.json()) as { items?: SimulationHistoryRecord[] };
      setHistoryItems(json.items ?? []);
    } catch {
      // ignore history load failures
    }
  };

  useEffect(() => {
    void loadHistory();
  }, []);

  const handleToggleHistory = () => {
    setHistoryOpen((open) => {
      if (!open) void loadHistory();
      return !open;
    });
  };

  const handleSaveHistory = async () => {
    if (!hybridResult) return;
    setSavingHistory(true);
    const headline =
      hybridResult.hazardType === "earthquake"
        ? `Gempa Mw ${hybridResult.inputParameters.magnitude} · MMI ${hybridResult.epicenterMmiRoman}`
        : hybridResult.hazardType === "tsunami"
          ? `Tsunami Mw ${hybridResult.inputParameters.magnitude} · ${hybridResult.potentialLevel}`
          : `Gerakan Tanah · Indeks ${hybridResult.overallIndex} (${hybridResult.classification})`;
    try {
      const res = await fetch("/api/simulator/history", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hazardType: hybridResult.hazardType,
          locationName: hybridResult.locationName,
          coordinates: hybridResult.coordinates,
          modelVersion: hybridResult.modelVersion,
          summaryHeadline: headline,
          result: hybridResult,
        }),
      });
      if (res.ok) {
        setSavedJustNow(true);
        window.setTimeout(() => setSavedJustNow(false), 2500);
        await loadHistory();
      }
    } finally {
      setSavingHistory(false);
    }
  };

  const handleLoadHistory = (rec: SimulationHistoryRecord) => {
    const r = rec.result;
    setHazardType(r.hazardType);
    setResult(null);
    setPickPointMode(false);
    setError(null);
    setHybridResult(r);
    if (r.hazardType === "earthquake") setEqInput(r.inputParameters);
    else if (r.hazardType === "tsunami") setTsuInput(r.inputParameters);
    else setLsInput(r.inputParameters);
  };

  const handleDeleteHistory = async (id: string) => {
    try {
      await fetch(`/api/simulator/history?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      await loadHistory();
    } catch {
      // ignore
    }
  };

  const handleRunAnalysis = async () => {
    if (hazardType !== "volcano") {
      await handleRunHybridSimulation();
      return;
    }
    if (!selectedId) return;
    if (hazardType === "volcano" && scenario === "custom") {
      if (customRadiusKm < 1 || customRadiusKm > 20) {
        setError("Radius pencarian kustom harus antara 1 hingga 20 km.");
        return;
      }
    }
    setLoading(true);
    setError(null);
    setAiInsight(null);
    setAiBadge(null);

    try {
      const res = await fetch("/api/simulator/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hazardType,
          hazardId: selectedId,
          scenario,
          searchRadiusKm: scenario === "custom" ? customRadiusKm : undefined,
          directionSector,
        }),
      });
      const json = (await res.json()) as AnalysisResult & { error?: string };
      if (!res.ok) {
        throw new Error(json.error || "Gagal menjalankan analisis simulasi.");
      }
      setResult(json);

      if (json.modelAvailable && json.subject) {
        setAiLoading(true);
        const facCount = json.facilities?.items.length ?? 0;
        const inZoneCount =
          json.facilities?.items.filter((f) => f.inExclusionZone).length ?? 0;
        const sectorCount =
          directionSector === "ALL"
            ? facCount
            : (json.facilities?.items.filter(
                (f) => f.directionSector === directionSector
              ).length ?? 0);
        const catSummary = json.facilities?.summary?.categoryCounts
          ? Object.entries(json.facilities.summary.categoryCounts)
              .map(([k, v]) => `${k}: ${v}`)
              .join(", ")
          : "";
        const prompt = `Analisis dampak singkat & kesiapsiagaan untuk ${json.subject.name} (${json.subject.statusLabel}), skenario ${json.scenarioLabel}, arah sektor ${DIRECTION_LABEL_MAP[directionSector]}. Objek OSM: ${facCount} total (${inZoneCount} di radius larangan, ${sectorCount} di sektor ${directionSector}). Kategori: ${catSummary || "tidak tercatat"}. Potensi: ${json.zones?.hazardPotentials.join(", ") || "sesuai PVMBG"}. Gunakan data aktual.`;
        fetch("/api/ai/copilot", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            hazardId: json.subject.id,
            userCoordinates: json.subject.coordinates,
            customQuestion: prompt.slice(0, 390),
            conversationHistory: [],
          }),
        })
          .then((r) => (r.ok ? r.json() : null))
          .then(
            (aiJson: {
              assistantReply?: string;
              engineBadgeLabel?: string;
            } | null) => {
              if (aiJson?.assistantReply) {
                setAiInsight(aiJson.assistantReply);
                setAiBadge(aiJson.engineBadgeLabel ?? null);
              }
            }
          )
          .catch(() => {})
          .finally(() => setAiLoading(false));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Terjadi kesalahan.");
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setResult(null);
    setHybridResult(null);
    setPickPointMode(false);
    setEqInput({
      magnitude: 6.5,
      depthKm: 20,
      ...DEFAULT_SIM_COORDS,
      soilType: "medium",
    });
    setTsuInput({
      magnitude: 7.5,
      depthKm: 20,
      latitude: -8.5,
      longitude: 114.5,
      deformation: "unknown",
      initialWaveHeightM: 0,
    });
    setLsInput({
      ...DEFAULT_SIM_COORDS,
      rainfallMm24h: 100,
      slopeDeg: 25,
      soilType: "clay",
      landCover: "settlement",
      drainage: "moderate",
      disturbance: "none",
    });
    setAiInsight(null);
    setAiBadge(null);
    setError(null);
    setHazardType("volcano");
    setScenario("eruption_buffer");
    setCustomRadiusKm(10);
    setDirectionSector("ALL");
    setSelectedId(initialGeology.volcanoes[0]?.id ?? "");
    setBasemap("topo");
    setShowZones(true);
    setShowFacilities(true);
    setShowWind(false);
  };

  const activeCoords =
    hazardType !== "volcano"
      ? hybridCoords
      : (result?.subject?.coordinates ??
        selectedOption?.coords ?? {
          latitude: -7.54,
          longitude: 110.44,
        });

  return (
    <div className="flex min-h-[100dvh] flex-col bg-tactical-canvas text-tactical-ink lg:h-[100dvh] lg:overflow-hidden">
      {/* A. Header */}
      <header className="shrink-0 border-b border-slate-800/80 bg-[#0B1120]/95 px-4 py-3 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <GeocareLogo className="h-9 w-9 shrink-0" />
            <div>
              <h1 className="text-base font-bold tracking-tight text-tactical-ink sm:text-lg">
                Disaster Impact Simulator
              </h1>
              <p className="text-xs text-tactical-muted">
                Konfigurasi dinamis &amp; simulasi potensi dampak berbasis data aktual MAGMA PVMBG
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="rounded-md border border-emerald-500/40 bg-emerald-950/60 px-2.5 py-1 text-[11.5px] font-semibold text-emerald-300">
              {initialGeology.meta.dataSourceMode === "LIVE_MAGMA_API"
                ? "MAGMA API Live"
                : "Data Simulasi"}
            </span>
            <Link
              href="/"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-700 bg-tactical-panel px-3 py-1.5 text-xs font-semibold text-tactical-ink transition-colors hover:border-tactical-accent hover:bg-tactical-elevated"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Peta Utama</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto grid min-h-0 w-full max-w-[1600px] flex-1 grid-cols-1 gap-4 p-4 lg:grid-cols-[360px_1fr_360px] lg:overflow-hidden">
        {/* B. Dynamic Panel Pengaturan Simulasi */}
        <section className="flex flex-col gap-4 rounded-xl border border-slate-800 bg-tactical-panel p-4 lg:h-full lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain">
          <div className="flex items-center gap-2 border-b border-slate-800 pb-2.5">
            <SlidersHorizontal
              className="h-4 w-4 text-tactical-accent"
              aria-hidden="true"
            />
            <h2 className="text-sm font-bold text-tactical-ink">
              Pengaturan Simulasi
            </h2>
          </div>

          {/* Core Physical Parameters */}
          <div className="space-y-3">
            <div>
              <label
                htmlFor="sim-hazard-type"
                className="block text-xs font-semibold text-tactical-secondary"
              >
                Jenis Bencana
              </label>
              <select
                id="sim-hazard-type"
                value={hazardType}
                onChange={(e) =>
                  handleHazardTypeChange(e.target.value as HazardType)
                }
                className="mt-1 min-h-[40px] w-full rounded-lg border border-tactical-border bg-tactical-canvas px-3 py-1.5 text-[13px] text-tactical-ink"
              >
                <option value="volcano">Gunung Api (Aktif · MVP)</option>
                <option value="earthquake">Gempa Bumi</option>
                <option value="tsunami">Tsunami</option>
                <option value="landslide">Gerakan Tanah</option>
              </select>
            </div>

            <div className={hazardType === "volcano" ? "" : "hidden"}>
              <label
                htmlFor="sim-location-select"
                className="block text-xs font-semibold text-tactical-secondary"
              >
                {hazardType === "volcano"
                  ? "Pilih Gunung Api"
                  : hazardType === "earthquake"
                    ? "Lokasi Pusat Gempa"
                    : hazardType === "tsunami"
                      ? "Lokasi Sumber Tsunami"
                      : "Lokasi Analisis"}
              </label>
              <select
                id="sim-location-select"
                value={selectedId}
                onChange={(e) => setSelectedId(e.target.value)}
                disabled={options.length === 0}
                className="mt-1 min-h-[40px] w-full rounded-lg border border-tactical-border bg-tactical-canvas px-3 py-1.5 text-[13px] text-tactical-ink"
              >
                {options.length === 0 ? (
                  <option value="">Data belum tersedia</option>
                ) : (
                  options.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.label}
                    </option>
                  ))
                )}
              </select>
            </div>

            {/* Dynamic Parameters: GUNUNG API */}
            {hazardType === "volcano" && (
              <>
                <div>
                  <label
                    htmlFor="sim-scenario-select"
                    className="block text-xs font-semibold text-tactical-secondary"
                  >
                    Preset &amp; Skenario
                  </label>
                  <select
                    id="sim-scenario-select"
                    value={scenario}
                    onChange={(e) => setScenario(e.target.value as ScenarioId)}
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-tactical-border bg-tactical-canvas px-3 py-1.5 text-[13px] text-tactical-ink"
                  >
                    <option value="official_radius">
                      Preset: Radius Larangan Resmi PVMBG
                    </option>
                    <option value="eruption_buffer">
                      Preset: Penyangga Erupsi (2.5×)
                    </option>
                    <option value="custom">Custom Scenario (Radius Objek)</option>
                  </select>
                  <p className="mt-1 text-[11px] text-tactical-muted">
                    Preset resmi memakai batas larangan PVMBG tanpa mengubah
                    status maupun zona KRB resmi.
                  </p>
                </div>

                {scenario === "custom" && (
                  <div>
                    <div className="flex items-center justify-between text-xs">
                      <label
                        htmlFor="sim-custom-radius"
                        className="font-semibold text-tactical-secondary"
                      >
                        Radius Pencarian Objek
                      </label>
                      <span className="font-mono font-bold text-tactical-accent">
                        {customRadiusKm} km
                      </span>
                    </div>
                    <input
                      id="sim-custom-radius"
                      type="range"
                      min={1}
                      max={20}
                      step={0.5}
                      value={customRadiusKm}
                      onChange={(e) =>
                        setCustomRadiusKm(Number(e.target.value))
                      }
                      className="mt-1.5 w-full accent-emerald-400"
                    />
                    <div className="flex justify-between text-[10.5px] text-tactical-muted">
                      <span>1 km</span>
                      <span>Maks 20 km</span>
                    </div>
                  </div>
                )}

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-tactical-secondary">
                      <Compass
                        className="h-3.5 w-3.5 text-teal-400"
                        aria-hidden="true"
                      />
                      <span>Arah Mata Angin (Otomatis)</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setWindRefreshNonce((n) => n + 1)}
                      disabled={windLoading}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-tactical-canvas px-2 py-0.5 text-[10.5px] font-medium text-teal-300 transition-colors hover:bg-tactical-elevated disabled:opacity-50"
                      aria-label="Segarkan data arah angin"
                    >
                      <RefreshCw
                        className={`h-3 w-3 ${windLoading ? "animate-spin" : ""}`}
                        aria-hidden="true"
                      />
                      <span>Segarkan</span>
                    </button>
                  </div>

                  <div className="mt-1.5 rounded-lg border border-teal-500/35 bg-teal-950/25 p-2.5 text-xs">
                    {windLoading ? (
                      <p className="text-[11.5px] text-tactical-muted">
                        Mengambil data arah &amp; kecepatan angin aktual...
                      </p>
                    ) : liveWind ? (
                      <div className="flex items-start gap-2.5">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-teal-400/50 bg-tactical-canvas text-teal-300">
                          <Navigation
                            className="h-4 w-4 transition-transform"
                            style={{ transform: `rotate(${liveWind.toDeg}deg)` }}
                            aria-hidden="true"
                          />
                        </div>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <p className="font-bold text-tactical-ink">
                            Menuju {liveWind.toLabel} ({liveWind.toDeg}°)
                          </p>
                          <p className="text-[11px] text-teal-200/90">
                            {liveWind.speedKmh} km/jam
                            {liveWind.gustsKmh
                              ? ` · Hembusan ${liveWind.gustsKmh} km/jam`
                              : ""}{" "}
                            · dari {liveWind.fromLabel} ({liveWind.fromDeg}°)
                          </p>
                          <p className="text-[10.5px] text-tactical-muted">
                            Sektor analisis otomatis mengikuti data Open-Meteo
                            terbaru (tanpa input manual).
                          </p>
                        </div>
                      </div>
                    ) : windError ? (
                      <p className="text-[11px] text-amber-200">
                        Data angin belum tersedia sementara; analisis memakai
                        semua arah (360°).
                      </p>
                    ) : (
                      <p className="text-[11px] text-tactical-muted">
                        Menunggu data angin aktual lokasi terpilih.
                      </p>
                    )}
                  </div>
                </div>
              </>
            )}

            {/* Hybrid Parameters: GEMPA / TSUNAMI / GERAKAN TANAH */}
            {hazardType !== "volcano" && (
              <HybridParameterPanel
                hazardType={hazardType}
                pickPointMode={pickPointMode}
                onTogglePickPoint={() => setPickPointMode((v) => !v)}
                geoPreview={geoPreview}
                geoPreviewLoading={geoPreviewLoading}
                onRefreshGeoPreview={() => setGeoPreviewNonce((n) => n + 1)}
                eqInput={eqInput}
                onChangeEq={setEqInput}
                tsuInput={tsuInput}
                onChangeTsu={setTsuInput}
                lsInput={lsInput}
                onChangeLs={setLsInput}
              />
            )}

            {/* Pre-run configuration summary */}
            {hazardType === "volcano" && selectedOption && (
              <div className="rounded-lg border border-slate-800 bg-tactical-canvas p-2.5 text-[11.5px] text-tactical-secondary">
                <p className="font-semibold text-tactical-accent">
                  Ringkasan Konfigurasi
                </p>
                <p className="mt-1">
                  Objek: <strong>{selectedOption.label}</strong> · Radius
                  analisis: <strong>{effectiveRadiusPreview} km</strong> · Arah:{" "}
                  <strong>{DIRECTION_LABEL_MAP[directionSector]}</strong>
                </p>
              </div>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                disabled={loading || (hazardType === "volcano" && !selectedId)}
                onClick={() => void handleRunAnalysis()}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-tactical-accent px-3 py-2 text-[13px] font-semibold text-tactical-accentDark hover:bg-emerald-300 disabled:opacity-60"
              >
                <Play className="h-4 w-4" aria-hidden="true" />
                <span>
                  {loading
                    ? "Memproses..."
                    : hazardType === "volcano"
                      ? "Jalankan Analisis"
                      : "Mulai Simulasi"}
                </span>
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-700 bg-tactical-canvas px-3 py-2 text-tactical-secondary hover:bg-tactical-elevated hover:text-tactical-ink"
                aria-label="Reset parameter simulasi"
                title="Reset Parameter"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {error && (
              <p
                role="alert"
                className="rounded-lg border border-alert-awasEdge bg-alert-awasBg px-3 py-2 text-xs text-alert-awasText"
              >
                {error}
              </p>
            )}
          </div>

          {/* Separated Visualization Layer Controls */}
          <div className="border-t border-slate-800 pt-3">
            <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-tactical-ink">
              <Eye className="h-3.5 w-3.5 text-teal-300" aria-hidden="true" />
              <span>Tampilan Peta (Visualisasi Saja)</span>
            </p>
            <div className="space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-tactical-canvas px-3 py-2">
                <span className="text-tactical-secondary">Peta Dasar</span>
                <div className="inline-flex overflow-hidden rounded-md border border-slate-700 bg-tactical-panel p-0.5 text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setBasemap("topo")}
                    aria-pressed={basemap === "topo"}
                    className={`rounded px-2 py-0.5 transition-colors ${
                      basemap === "topo"
                        ? "bg-emerald-600 text-white"
                        : "text-slate-300 hover:text-white"
                    }`}
                  >
                    Topografi
                  </button>
                  <button
                    type="button"
                    onClick={() => setBasemap("street")}
                    aria-pressed={basemap === "street"}
                    className={`rounded px-2 py-0.5 transition-colors ${
                      basemap === "street"
                        ? "bg-emerald-600 text-white"
                        : "text-slate-300 hover:text-white"
                    }`}
                  >
                    Peta Jalan
                  </button>
                </div>
              </div>
              <label className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-tactical-canvas px-3 py-2">
                <span className="flex items-center gap-2 text-tactical-secondary">
                  <Layers className="h-3.5 w-3.5 text-red-400" aria-hidden="true" />
                  <span>Zona Radius &amp; Penyangga</span>
                </span>
                <input
                  type="checkbox"
                  checked={showZones}
                  onChange={(e) => setShowZones(e.target.checked)}
                  className="accent-emerald-400"
                />
              </label>
              <label className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-tactical-canvas px-3 py-2">
                <span className="flex items-center gap-2 text-tactical-secondary">
                  <Building2 className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                  <span>Marker Fasilitas Umum</span>
                </span>
                <input
                  type="checkbox"
                  checked={showFacilities}
                  onChange={(e) => setShowFacilities(e.target.checked)}
                  className="accent-emerald-400"
                />
              </label>
              <label className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-tactical-canvas px-3 py-2">
                <span className="flex items-center gap-2 text-tactical-secondary">
                  <Wind className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                  <span>Arah Angin (Open-Meteo)</span>
                </span>
                <input
                  type="checkbox"
                  checked={showWind}
                  onChange={(e) => setShowWind(e.target.checked)}
                  className="accent-sky-400"
                />
              </label>
            </div>
          </div>
        </section>

        {/* C. Peta Simulasi */}
        <section className="h-[460px] lg:h-full lg:min-h-0">
          <SimulatorMapCanvas
            center={activeCoords}
            subjectName={
              hazardType !== "volcano"
                ? (hybridResult?.locationName ?? "Titik Simulasi")
                : (result?.subject?.name ??
                  selectedOption?.label ??
                  "Lokasi Simulasi")
            }
            hazardType={hazardType}
            simulationGeoJson={
              hazardType !== "volcano" ? (hybridResult?.geoJson ?? null) : null
            }
            pickPointMode={pickPointMode}
            onPickPoint={handlePickPoint}
            exclusionRadiusKm={result?.zones?.exclusionRadiusKm ?? 0}
            analysisRadiusKm={result?.zones?.analysisRadiusKm ?? 0}
            directionSector={directionSector}
            basemap={basemap}
            onChangeBasemap={setBasemap}
            showZones={showZones}
            showFacilities={showFacilities}
            showWind={showWind}
            onToggleWind={() => setShowWind((v) => !v)}
            facilities={result?.facilities?.items ?? []}
            isVolcano={hazardType === "volcano"}
          />
        </section>

        {/* D & E. Panel Hasil Analisis + AI Insight */}
        <section className="flex flex-col gap-4 lg:h-full lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain lg:pr-1">
          {hazardType !== "volcano" && (
            <div className="rounded-xl border border-slate-800 bg-tactical-panel p-4">
              <HybridResultPanel
                result={hybridResult}
                loading={loading}
                onRerun={() => void handleRunHybridSimulation()}
                onSaveHistory={() => void handleSaveHistory()}
                savingHistory={savingHistory}
                savedJustNow={savedJustNow}
                historyOpen={historyOpen}
                onToggleHistory={handleToggleHistory}
                historyItems={historyItems}
                onLoadHistory={handleLoadHistory}
                onDeleteHistory={(id) => void handleDeleteHistory(id)}
              />
            </div>
          )}
          <div
            className={`rounded-xl border border-slate-800 bg-tactical-panel p-4 ${
              hazardType !== "volcano" ? "hidden" : ""
            }`}
          >
            <h2 className="text-sm font-bold text-tactical-ink">
              Hasil Analisis Dampak
            </h2>

            {!result && !loading && (
              <p className="mt-2.5 text-[13px] leading-relaxed text-tactical-muted">
                Sesuaikan parameter di panel kiri, periksa ringkasan
                konfigurasi, lalu tekan <strong>Jalankan Analisis</strong>.
              </p>
            )}

            {result && !result.modelAvailable && (
              <div className="mt-3 space-y-2 rounded-xl border border-amber-500/50 bg-amber-950/35 p-3.5 text-[12.5px] leading-relaxed text-amber-100">
                <div className="flex items-center gap-2 font-bold">
                  <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Data Belum Tersedia</span>
                </div>
                <p>{result.unavailableReason}</p>
                <p className="text-[11.5px] text-amber-200/80">
                  {result.metadata.disclaimer}
                </p>
              </div>
            )}

            {result && result.modelAvailable && result.subject && (() => {
              const allItems = result.facilities?.items ?? [];
              const inExclCount = allItems.filter((f) => f.inExclusionZone).length;
              const inSectorItems =
                directionSector === "ALL"
                  ? allItems
                  : allItems.filter((f) => f.directionSector === directionSector);
              const displayItems = [...allItems].sort((a, b) => {
                const aIn = directionSector === "ALL" || a.directionSector === directionSector ? 1 : 0;
                const bIn = directionSector === "ALL" || b.directionSector === directionSector ? 1 : 0;
                if (bIn !== aIn) return bIn - aIn;
                if (b.inExclusionZone !== a.inExclusionZone) {
                  return b.inExclusionZone ? 1 : -1;
                }
                return a.distanceKm - b.distanceKm;
              });
              const categoryEntries = Object.entries(
                result.facilities?.summary?.categoryCounts ?? {}
              ).sort((a, b) => b[1] - a[1]);

              return (
              <div className="mt-3 space-y-3 text-[12.5px]">
                <div className="rounded-lg border border-slate-800 bg-tactical-canvas p-3">
                  <p className="font-bold text-tactical-ink">
                    {result.subject.name}
                  </p>
                  <p className="text-xs text-teal-300">
                    {result.subject.statusLabel} · {result.scenarioLabel}
                  </p>
                  <p className="mt-1 text-xs text-tactical-muted">
                    Wilayah: {result.zones?.krbLookup?.kabKota || "—"}{" "}
                    {result.subject.province ? `(${result.subject.province})` : ""}
                  </p>
                </div>

                {/* KPI Summary Cards */}
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-lg border border-slate-800 bg-tactical-canvas p-2.5">
                    <p className="text-[10.5px] text-tactical-muted">Total Objek</p>
                    <p className="font-mono text-base font-bold text-tactical-ink">
                      {allItems.length}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-tactical-canvas p-2.5">
                    <p className="text-[10.5px] text-tactical-muted">Dalam Radius Resmi</p>
                    <p
                      className={`font-mono text-base font-bold ${
                        inExclCount > 0 ? "text-rose-400" : "text-emerald-400"
                      }`}
                    >
                      {inExclCount}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-tactical-canvas p-2.5">
                    <p className="text-[10.5px] text-tactical-muted">
                      Sektor {directionSector === "ALL" ? "360°" : directionSector}
                    </p>
                    <p className="font-mono text-base font-bold text-teal-300">
                      {inSectorItems.length}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-tactical-canvas p-2.5">
                    <p className="text-[10.5px] text-tactical-muted">Ketinggian</p>
                    <p className="font-mono text-base font-bold text-tactical-ink">
                      {result.subject.elevationMeters
                        ? `${result.subject.elevationMeters.toLocaleString("id-ID")} m`
                        : "—"}
                    </p>
                  </div>
                </div>

                {/* Ringkasan per Kategori */}
                {categoryEntries.length > 0 && (
                  <div>
                    <p className="mb-1.5 text-xs font-semibold text-tactical-secondary">
                      Ringkasan Kategori Fasilitas
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {categoryEntries.map(([cat, count]) => (
                        <span
                          key={cat}
                          className="rounded-md border border-slate-700 bg-tactical-canvas px-2 py-0.5 text-[11px] text-tactical-secondary"
                        >
                          {cat}: <strong className="text-tactical-ink">{count}</strong>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Distribusi 8 Arah Mata Angin */}
                {result.facilities?.summary?.sectorCounts && allItems.length > 0 && (
                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <p className="text-xs font-semibold text-tactical-secondary">
                        Distribusi Arah Mata Angin
                      </p>
                      {directionSector !== "ALL" && (
                        <button
                          type="button"
                          onClick={() => setDirectionSector("ALL")}
                          className="text-[10.5px] font-semibold text-teal-300 hover:underline"
                        >
                          Tampilkan Semua
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-4 gap-1.5">
                      {result.facilities.summary.sectorCounts.map((sec) => {
                        const active = directionSector === sec.id;
                        return (
                          <button
                            key={sec.id}
                            type="button"
                            onClick={() =>
                              setDirectionSector(active ? "ALL" : sec.id)
                            }
                            title={`${sec.label}: ${sec.total} objek (${sec.inExclusionZone} di radius larangan)`}
                            className={`rounded-lg border px-1.5 py-1.5 text-center transition-colors ${
                              active
                                ? "border-teal-400 bg-teal-950/70 text-teal-200"
                                : sec.total > 0
                                  ? "border-slate-700 bg-tactical-canvas text-tactical-ink hover:border-teal-500/60"
                                  : "border-slate-800/70 bg-tactical-canvas/40 text-slate-500"
                            }`}
                          >
                            <div className="text-[10px] font-bold">{sec.id}</div>
                            <div className="font-mono text-xs font-bold">
                              {sec.total}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {result.zones && result.zones.hazardPotentials.length > 0 && (
                  <div>
                    <p className="mb-1.5 text-xs font-semibold text-tactical-secondary">
                      Potensi Bahaya Tercatat (PVMBG)
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {result.zones.hazardPotentials.map((h) => (
                        <span
                          key={h}
                          className="rounded-md border border-orange-500/40 bg-orange-950/50 px-2 py-0.5 text-[11px] font-medium text-orange-200"
                        >
                          {h}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {result.subject.officialRecommendations &&
                  result.subject.officialRecommendations.length > 0 && (
                    <div className="rounded-lg border border-amber-500/30 bg-amber-950/20 p-2.5 text-[11.5px] leading-relaxed text-amber-100/90">
                      <p className="mb-1 font-semibold text-amber-200">
                        Rekomendasi Resmi PVMBG
                      </p>
                      <p className="line-clamp-4">
                        {result.subject.officialRecommendations[0]}
                      </p>
                    </div>
                  )}

                <div>
                  <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-tactical-secondary">
                    <Building2 className="h-3.5 w-3.5 text-tactical-accent" aria-hidden="true" />
                    <span>
                      Objek Teridentifikasi ({allItems.length})
                    </span>
                  </p>
                  {result.facilities?.status === "UNAVAILABLE" ? (
                    <p className="rounded-lg border border-slate-800 bg-tactical-canvas p-2.5 text-xs text-tactical-muted">
                      Data fasilitas belum tersedia (layanan OpenStreetMap tidak
                      dapat dijangkau saat ini).
                    </p>
                  ) : displayItems.length > 0 ? (
                    <ul className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                      {displayItems.map((fac) => {
                        const inSector =
                          directionSector === "ALL" ||
                          fac.directionSector === directionSector;
                        return (
                          <li
                            key={fac.id}
                            className={`flex items-start justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs transition-opacity ${
                              inSector
                                ? "border-slate-700 bg-tactical-canvas"
                                : "border-slate-800/60 bg-tactical-canvas/50 opacity-50"
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-tactical-ink">
                                {fac.name}
                              </p>
                              <p className="text-[11px] text-tactical-muted">
                                {fac.category}
                                {fac.directionSector
                                  ? ` · ${fac.directionSector} (${fac.bearingDeg ?? "—"}°)`
                                  : ""}
                              </p>
                            </div>
                            <span
                              className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10.5px] font-semibold ${
                                fac.inExclusionZone
                                  ? "bg-rose-950 text-rose-300"
                                  : "bg-slate-800 text-emerald-300"
                              }`}
                            >
                              {fac.distanceKm} km
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p className="rounded-lg border border-slate-800 bg-tactical-canvas p-2.5 text-xs text-tactical-muted">
                      Tidak ada objek yang tercatat di OpenStreetMap dalam
                      radius analisis ini.
                    </p>
                  )}
                </div>

                <div className="rounded-lg border border-slate-800 bg-tactical-canvas/80 p-2.5 text-[11px] leading-relaxed text-tactical-muted">
                  <div className="mb-1 flex items-center gap-1 font-semibold text-amber-200">
                    <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Batasan, Sumber &amp; Versi Model</span>
                  </div>
                  <p>{result.metadata.disclaimer}</p>
                  <p className="mt-1">
                    Model: {result.metadata.modelVersion}
                  </p>
                  <p className="mt-0.5">
                    Sumber: {result.metadata.source} ·{" "}
                    {new Date(result.metadata.fetchedAt).toLocaleString("id-ID")}
                  </p>
                </div>
              </div>
              );
            })()}
          </div>

          <div className="rounded-xl border border-slate-800 bg-tactical-panel p-4">
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-sm font-bold text-tactical-ink">
                <Sparkles
                  className="h-4 w-4 text-tactical-accent"
                  aria-hidden="true"
                />
                <span>AI Insight</span>
              </div>
              {aiBadge && (
                <span className="rounded-full border border-emerald-500/40 bg-emerald-950/60 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                  {aiBadge}
                </span>
              )}
            </div>

            {aiLoading ? (
              <p className="text-xs text-tactical-muted">
                Menyusun penjelasan dampak &amp; rekomendasi kesiapsiagaan...
              </p>
            ) : aiInsight ? (
              <p className="whitespace-pre-line text-[12.5px] leading-relaxed text-tactical-secondary">
                {aiInsight}
              </p>
            ) : (
              <p className="text-xs leading-relaxed text-tactical-muted">
                Setelah analisis dijalankan, GEoCARE AI akan menjelaskan potensi
                dampak dan rekomendasi kesiapsiagaan berdasarkan data aktual
                yang diterima dari backend.
              </p>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
