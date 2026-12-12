"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  ListFilter,
  Map as MapIcon,
  MessageSquare,
} from "lucide-react";
import {
  assessNearestHazard,
  isWithinIndonesiaMapBounds,
} from "@/lib/geo";
import { BottomAttributionBar } from "@/components/hud/BottomAttributionBar";
import { TopHudBar } from "@/components/hud/TopHudBar";
import { UserGuideModal } from "@/components/hud/UserGuideModal";
import { CompactProximityBar } from "@/components/map/CompactProximityBar";
import {
  GeologicalMapCanvas,
  PVMBG_WMS_LAYERS,
  type BasemapStyleId,
  type WmsLayerId,
} from "@/components/map/GeologicalMapCanvas";
import { MapLegend } from "@/components/map/MapLegend";
import {
  HazardFeedPanel,
  type FeedFilterCategory,
} from "@/components/panels/HazardFeedPanel";
import { RightWorkspacePanel } from "@/components/panels/RightWorkspacePanel";
import type {
  CommunityReport,
  Coordinates,
  GeologicalHazard,
  GeologyApiResponse,
  LocationAwarenessResult,
} from "@/types/geology";

interface CommandCenterShellProps {
  initialGeology: GeologyApiResponse;
  initialReports: CommunityReport[];
}

type MobilePane = "map" | "hazards" | "copilot";

