"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { BookOpen, Compass, ListFilter, Map as MapIcon } from "lucide-react";
import { assessNearestHazard } from "@/lib/geo";
import { BottomAttributionBar } from "@/components/hud/BottomAttributionBar";
import { TopHudBar } from "@/components/hud/TopHudBar";
import {
  GeologicalMapCanvas,
  type BasemapStyleId,
} from "@/components/map/GeologicalMapCanvas";
import { ProximityStatusBanner } from "@/components/map/ProximityStatusBanner";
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
} from "@/types/geology";

interface CommandCenterShellProps {
  initialGeology: GeologyApiResponse;
  initialReports: CommunityReport[];
}

type MobilePane = "map" | "hazards" | "proximity" | "copilot";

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
  const [gpsLoading, setGpsLoading] = useState<boolean>(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [pickLocationMode, setPickLocationMode] = useState<boolean>(false);

  const [is3DView, setIs3DView] = useState<boolean>(true);
  const [basemap, setBasemap] = useState<BasemapStyleId>("carto-dark");
  const [motionPaused, setMotionPaused] = useState<boolean>(false);
  const [mobilePane, setMobilePane] = useState<MobilePane>("map");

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
    if (window.innerWidth < 768) {
      setMobilePane("map");
    }
  }, []);

  const handleSelectReport = useCallback((report: CommunityReport) => {
    setSelectedReport(report);
    if (window.innerWidth < 768) {
      setMobilePane("map");
    }
  }, []);

  const handleApplyLocation = useCallback(
    (coords: Coordinates) => {
      setGpsError(null);
      setPickLocationMode(false);
      setUserLocation(coords);
      const nearest = assessNearestHazard(coords, allHazards);
      if (nearest) {
        setSelectedHazardId(nearest.hazard.id);
      }
    },
    [allHazards]
  );

  const handleRequestGps = useCallback(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGpsError("Peramban ini tidak mendukung fitur Geolocation.");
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
            ? "Izin akses lokasi ditolak oleh pengguna."
            : "Sinyal lokasi perangkat tidak tersedia saat ini."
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
        onRefresh={() => void handleRefreshGeology()}
        onToggle3DView={() => setIs3DView((prev) => !prev)}
        onToggleBasemap={() =>
          setBasemap((prev) =>
            prev === "carto-dark" ? "opentopomap" : "carto-dark"
          )
        }
        onToggleMotionPaused={() => setMotionPaused((prev) => !prev)}
      />

      <nav
        aria-label="Navigasi panel tampilan seluler"
        className="grid grid-cols-4 gap-1.5 border-b border-tactical-border bg-tactical-panel p-1.5 md:hidden"
      >
        <button
          type="button"
          onClick={() => setMobilePane("map")}
          aria-pressed={mobilePane === "map"}
          className={`flex min-h-[44px] flex-col items-center justify-center rounded-md text-[11px] font-semibold ${
            mobilePane === "map"
              ? "border border-tactical-accent bg-tactical-elevated text-tactical-ink"
              : "border border-transparent text-tactical-secondary"
          }`}
        >
          <MapIcon className="h-4 w-4" aria-hidden="true" />
          <span>Peta 3D</span>
        </button>

        <button
          type="button"
          onClick={() => setMobilePane("proximity")}
          aria-pressed={mobilePane === "proximity"}
          className={`flex min-h-[44px] flex-col items-center justify-center rounded-md text-[11px] font-semibold ${
            mobilePane === "proximity"
              ? "border border-tactical-accent bg-tactical-elevated text-tactical-ink"
              : "border border-transparent text-tactical-secondary"
          }`}
        >
          <Compass className="h-4 w-4" aria-hidden="true" />
          <span>Radius Saya</span>
        </button>

        <button
          type="button"
          onClick={() => setMobilePane("hazards")}
          aria-pressed={mobilePane === "hazards"}
          className={`flex min-h-[44px] flex-col items-center justify-center rounded-md text-[11px] font-semibold ${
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
          className={`flex min-h-[44px] flex-col items-center justify-center rounded-md text-[11px] font-semibold ${
            mobilePane === "copilot"
              ? "border border-tactical-accent bg-tactical-elevated text-tactical-ink"
              : "border border-transparent text-tactical-secondary"
          }`}
        >
          <BookOpen className="h-4 w-4" aria-hidden="true" />
          <span>Mitigasi</span>
        </button>
      </nav>

      {/* Single-instance 3-breakpoint responsive layout:
          Mobile (<768px): dedicated 4-tab view switcher
          Tablet (768px-1279px): top 38% 3D map + middle proximity strip + bottom 2-column panels
          Desktop (>=1280px): full-bleed 3D map with floating Left, Center-Top, and Right panels */}
      <main className="relative flex flex-1 flex-col overflow-hidden md:grid md:grid-cols-2 md:grid-rows-[38%_auto_minmax(0,1fr)] md:gap-2.5 md:p-2.5 xl:block xl:p-0">
        <div
          className={`${
            mobilePane === "map" ? "flex-1" : "hidden"
          } min-h-0 w-full md:col-span-2 md:row-start-1 md:block md:h-full md:overflow-hidden md:rounded-lg md:border md:border-tactical-border xl:absolute xl:inset-0 xl:z-0 xl:rounded-none xl:border-0`}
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
            pickLocationMode={pickLocationMode}
            motionPaused={motionPaused}
            onSelectHazard={handleSelectHazard}
            onSelectReport={handleSelectReport}
            onMapPickLocation={handleApplyLocation}
          />
        </div>

        <div
          className={`${
            mobilePane === "hazards" ? "flex-1 overflow-hidden p-2.5" : "hidden"
          } min-h-0 md:col-span-1 md:row-start-3 md:block md:p-0 xl:absolute xl:bottom-3 xl:left-3 xl:top-3 xl:z-10 xl:w-[365px]`}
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

        <div
          className={`${
            mobilePane === "proximity"
              ? "flex-1 overflow-y-auto p-2.5"
              : "hidden"
          } md:col-span-2 md:row-start-2 md:block md:p-0 xl:absolute xl:left-[380px] xl:right-[420px] xl:top-3 xl:z-10 xl:mx-auto xl:max-w-[560px]`}
        >
          <ProximityStatusBanner
            userLocation={userLocation}
            assessment={nearestAssessment}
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
            onClearLocation={() => setUserLocation(null)}
          />
        </div>

        <div
          className={`${
            mobilePane === "copilot" ? "flex-1 overflow-hidden p-2.5" : "hidden"
          } min-h-0 md:col-span-1 md:row-start-3 md:block md:p-0 xl:absolute xl:bottom-3 xl:right-3 xl:top-3 xl:z-10 xl:w-[405px]`}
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
      </main>

      <BottomAttributionBar meta={geology.meta} />
    </div>
  );
}
