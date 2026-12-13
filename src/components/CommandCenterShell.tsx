"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  FileText,
  ListFilter,
  Map as MapIcon,
  Plane,
  Route,
  Sparkles,
  Wind,
} from "lucide-react";
import {
  assessNearestHazard,
  isWithinIndonesiaMapBounds,
} from "@/lib/geo";
import { AircraftDetailPanel } from "@/components/flights/AircraftDetailPanel";
import { BottomAttributionBar } from "@/components/hud/BottomAttributionBar";
import { TopHudBar } from "@/components/hud/TopHudBar";
import {
  UserGuideModal,
  type GuideSection,
} from "@/components/hud/UserGuideModal";
import { CompactProximityBar } from "@/components/map/CompactProximityBar";
import {
  GeologicalMapCanvas,
  type BasemapStyleId,
  type WmsLayerId,
} from "@/components/map/GeologicalMapCanvas";
import { MapLegend } from "@/components/map/MapLegend";
import {
  HazardFeedPanel,
  type FeedFilterCategory,
} from "@/components/panels/HazardFeedPanel";
import { IncidentReportsPanel } from "@/components/panels/IncidentReportsPanel";
import { RightWorkspacePanel } from "@/components/panels/RightWorkspacePanel";
import {
  classifyFlightFreshness,
  computeFlightCounts,
} from "@/services/flights/normalization";
import {
  appendFlightSamples,
  buildFlightRouteCollection,
  type FlightTrackHistory,
} from "@/services/flights/trackHistory";
import type {
  CommunityReport,
  Coordinates,
  CopilotMapAction,
  GeologicalHazard,
  GeologyApiResponse,
  LocationAwarenessResult,
} from "@/types/geology";
import type {
  AdsbConnectionStatus,
  FlightFeed,
  FlightPosition,
} from "@/types/flights";

interface CommandCenterShellProps {
  initialGeology: GeologyApiResponse;
  initialReports: CommunityReport[];
}

type MobilePane = "map" | "hazards" | "copilot";

const BASEMAP_SEQUENCE: BasemapStyleId[] = [
  "esri-world-topo",
  "osm-standard",
];

const EMPTY_FLIGHT_FEED: FlightFeed = {
  status: "UNAVAILABLE",
  connectionStatus: "UPDATING",
  flights: [],
  counts: {
    currentFlightCount: 0,
    delayedFlightCount: 0,
    staleFlightCount: 0,
    airborneCount: 0,
    onGroundCount: 0,
  },
  snapshotTime: null,
  lastSuccessfulFetchAt: null,
  lastAttemptAt: null,
  fetchedAt: null,
  refreshAfterSeconds: 900,
  retryAfterSeconds: null,
  authMode: "ANONYMOUS",
  cacheHit: false,
  isFallbackSnapshot: false,
  remainingCredits: null,
  rawStateCount: 0,
  ignoredStateCount: 0,
  error: null,
};