const BASEMAP_SEQUENCE: BasemapStyleId[] = [
  "esri-world-topo",
  "osm-standard",
];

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
  const [basemap, setBasemap] = useState<BasemapStyleId>("osm-standard");
  const [activeWmsLayer, setActiveWmsLayer] = useState<WmsLayerId | null>(null);
  const [motionPaused, setMotionPaused] = useState<boolean>(false);
  const [mobilePane, setMobilePane] = useState<MobilePane>("map");
  const [leftSidebarOpen, setLeftSidebarOpen] = useState<boolean>(true);
  const [rightSidebarOpen, setRightSidebarOpen] = useState<boolean>(true);
  const [guideOpen, setGuideOpen] = useState<boolean>(false);
  const guideTriggerRef = useRef<HTMLButtonElement | null>(null);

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
    setSelectedReport(created);
  }, []);

  return (
    <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-tactical-canvas text-tactical-ink">
      <TopHudBar
        meta={geology.meta}
        isRefreshing={isLoadingGeology}
        refreshNotice={refreshNotice}
        is3DView={is3DView}
        basemap={basemap}
        motionPaused={motionPaused}
        guideTriggerRef={guideTriggerRef}
        onRefresh={() => void handleRefreshGeology()}
        onToggle3DView={() => setIs3DView((prev) => !prev)}
        onCycleBasemap={handleCycleBasemap}
        onToggleMotionPaused={() => setMotionPaused((prev) => !prev)}
        onOpenGuide={() => setGuideOpen(true)}
      />

      <nav
        aria-label="Navigasi panel tampilan seluler"
        className="grid grid-cols-3 gap-2 border-b border-slate-800/80 bg-tactical-panel p-2 md:hidden"
      >
        <button
          type="button"
          onClick={() => setMobilePane("map")}
          aria-pressed={mobilePane === "map"}
          className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg text-[13px] font-semibold ${
            mobilePane === "map"
              ? "border border-tactical-accent bg-tactical-elevated text-tactical-ink"
              : "border border-transparent text-tactical-secondary"
          }`}
        >
          <MapIcon className="h-4 w-4" aria-hidden="true" />
          <span>Peta</span>
        </button>

        <button
          type="button"
          onClick={() => setMobilePane("hazards")}
          aria-pressed={mobilePane === "hazards"}
          className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg text-[13px] font-semibold ${
            mobilePane === "hazards"
              ? "border border-tactical-accent bg-tactical-elevated text-tactical-ink"
              : "border border-transparent text-tactical-secondary"
          }`}
        >
          <ListFilter className="h-4 w-4" aria-hidden="true" />
          <span>Bahaya ({allHazards.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setMobilePane("copilot")}
          aria-pressed={mobilePane === "copilot"}
          className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg text-[13px] font-semibold ${
            mobilePane === "copilot"
              ? "border border-tactical-accent bg-tactical-elevated text-tactical-ink"
              : "border border-transparent text-tactical-secondary"
          }`}
        >
          <MessageSquare className="h-4 w-4" aria-hidden="true" />
          <span>AI &amp; Warga</span>
        </button>
      </nav>

      <main
        data-left-sidebar-open={leftSidebarOpen}
        data-right-sidebar-open={rightSidebarOpen}
        className="command-center-main relative flex flex-1 flex-col overflow-hidden md:grid md:grid-cols-2 md:grid-rows-[42%_auto_minmax(0,1fr)] md:gap-3 md:p-3 xl:block xl:p-0"
      >
        <div
          className={`${
            mobilePane === "map" ? "relative flex-1" : "hidden"
          } min-h-0 w-full md:relative md:col-span-2 md:row-start-1 md:block md:h-full md:overflow-hidden md:rounded-xl md:border md:border-slate-800 xl:absolute xl:inset-0 xl:z-0 xl:rounded-none xl:border-0`}
        >
          <GeologicalMapCanvas
            hazards={allHazards}
            reports={reports}
            selectedHazard={selectedHazard}
            selectedReport={selectedReport}
            userLocation={userLocation}
            nearestAssessment={nearestAssessment}
            is3DView={is3DView}
            basemap={basemap}
            activeWmsLayer={activeWmsLayer}
            pickLocationMode={pickLocationMode}
            motionPaused={motionPaused}
            onSelectHazard={handleSelectHazard}
            onSelectReport={handleSelectReport}
            onMapPickLocation={handleApplyLocation}
          />

          {/* Collapsible MapLegend + Peta KRB Resmi PVMBG WMS overlay toggle */}
          <div
            className={`absolute bottom-3 left-3 z-20 flex flex-wrap items-end gap-2 xl:bottom-[78px] ${
              leftSidebarOpen ? "xl:left-[368px]" : "xl:left-3"
            }`}
          >
            <MapLegend activeWmsLayer={activeWmsLayer} />
            <div className="flex items-center gap-1.5 rounded-xl border border-tactical-border bg-tactical-panel/95 px-2.5 py-1.5 shadow-xl backdrop-blur-sm">
              <label
                htmlFor="pvmbg-wms-select"
                className="text-[11.5px] font-semibold text-tactical-secondary"
              >
                Peta KRB Resmi PVMBG
              </label>
              <select
                id="pvmbg-wms-select"
                value={activeWmsLayer ?? ""}
                onChange={(e) =>
                  setActiveWmsLayer(
                    e.target.value ? (e.target.value as WmsLayerId) : null
                  )
                }
                className="min-h-[32px] rounded-lg border border-slate-700 bg-tactical-canvas px-2 py-1 text-[12px] font-medium text-tactical-ink focus:border-tactical-accent focus:outline-none"
              >
                <option value="">Nonaktif</option>
                {PVMBG_WMS_LAYERS.map((layer) => (
                  <option key={layer.id} value={layer.id}>
                    {layer.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Left Hazard Feed (340px on Desktop) */}
        <div
          className={`${
            mobilePane === "hazards" ? "flex-1 overflow-hidden p-3" : "hidden"
          } min-h-0 md:col-span-1 md:row-start-3 md:block md:p-0 xl:absolute xl:bottom-4 xl:left-4 xl:top-4 xl:z-10 xl:w-[340px] ${
            leftSidebarOpen ? "xl:block" : "xl:hidden"
          }`}
          id="hazard-sidebar"
        >
          <HazardFeedPanel
            hazards={allHazards}
            reports={reports}
            activeFilter={activeFilter}
            selectedHazard={selectedHazard}
            selectedReport={selectedReport}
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
          } md:col-span-2 md:row-start-2 md:block md:p-0 xl:pointer-events-none xl:absolute xl:bottom-4 xl:z-20 xl:flex xl:justify-center ${
            leftSidebarOpen ? "xl:left-[368px]" : "xl:left-4"
          } ${rightSidebarOpen ? "xl:right-[408px]" : "xl:right-4"}`}
        >
          <div className="w-full xl:pointer-events-auto xl:w-auto xl:max-w-[620px]">
            <CompactProximityBar
              userLocation={userLocation}
              assessment={nearestAssessment}
              krbResult={krbResult}
              krbLoading={krbLoading}
              gpsLoading={gpsLoading}
              gpsError={gpsError}
              pickLocationMode={pickLocationMode}
              onRequestGps={handleRequestGps}
              onTogglePickMode={() => {
                setPickLocationMode((prev) => !prev);
                if (window.innerWidth < 768) {
                  setMobilePane("map");
                }
              }}
              onApplyPresetLocation={handleApplyLocation}
              onClearLocation={() => {
                setUserLocation(null);
                setKrbResult(null);
              }}
            />
          </div>
        </div>

        {/* Right Interactive AI Copilot & Community Panel (380px on Desktop) */}
        <div
          className={`${
            mobilePane === "copilot" ? "flex-1 overflow-hidden p-3" : "hidden"
          } min-h-0 md:col-span-1 md:row-start-3 md:block md:p-0 xl:absolute xl:bottom-4 xl:right-4 xl:top-4 xl:z-10 xl:w-[380px] ${
            rightSidebarOpen ? "xl:block" : "xl:hidden"
          }`}
          id="copilot-sidebar"
        >
          <RightWorkspacePanel
            selectedHazard={selectedHazard}
            userLocation={userLocation}
            reports={reports}
            selectedReport={selectedReport}
            onSelectReport={handleSelectReport}
            onReportCreated={handleReportCreated}
          />
        </div>

        <button
          type="button"
          aria-label={
            leftSidebarOpen ? "Tutup panel bahaya" : "Buka panel bahaya"
          }
          aria-controls="hazard-sidebar"
          aria-expanded={leftSidebarOpen}
          onClick={() => setLeftSidebarOpen((open) => !open)}
          className={`absolute top-1/2 z-30 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-xl border border-tactical-border bg-tactical-panel text-tactical-ink shadow-xl transition-colors hover:border-tactical-accent hover:bg-tactical-elevated xl:flex ${
            leftSidebarOpen ? "xl:left-[356px]" : "xl:left-3"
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
          className={`absolute top-1/2 z-30 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-xl border border-tactical-border bg-tactical-panel text-tactical-ink shadow-xl transition-colors hover:border-tactical-accent hover:bg-tactical-elevated xl:flex ${
            rightSidebarOpen ? "xl:right-[396px]" : "xl:right-3"
          }`}
        >
          {rightSidebarOpen ? (
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          ) : (
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          )}
        </button>
      </main>

      <BottomAttributionBar meta={geology.meta} />
      <UserGuideModal open={guideOpen} onClose={handleCloseGuide} />
    </div>
  );
}