export function CommandCenterShell({
  initialGeology,
  initialReports,
}: CommandCenterShellProps) {
  const [geology, setGeology] = useState<GeologyApiResponse>(initialGeology);
  const [reports, setReports] = useState<CommunityReport[]>(initialReports);
  const [isLoadingGeology, setIsLoadingGeology] = useState<boolean>(false);
  const [geologyError, setGeologyError] = useState<string | null>(null);
  const [refreshNotice, setRefreshNotice] = useState<string | null>(null);

  const allHazards = useMemo<GeologicalHazard[]>(
    () => [
      ...geology.volcanoes,
      ...geology.earthquakes,
      ...geology.landslides,
      ...geology.tsunamis,
    ],
    [geology]
  );

  const [activeFilter, setActiveFilter] = useState<FeedFilterCategory>("ALL");
  const [selectedHazardId, setSelectedHazardId] = useState<string | null>(
    allHazards[0]?.id ?? null
  );
  const [selectedReport, setSelectedReport] =
    useState<CommunityReport | null>(null);

  const [userLocation, setUserLocation] = useState<Coordinates | null>(null);
  const [krbResult, setKrbResult] = useState<LocationAwarenessResult | null>(
    null
  );
  const [krbLoading, setKrbLoading] = useState<boolean>(false);
  const [gpsLoading, setGpsLoading] = useState<boolean>(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [pickLocationMode, setPickLocationMode] = useState<boolean>(false);

  const [is3DView, setIs3DView] = useState<boolean>(false);
  const [basemap, setBasemap] = useState<BasemapStyleId>("esri-world-topo");
  const [activeWmsLayer, setActiveWmsLayer] = useState<WmsLayerId | null>(null);
  const [showHazardZones, setShowHazardZones] = useState<boolean>(true);
  const [showWindLayer, setShowWindLayer] = useState<boolean>(true);
  const [showFlightMarkers, setShowFlightMarkers] = useState<boolean>(false);
  const [showFlightRoutes, setShowFlightRoutes] = useState<boolean>(false);
  const [flightFeed, setFlightFeed] = useState<FlightFeed>(EMPTY_FLIGHT_FEED);
  const [isLoadingFlights, setIsLoadingFlights] = useState<boolean>(false);
  const [flightHistory, setFlightHistory] = useState<FlightTrackHistory>({});
  const [selectedFlightId, setSelectedFlightId] = useState<string | null>(null);
  const lastSeenFlightRef = useRef<FlightPosition | null>(null);
  const [flightClock, setFlightClock] = useState(() =>
    Math.floor(Date.now() / 1000)
  );
  const [motionPaused] = useState<boolean>(false);
  const [mobilePane, setMobilePane] = useState<MobilePane>("map");
  const [leftSidebarOpen, setLeftSidebarOpen] = useState<boolean>(false);
  const [rightSidebarOpen, setRightSidebarOpen] = useState<boolean>(false);
  const [rightPanelMode, setRightPanelMode] = useState<"ai" | "reports">("ai");
  const [guideOpen, setGuideOpen] = useState<boolean>(false);
  const [guideSection, setGuideSection] = useState<GuideSection>("usage");
  const [focusCopilotNonce, setFocusCopilotNonce] = useState<number>(0);
  const [detailRequest, setDetailRequest] = useState<{
    hazardId: string;
    nonce: number;
  } | null>(null);
  const guideTriggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!showFlightMarkers && !showFlightRoutes) return;

    let active = true;
    let timer: number | null = null;
    let controller: AbortController | null = null;
    let refreshAfterSeconds = 900;

    const pollFlights = async () => {
      controller = new AbortController();
      setIsLoadingFlights(true);
      try {
        const response = await fetch("/api/flights", {
          cache: "no-store",
          signal: controller.signal,
        });
        const feed = (await response.json()) as FlightFeed;
        if (!response.ok) {
          throw new Error(
            feed.error ?? `Flight API gagal (HTTP ${response.status}).`
          );
        }
        if (!active) return;

        setFlightFeed(feed);
        refreshAfterSeconds = Math.max(30, feed.refreshAfterSeconds);
        if (feed.status === "AVAILABLE") {
          setFlightHistory((history) =>
            appendFlightSamples(
              history,
              feed.flights,
              Math.floor(Date.now() / 1000)
            )
          );
        }
      } catch (error) {
        if (controller.signal.aborted || !active) return;
        const attemptIso = new Date().toISOString();
        setFlightFeed((current) => {
          const hasSnapshot = current.flights.length > 0;
          return {
            ...current,
            status: "UNAVAILABLE",
            connectionStatus: hasSnapshot ? "STALE" : "UNAVAILABLE",
            lastAttemptAt: attemptIso,
            isFallbackSnapshot: hasSnapshot,
            error:
              error instanceof Error
                ? "Tidak dapat terhubung ke layanan data penerbangan."
                : "Tidak dapat menghubungi layanan ADS-B.",
          };
        });
        refreshAfterSeconds = 60;
      } finally {
        if (active) {
          setIsLoadingFlights(false);
          timer = window.setTimeout(
            () => void pollFlights(),
            refreshAfterSeconds * 1000
          );
        }
      }
    };

    void pollFlights();
    return () => {
      active = false;
      if (timer !== null) window.clearTimeout(timer);
      controller?.abort();
    };
  }, [showFlightMarkers, showFlightRoutes]);

  useEffect(() => {
    if (!showFlightMarkers && !showFlightRoutes) return;
    setFlightClock(Math.floor(Date.now() / 1000));
    const timer = window.setInterval(
      () => setFlightClock(Math.floor(Date.now() / 1000)),
      15_000
    );
    return () => window.clearInterval(timer);
  }, [showFlightMarkers, showFlightRoutes]);

  const displayedFlights = useMemo(
    () =>
      flightFeed.flights.map((flight) => {
        const cls = classifyFlightFreshness(flight.positionTime, flightClock);
        return {
          ...flight,
          ...cls,
        };
      }),
    [flightClock, flightFeed.flights]
  );

  const flightCounts = useMemo(
    () => computeFlightCounts(displayedFlights, flightClock),
    [displayedFlights, flightClock]
  );
  const currentFlightCount = flightCounts.currentFlightCount;

  const adsbConnectionStatus = useMemo<AdsbConnectionStatus>(() => {
    if (isLoadingFlights && displayedFlights.length === 0) return "UPDATING";
    if (
      flightFeed.status === "UNAVAILABLE" ||
      flightFeed.status === "RATE_LIMITED" ||
      flightFeed.status === "UNCONFIGURED"
    ) {
      if (displayedFlights.length === 0) return "UNAVAILABLE";
      return flightCounts.currentFlightCount + flightCounts.delayedFlightCount > 0
        ? "DEGRADED"
        : "STALE";
    }
    if (displayedFlights.length === 0) return "EMPTY";
    if (flightCounts.currentFlightCount > 0) return "CONNECTED";
    if (flightCounts.delayedFlightCount > 0) return "DEGRADED";
    return "STALE";
  }, [
    isLoadingFlights,
    flightFeed.status,
    displayedFlights.length,
    flightCounts,
  ]);

  const adsbStatusDisplay = useMemo(() => {
    const activeTotal =
      flightCounts.currentFlightCount + flightCounts.delayedFlightCount;
    const fmt = (iso: string | null) =>
      iso
        ? new Date(iso).toLocaleTimeString("id-ID", {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          })
        : "—";
    const tooltipLines = [
      `Status ADS-B: ${adsbConnectionStatus}`,
      `Fresh (≤30d): ${flightCounts.currentFlightCount} (Udara: ${flightCounts.airborneCount}, Darat: ${flightCounts.onGroundCount})`,
      `Delayed (31–60d): ${flightCounts.delayedFlightCount}`,
      `Stale (>60d): ${flightCounts.staleFlightCount}`,
      `Terakhir berhasil: ${fmt(flightFeed.lastSuccessfulFetchAt)}`,
      `Percobaan terakhir: ${fmt(flightFeed.lastAttemptAt)}`,
    ];
    if (flightFeed.error) tooltipLines.push(`Catatan: ${flightFeed.error}`);
    const tooltip = tooltipLines.join("\n");

    switch (adsbConnectionStatus) {
      case "UPDATING":
        return {
          text: "Memperbarui data ADS-B...",
          tone: "border-sky-500/50 text-sky-200",
          tooltip,
        };
      case "CONNECTED":
        return {
          text: `${flightCounts.currentFlightCount} pesawat · ADS-B Connected`,
          tone: "border-emerald-500/50 text-emerald-200",
          tooltip,
        };
      case "DEGRADED":
        return {
          text: `${activeTotal} pesawat · Data terlambat`,
          tone: "border-amber-500/60 text-amber-200",
          tooltip,
        };
      case "STALE":
        return {
          text: `${flightCounts.staleFlightCount} pesawat · Data usang`,
          tone: "border-orange-500/60 text-orange-200",
          tooltip,
        };
      case "EMPTY":
        return {
          text: "0 pesawat · Tidak ada posisi terdeteksi",
          tone: "border-slate-600 text-slate-200",
          tooltip,
        };
      case "UNAVAILABLE":
        return {
          text: "ADS-B Unavailable · Koneksi API bermasalah",
          tone: "border-rose-500/60 text-rose-200",
          tooltip,
        };
    }
  }, [adsbConnectionStatus, flightCounts, flightFeed]);

  const handleSelectFlight = useCallback((icao24: string) => {
    setSelectedFlightId((prev) => (prev === icao24 ? null : icao24));
  }, []);

  const selectedFlightMatch = useMemo(
    () =>
      selectedFlightId
        ? displayedFlights.find((f) => f.icao24 === selectedFlightId) ?? null
        : null,
    [displayedFlights, selectedFlightId]
  );

  useEffect(() => {
    if (selectedFlightMatch) {
      lastSeenFlightRef.current = selectedFlightMatch;
    } else if (!selectedFlightId) {
      lastSeenFlightRef.current = null;
    }
  }, [selectedFlightMatch, selectedFlightId]);

  const activeSelectedFlight =
    selectedFlightMatch ??
    (selectedFlightId &&
    lastSeenFlightRef.current?.icao24 === selectedFlightId
      ? lastSeenFlightRef.current
      : null);

  const selectedFlightTrack = useMemo(
    () => (selectedFlightId ? flightHistory[selectedFlightId] ?? [] : []),
    [flightHistory, selectedFlightId]
  );

  const flightRoutes = useMemo(
    () => buildFlightRouteCollection(flightHistory, flightClock),
    [flightClock, flightHistory]
  );

  useEffect(() => {
    if (mobilePane === "map") {
      const timer = window.setTimeout(() => {
        window.dispatchEvent(new Event("resize"));
      }, 60);
      return () => window.clearTimeout(timer);
    }
  }, [mobilePane]);

  const selectedHazard = useMemo(
    () => allHazards.find((h) => h.id === selectedHazardId) ?? null,
    [allHazards, selectedHazardId]
  );

  const nearestAssessment = useMemo(
    () =>
      userLocation ? assessNearestHazard(userLocation, allHazards) : null,
    [userLocation, allHazards]
  );

  const mapHazards = useMemo(() => {
    if (activeFilter === "ALL") return allHazards;
    if (activeFilter === "VOLCANO") return geology.volcanoes;
    if (activeFilter === "EARTHQUAKE") {
      return [...geology.earthquakes, ...geology.tsunamis];
    }
    if (activeFilter === "LANDSLIDE") return geology.landslides;
    return [];
  }, [activeFilter, allHazards, geology]);

  const mapReports = useMemo(() => {
    if (activeFilter === "ALL" || activeFilter === "REPORT") {
      return reports.filter(
        (r) => (r.status ?? "DIPUBLIKASIKAN") === "DIPUBLIKASIKAN"
      );
    }
    return [];
  }, [activeFilter, reports]);

  const handleCycleBasemap = useCallback(() => {
    setBasemap((current) => {
      const idx = BASEMAP_SEQUENCE.indexOf(current);
      return BASEMAP_SEQUENCE[(idx + 1) % BASEMAP_SEQUENCE.length];
    });
  }, []);

  const handleCloseGuide = useCallback(() => {
    setGuideOpen(false);
    window.setTimeout(() => {
      guideTriggerRef.current?.focus();
    }, 0);
  }, []);

  const handleRefreshGeology = useCallback(async () => {
    setIsLoadingGeology(true);
    setGeologyError(null);
    setRefreshNotice(null);

    try {
      const res = await fetch("/api/geology", { cache: "no-store" });
      const json = (await res.json()) as GeologyApiResponse & {
        error?: string;
      };
      if (res.status === 429) {
        setRefreshNotice(
          json.error ||
            "Interval minimum pembaruan adalah 3 detik sesuai aturan rate-limit."
        );
        return;
      }
      if (!res.ok) {
        throw new Error(json.error || "Gagal menyegarkan data geologi.");
      }
      setGeology(json);
    } catch (err) {
      setGeologyError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat menyegarkan data."
      );
    } finally {
      setIsLoadingGeology(false);
    }
  }, []);

  const handleSelectHazard = useCallback((hazard: GeologicalHazard) => {
    setSelectedReport(null);
    setSelectedHazardId(hazard.id);
  }, []);

  const handleOpenHazardDetail = useCallback((hazard: GeologicalHazard) => {
    setSelectedReport(null);
    setSelectedHazardId(hazard.id);
    setLeftSidebarOpen(true);
    setActiveFilter((current) => {
      if (current === "ALL") return current;
      if (current === "VOLCANO" && hazard.kind === "volcano") return current;
      if (
        current === "EARTHQUAKE" &&
        (hazard.kind === "earthquake" || hazard.kind === "tsunami")
      ) {
        return current;
      }
      if (current === "LANDSLIDE" && hazard.kind === "landslide") return current;
      return "ALL";
    });
    if (window.innerWidth < 768) {
      setMobilePane("hazards");
    }
    setDetailRequest({ hazardId: hazard.id, nonce: Date.now() });
  }, []);

  const handleSelectReport = useCallback((report: CommunityReport) => {
    setSelectedReport(report);
    if (window.innerWidth < 768) {
      setMobilePane("map");
    }
  }, []);

  const handleApplyLocation = useCallback(
    (coords: Coordinates) => {
      if (!isWithinIndonesiaMapBounds(coords)) {
        setGpsError("Lokasi harus berada dalam rentang wilayah Indonesia.");
        return;
      }

      setGpsError(null);
      setPickLocationMode(false);
      setUserLocation(coords);
      const nearest = assessNearestHazard(coords, allHazards);
      if (nearest) {
        setSelectedHazardId(nearest.hazard.id);
      }

      setKrbLoading(true);
      fetch(
        `/api/magma/location-awareness?lat=${coords.latitude}&lng=${coords.longitude}`
      )
        .then((res) => (res.ok ? res.json() : null))
        .then((data: LocationAwarenessResult | null) => {
          if (data) setKrbResult(data);
        })
        .catch(() => {
          // Keep Haversine proximity active if upstream KRB lookup fails.
        })
        .finally(() => setKrbLoading(false));
    },
    [allHazards]
  );

  const handleRequestGps = useCallback(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGpsError("Peramban ini tidak mendukung Geolocation.");
      return;
    }

    setGpsLoading(true);
    setGpsError(null);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsLoading(false);
        handleApplyLocation({
          latitude: Number(pos.coords.latitude.toFixed(4)),
          longitude: Number(pos.coords.longitude.toFixed(4)),
        });
      },
      (err) => {
        setGpsLoading(false);
        setGpsError(
          err.code === err.PERMISSION_DENIED
            ? "Izin akses lokasi ditolak pengguna."
            : "Sinyal lokasi perangkat belum tersedia."
        );
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }, [handleApplyLocation]);

  const handleReportCreated = useCallback((created: CommunityReport) => {
    setReports((prev) => [created, ...prev]);
    if ((created.status ?? "DIPUBLIKASIKAN") === "DIPUBLIKASIKAN") {
      setSelectedReport(created);
    }
  }, []);

  const handleReportUpdated = useCallback((updated: CommunityReport) => {
    setReports((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
    setSelectedReport((prev) => (prev?.id === updated.id ? updated : prev));
  }, []);

  const handleReportDeleted = useCallback((reportId: string) => {
    setReports((prev) => prev.filter((r) => r.id !== reportId));
    setSelectedReport((prev) => (prev?.id === reportId ? null : prev));
  }, []);

  const handleReportsSynced = useCallback((nextReports: CommunityReport[]) => {
    setReports(nextReports);
  }, []);

  const handleTogglePickLocation = useCallback(() => {
    setPickLocationMode((prev) => !prev);
    if (window.innerWidth < 768) {
      setMobilePane("map");
    }
  }, []);

  const handleSelectNavbarFilter = useCallback((filter: FeedFilterCategory) => {
    setActiveFilter(filter);
    setLeftSidebarOpen(true);
    if (window.innerWidth < 768) {
      setMobilePane("hazards");
    }
  }, []);

  const handleOpenAiAssistant = useCallback(() => {
    setRightPanelMode("ai");
    setRightSidebarOpen(true);
    if (window.innerWidth < 768) {
      setMobilePane("copilot");
    }
  }, []);

  const handleOpenReportsPanel = useCallback(() => {
    setRightPanelMode("reports");
    setRightSidebarOpen(true);
    if (window.innerWidth < 768) {
      setMobilePane("copilot");
    }
  }, []);

  const handleOpenGuideSection = useCallback((section: GuideSection = "usage") => {
    setGuideSection(section);
    setGuideOpen(true);
  }, []);

  const handleExecuteMapAction = useCallback(
    (action: CopilotMapAction): { ok: boolean; message: string } => {
      switch (action.action) {
        case "RESET_MAP_FILTER":
          setActiveFilter("ALL");
          setShowHazardZones(true);
          setSelectedReport(null);
          return {
            ok: true,
            message: "Filter peta direset ke seluruh data Indonesia.",
          };

        case "FILTER_MARKERS": {
          const categoryLabelMap: Record<string, string> = {
            ALL: "Semua Kategori",
            VOLCANO: "Gunung Api",
            EARTHQUAKE: "Gempa Bumi",
            LANDSLIDE: "Gerakan Tanah",
            REPORT: "Laporan Warga",
          };
          const catLabel =
            categoryLabelMap[action.payload.category] ??
            action.payload.category;
          setActiveFilter(action.payload.category);
          setLeftSidebarOpen(true);
          if (window.innerWidth < 768) setMobilePane("hazards");
          return {
            ok: true,
            message: `Peta difilter: ${catLabel}${
              action.payload.status ? ` (${action.payload.status})` : ""
            }`,
          };
        }

        case "TOGGLE_MAP_LAYER":
          if (action.payload.layer === "hazard_zones") {
            const next = Boolean(action.payload.enabled);
            setShowHazardZones(next);
            return {
              ok: true,
              message: next
                ? "Layer Area Bahaya ditampilkan."
                : "Layer Area Bahaya disembunyikan.",
            };
          }
          if (action.payload.layer === "3d") {
            const next = Boolean(action.payload.enabled);
            setIs3DView(next);
            return {
              ok: true,
              message: next ? "Mode peta 3D aktif." : "Mode peta 2D aktif.",
            };
          }
          if (action.payload.layer === "basemap") {
            handleCycleBasemap();
            return { ok: true, message: "Peta dasar diganti." };
          }
          return { ok: false, message: "Layer peta tidak dikenali." };

        case "FOCUS_LOCATION": {
          const { latitude, longitude, hazardId, label } = action.payload;
          if (!isWithinIndonesiaMapBounds({ latitude, longitude })) {
            return {
              ok: false,
              message: "Koordinat berada di luar wilayah Indonesia.",
            };
          }
          if (hazardId) {
            setSelectedReport(null);
            setSelectedHazardId(hazardId);
          }
          return {
            ok: true,
            message: `Peta difokuskan ke ${label}.`,
          };
        }

        case "SHOW_EVENT_DETAILS": {
          const found = allHazards.find(
            (h) => h.id === action.payload.hazardId
          );
          if (!found) {
            return { ok: false, message: "Data kejadian tidak ditemukan." };
          }
          handleOpenHazardDetail(found);
          return {
            ok: true,
            message: `Detail ${action.payload.label ?? found.id} dibuka di panel.`,
          };
        }
      }
    },
    [allHazards, handleCycleBasemap, handleOpenHazardDetail]
  );

  return (
    <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-tactical-canvas text-tactical-ink">
      <TopHudBar
        meta={geology.meta}
        isRefreshing={isLoadingGeology}
        refreshNotice={refreshNotice}
        activeFilter={activeFilter}
        is3DView={is3DView}
        basemap={basemap}
        activeWmsLayer={activeWmsLayer}
        userLocation={userLocation}
        krbResult={krbResult}
        gpsLoading={gpsLoading}
        gpsError={gpsError}
        guideTriggerRef={guideTriggerRef}
        onSelectFilter={handleSelectNavbarFilter}
        onRefresh={() => void handleRefreshGeology()}
        onToggle3DView={() => setIs3DView((prev) => !prev)}
        onCycleBasemap={handleCycleBasemap}
        onSelectWmsLayer={setActiveWmsLayer}
        onOpenAiAssistant={handleOpenAiAssistant}
        onOpenReportsPanel={handleOpenReportsPanel}
        onOpenGuide={handleOpenGuideSection}
        onRequestGps={handleRequestGps}
      />

      <main
        data-left-sidebar-open={leftSidebarOpen}
        data-right-sidebar-open={rightSidebarOpen}
        className="command-center-main relative flex flex-1 flex-col overflow-hidden md:grid md:grid-cols-2 md:grid-rows-[42%_auto_minmax(0,1fr)] md:gap-3 md:p-3 lg:block lg:p-0"
      >
        <div
          className={`${
            mobilePane === "map" ? "relative flex-1" : "hidden"
          } min-h-0 w-full md:relative md:col-span-2 md:row-start-1 md:block md:h-full md:overflow-hidden md:rounded-xl md:border md:border-slate-800 lg:absolute lg:inset-0 lg:z-0 lg:rounded-none lg:border-0`}
        >
          <GeologicalMapCanvas
            hazards={mapHazards}
            reports={mapReports}
            selectedHazard={selectedHazard}
            selectedReport={selectedReport}
            userLocation={userLocation}
            nearestAssessment={nearestAssessment}
            is3DView={is3DView}
            basemap={basemap}
            activeWmsLayer={activeWmsLayer}
            showHazardZones={showHazardZones}
            showWindLayer={showWindLayer}
            pickLocationMode={pickLocationMode}
            motionPaused={motionPaused}
            flights={displayedFlights}
            flightRoutes={flightRoutes}
            selectedFlightId={selectedFlightId}
            showFlightMarkers={showFlightMarkers}
            showFlightRoutes={showFlightRoutes}
            onSelectFlight={handleSelectFlight}
            onSelectHazard={handleSelectHazard}
            onOpenHazardDetail={handleOpenHazardDetail}
            onSelectReport={handleSelectReport}
            onMapPickLocation={handleApplyLocation}
          />

          {/* Map legend and optional overlays */}
          <div
            className={`absolute bottom-3 left-3 z-20 flex flex-wrap items-end gap-2 lg:bottom-[76px] ${
              leftSidebarOpen ? "lg:left-[348px] xl:left-[368px]" : "lg:left-3"
            }`}
          >
            <MapLegend activeWmsLayer={activeWmsLayer} />
            <button
              type="button"
              onClick={() => setShowFlightMarkers((prev) => !prev)}
              aria-pressed={showFlightMarkers}
              title={
                showFlightMarkers
                  ? `Sembunyikan pesawat${
                      isLoadingFlights
                        ? " · memuat data"
                        : flightFeed.status === "AVAILABLE"
                          ? ` · ${currentFlightCount} terdeteksi`
                          : ` · ${flightFeed.error ?? "data tidak tersedia"}`
                    }`
                  : "Tampilkan posisi pesawat ADS-B"
              }
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3 py-2 text-[13px] font-semibold shadow-xl transition-colors ${
                showFlightMarkers
                  ? "border-cyan-400/80 bg-tactical-panel text-cyan-300 hover:bg-tactical-elevated"
                  : "border-tactical-border bg-tactical-panel text-tactical-muted hover:bg-tactical-elevated hover:text-tactical-ink"
              }`}
            >
              <Plane className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Pesawat</span>
            </button>
            <button
              type="button"
              onClick={() => setShowFlightRoutes((prev) => !prev)}
              aria-pressed={showFlightRoutes}
              title={
                showFlightRoutes
                  ? "Sembunyikan jalur posisi yang terpantau selama sesi"
                  : "Tampilkan jalur posisi yang terpantau selama sesi"
              }
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3 py-2 text-[13px] font-semibold shadow-xl transition-colors ${
                showFlightRoutes
                  ? "border-cyan-400/80 bg-tactical-panel text-cyan-300 hover:bg-tactical-elevated"
                  : "border-tactical-border bg-tactical-panel text-tactical-muted hover:bg-tactical-elevated hover:text-tactical-ink"
              }`}
            >
              <Route className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Jalur</span>
            </button>
            {(showFlightMarkers || showFlightRoutes) && (
              <span
                role="status"
                title={adsbStatusDisplay.tooltip}
                className={`max-w-[300px] truncate rounded-xl border bg-tactical-panel/95 px-3 py-2 text-[12px] font-medium shadow-xl ${adsbStatusDisplay.tone}`}
              >
                {adsbStatusDisplay.text}
              </span>
            )}
            <button
              type="button"
              onClick={() => setShowWindLayer((prev) => !prev)}
              aria-pressed={showWindLayer}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3 py-2 text-[13px] font-semibold shadow-xl transition-colors ${
                showWindLayer
                  ? "border-sky-400/80 bg-tactical-panel text-sky-300 hover:bg-tactical-elevated"
                  : "border-tactical-border bg-tactical-panel text-tactical-muted hover:bg-tactical-elevated hover:text-tactical-ink"
              }`}
            >
              <Wind className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Arah Angin</span>
            </button>
          </div>
        </div>

        {/* Left Hazard Feed (320px lg / 340px xl on Desktop) */}
        <div
          className={`${
            mobilePane === "hazards" ? "flex-1 overflow-hidden p-3" : "hidden"
          } min-h-0 md:col-span-1 md:row-start-3 md:block md:p-0 lg:absolute lg:bottom-4 lg:left-4 lg:top-4 lg:z-10 lg:w-[320px] xl:w-[340px] ${
            leftSidebarOpen ? "lg:block" : "lg:hidden"
          }`}
          id="hazard-sidebar"
        >
          <HazardFeedPanel
            hazards={allHazards}
            reports={reports}
            activeFilter={activeFilter}
            selectedHazard={selectedHazard}
            selectedReport={selectedReport}
            detailRequest={detailRequest}
            userLocation={userLocation}
            isLoading={isLoadingGeology}
            errorMessage={geologyError}
            onChangeFilter={setActiveFilter}
            onSelectHazard={handleSelectHazard}
            onSelectReport={handleSelectReport}
            onRetryLoad={() => void handleRefreshGeology()}
          />
        </div>

        {/* Compact Bottom-Center Proximity Pill Bar */}
        <div
          className={`${
            mobilePane === "map" ? "block p-2.5 pt-2" : "hidden"
          } md:col-span-2 md:row-start-2 md:block md:p-0 lg:pointer-events-none lg:absolute lg:bottom-4 lg:z-20 lg:flex lg:justify-center ${
            leftSidebarOpen ? "lg:left-[348px] xl:left-[368px]" : "lg:left-4"
          } ${rightSidebarOpen ? "lg:right-[378px] xl:right-[408px]" : "lg:right-4"}`}
        >
          <div className="w-full lg:pointer-events-auto lg:w-auto lg:max-w-[620px]">
            <CompactProximityBar
              userLocation={userLocation}
              assessment={nearestAssessment}
              krbResult={krbResult}
              krbLoading={krbLoading}
              gpsLoading={gpsLoading}
              gpsError={gpsError}
              pickLocationMode={pickLocationMode}
              onRequestGps={handleRequestGps}
              onTogglePickMode={handleTogglePickLocation}
              onApplyPresetLocation={handleApplyLocation}
              onClearLocation={() => {
                setUserLocation(null);
                setKrbResult(null);
              }}
            />
          </div>
        </div>

        {/* Aircraft Detail Panel (Desktop right side inside main / Mobile bottom sheet) */}
        {activeSelectedFlight && (
          <div
            className={`fixed inset-x-2 bottom-16 z-30 md:bottom-4 lg:absolute lg:inset-x-auto lg:bottom-4 lg:top-4 lg:z-20 lg:w-[340px] xl:w-[360px] ${
              rightSidebarOpen
                ? "lg:right-[374px] xl:right-[404px]"
                : "lg:right-4"
            }`}
          >
            <AircraftDetailPanel
              flight={activeSelectedFlight}
              isNoLongerDetected={!selectedFlightMatch}
              trackPoints={selectedFlightTrack}
              showFlightRoutes={showFlightRoutes}
              onToggleRoutes={() => setShowFlightRoutes((prev) => !prev)}
              onClose={() => setSelectedFlightId(null)}
            />
          </div>
        )}

        {/* Right Panel: AI Copilot OR Laporan Kejadian (strictly separated) */}
        <div
          className={`${
            mobilePane === "copilot" ? "flex-1 overflow-hidden p-3" : "hidden"
          } min-h-0 md:col-span-1 md:row-start-3 md:block md:p-0 lg:absolute lg:bottom-4 lg:right-4 lg:top-4 lg:z-10 lg:w-[350px] xl:w-[380px] ${
            rightSidebarOpen ? "lg:block" : "lg:hidden"
          }`}
          id="copilot-sidebar"
        >
          {rightPanelMode === "reports" ? (
            <IncidentReportsPanel
              reports={reports}
              selectedReport={selectedReport}
              selectedHazard={selectedHazard}
              userLocation={userLocation}
              krbResult={krbResult}
              gpsLoading={gpsLoading}
              gpsError={gpsError}
              pickLocationMode={pickLocationMode}
              onRequestGps={handleRequestGps}
              onTogglePickMode={handleTogglePickLocation}
              onSelectReport={handleSelectReport}
              onReportCreated={handleReportCreated}
              onReportUpdated={handleReportUpdated}
              onReportDeleted={handleReportDeleted}
              onReportsSynced={handleReportsSynced}
            />
          ) : (
            <RightWorkspacePanel
              userLocation={userLocation}
              onExecuteMapAction={handleExecuteMapAction}
            />
          )}
        </div>

        <button
          type="button"
          aria-label={
            leftSidebarOpen ? "Tutup panel bahaya" : "Buka panel bahaya"
          }
          aria-controls="hazard-sidebar"
          aria-expanded={leftSidebarOpen}
          onClick={() => setLeftSidebarOpen((open) => !open)}
          className={`absolute top-1/2 z-30 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-xl border border-tactical-border bg-tactical-panel text-tactical-ink shadow-xl transition-colors hover:border-tactical-accent hover:bg-tactical-elevated lg:flex ${
            leftSidebarOpen ? "lg:left-[336px] xl:left-[356px]" : "lg:left-3"
          }`}
        >
          {leftSidebarOpen ? (
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          ) : (
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          )}
        </button>
        <button
          type="button"
          aria-label={
            rightSidebarOpen
              ? "Tutup panel AI dan warga"
              : "Buka panel AI dan warga"
          }
          aria-controls="copilot-sidebar"
          aria-expanded={rightSidebarOpen}
          onClick={() => setRightSidebarOpen((open) => !open)}
          className={`absolute top-1/2 z-30 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-xl border border-tactical-border bg-tactical-panel text-tactical-ink shadow-xl transition-colors hover:border-tactical-accent hover:bg-tactical-elevated lg:flex ${
            rightSidebarOpen ? "lg:right-[366px] xl:right-[396px]" : "lg:right-3"
          }`}
        >
          {rightSidebarOpen ? (
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          ) : (
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          )}
        </button>
      </main>

      {/* Mobile Bottom Tab Bar (thumb-friendly 4-tab navigation) */}
      <nav
        aria-label="Navigasi bawah seluler"
        className="z-30 grid grid-cols-4 gap-1 border-t border-slate-800/90 bg-[#0B1120]/95 px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-md md:hidden"
      >
        <button
          type="button"
          onClick={() => setMobilePane("map")}
          aria-pressed={mobilePane === "map"}
          className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[11px] font-semibold transition-colors ${
            mobilePane === "map"
              ? "bg-emerald-950/60 text-tactical-accent"
              : "text-tactical-muted active:bg-slate-800/60"
          }`}
        >
          <MapIcon className="h-4 w-4" aria-hidden="true" />
          <span>Peta</span>
        </button>

        <button
          type="button"
          onClick={() => setMobilePane("hazards")}
          aria-pressed={mobilePane === "hazards"}
          className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[11px] font-semibold transition-colors ${
            mobilePane === "hazards"
              ? "bg-emerald-950/60 text-tactical-accent"
              : "text-tactical-muted active:bg-slate-800/60"
          }`}
        >
          <ListFilter className="h-4 w-4" aria-hidden="true" />
          <span>Bahaya</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setRightPanelMode("ai");
            setMobilePane("copilot");
          }}
          aria-pressed={mobilePane === "copilot" && rightPanelMode === "ai"}
          className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[11px] font-semibold transition-colors ${
            mobilePane === "copilot" && rightPanelMode === "ai"
              ? "bg-emerald-950/60 text-tactical-accent"
              : "text-tactical-muted active:bg-slate-800/60"
          }`}
        >
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          <span>GEoCARE AI</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setRightPanelMode("reports");
            setMobilePane("copilot");
          }}
          aria-pressed={
            mobilePane === "copilot" && rightPanelMode === "reports"
          }
          className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[11px] font-semibold transition-colors ${
            mobilePane === "copilot" && rightPanelMode === "reports"
              ? "bg-emerald-950/60 text-teal-300"
              : "text-tactical-muted active:bg-slate-800/60"
          }`}
        >
          <FileText className="h-4 w-4" aria-hidden="true" />
          <span>Laporan</span>
        </button>
      </nav>

      <BottomAttributionBar meta={geology.meta} />
      <UserGuideModal
        open={guideOpen}
        initialSection={guideSection}
        onClose={handleCloseGuide}
      />
    </div>
  );
}
