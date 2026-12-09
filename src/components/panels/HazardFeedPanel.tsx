"use client";

import React from "react";
import {
  Activity,
  AlertTriangle,
  MapPin,
  Mountain,
  Radio,
  Waves,
} from "lucide-react";
import {
  calculateHaversineKm,
  getHazardRadiusKm,
  getHazardStatusBadgeText,
  getHazardTitle,
} from "@/lib/geo";
import type {
  CommunityReport,
  Coordinates,
  GeologicalHazard,
} from "@/types/geology";

export type FeedFilterCategory =
  | "ALL"
  | "VOLCANO"
  | "EARTHQUAKE"
  | "LANDSLIDE"
  | "REPORT";

interface HazardFeedPanelProps {
  hazards: GeologicalHazard[];
  reports: CommunityReport[];
  activeFilter: FeedFilterCategory;
  selectedHazard: GeologicalHazard | null;
  selectedReport: CommunityReport | null;
  userLocation: Coordinates | null;
  isLoading: boolean;
  errorMessage: string | null;
  onChangeFilter: (filter: FeedFilterCategory) => void;
  onSelectHazard: (hazard: GeologicalHazard) => void;
  onSelectReport: (report: CommunityReport) => void;
  onRetryLoad: () => void;
}

function getHazardBadgeStyle(hazard: GeologicalHazard): string {
  if (hazard.kind === "volcano") {
    if (hazard.level === 4) {
      return "border-alert-awasEdge bg-alert-awasBg text-alert-awasText";
    }
    if (hazard.level === 3) {
      return "border-alert-siagaEdge bg-alert-siagaBg text-alert-siagaText";
    }
    if (hazard.level === 2) {
      return "border-alert-waspadaEdge bg-alert-waspadaBg text-alert-waspadaText";
    }
    return "border-alert-normalEdge bg-alert-normalBg text-alert-normalText";
  }

  if (hazard.kind === "earthquake") {
    return "border-alert-siagaEdge bg-alert-siagaBg text-alert-siagaText";
  }

  if (hazard.kind === "landslide") {
    return "border-alert-waspadaEdge bg-alert-waspadaBg text-alert-waspadaText";
  }

  return "border-tactical-border bg-tactical-elevated text-tactical-ink";
}

function HazardIcon({ kind }: { kind: GeologicalHazard["kind"] }) {
  if (kind === "volcano") {
    return <Mountain className="h-4 w-4 shrink-0" aria-hidden="true" />;
  }
  if (kind === "earthquake") {
    return <Activity className="h-4 w-4 shrink-0" aria-hidden="true" />;
  }
  if (kind === "landslide") {
    return <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />;
  }
  return <Waves className="h-4 w-4 shrink-0" aria-hidden="true" />;
}

export function HazardFeedPanel({
  hazards,
  reports,
  activeFilter,
  selectedHazard,
  selectedReport,
  userLocation,
  isLoading,
  errorMessage,
  onChangeFilter,
  onSelectHazard,
  onSelectReport,
  onRetryLoad,
}: HazardFeedPanelProps) {
  const filteredHazards = hazards.filter((item) => {
    if (activeFilter === "ALL") return true;
    if (activeFilter === "VOLCANO") return item.kind === "volcano";
    if (activeFilter === "EARTHQUAKE")
      return item.kind === "earthquake" || item.kind === "tsunami";
    if (activeFilter === "LANDSLIDE") return item.kind === "landslide";
    return false;
  });

  const showReports = activeFilter === "ALL" || activeFilter === "REPORT";
  const visibleReports = showReports ? reports : [];

  const filterButtons: { id: FeedFilterCategory; label: string; count: number }[] = [
    {
      id: "ALL",
      label: "Semua",
      count: hazards.length + reports.length,
    },
    {
      id: "VOLCANO",
      label: "Gunung Api",
      count: hazards.filter((h) => h.kind === "volcano").length,
    },
    {
      id: "EARTHQUAKE",
      label: "Gempa",
      count: hazards.filter(
        (h) => h.kind === "earthquake" || h.kind === "tsunami"
      ).length,
    },
    {
      id: "LANDSLIDE",
      label: "Gerakan Tanah",
      count: hazards.filter((h) => h.kind === "landslide").length,
    },
    {
      id: "REPORT",
      label: "Laporan Warga",
      count: reports.length,
    },
  ];

  const totalShown = filteredHazards.length + visibleReports.length;

  return (
    <section
      aria-label="Daftar pemantauan bahaya geologi aktif"
      className="flex h-full flex-col rounded-lg border border-tactical-border bg-tactical-panel text-tactical-ink"
    >
      <div className="border-b border-tactical-subtle p-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-tactical-ink">
            Pantauan Bahaya Geologi
          </h2>
          <span className="font-mono text-xs text-tactical-muted">
            {totalShown} titik
          </span>
        </div>

        <nav
          aria-label="Filter kategori bahaya geologi"
          className="mt-2.5 flex flex-wrap gap-1.5"
        >
          {filterButtons.map((tab) => {
            const active = activeFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangeFilter(tab.id)}
                aria-pressed={active}
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? "border-tactical-accent bg-tactical-elevated text-tactical-ink"
                    : "border-tactical-border bg-tactical-canvas text-tactical-secondary hover:bg-tactical-elevated hover:text-tactical-ink"
                }`}
              >
                <span>{tab.label}</span>
                <span className="rounded bg-tactical-panel px-1.5 py-0.5 font-mono text-[11px] text-tactical-muted">
                  {tab.count}
                </span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="flex-1 space-y-2.5 overflow-y-auto p-3">
        {isLoading && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-md border border-tactical-subtle bg-tactical-canvas p-4 text-xs text-tactical-secondary"
          >
            Memuat data pemantauan terbaru dari proxy server MAGMA Indonesia...
          </div>
        )}

        {!isLoading && errorMessage && (
          <div
            role="alert"
            className="rounded-md border border-alert-awasEdge bg-alert-awasBg p-3.5 text-xs text-alert-awasText"
          >
            <p className="font-semibold">Gagal memuat feed geologi</p>
            <p className="mt-1">{errorMessage}</p>
            <button
              type="button"
              onClick={onRetryLoad}
              className="mt-2.5 inline-flex min-h-[44px] items-center rounded-md border border-alert-awasText bg-tactical-canvas px-3 py-1.5 text-xs font-semibold text-tactical-ink hover:bg-tactical-elevated"
            >
              Muat Ulang Data
            </button>
          </div>
        )}

        {!isLoading && !errorMessage && totalShown === 0 && (
          <div className="rounded-md border border-tactical-subtle bg-tactical-canvas p-4 text-xs text-tactical-secondary">
            <p className="font-semibold text-tactical-ink">
              Tidak ada titik pada kategori ini
            </p>
            <p className="mt-1">
              Belum terdapat kejadian aktif atau laporan lapangan yang cocok dengan filter yang dipilih.
            </p>
            <button
              type="button"
              onClick={() => onChangeFilter("ALL")}
              className="mt-2.5 inline-flex min-h-[44px] items-center rounded-md border border-tactical-border bg-tactical-elevated px-3 py-1.5 text-xs font-semibold text-tactical-ink hover:border-tactical-accent"
            >
              Tampilkan Semua Kategori
            </button>
          </div>
        )}

        {!isLoading &&
          !errorMessage &&
          filteredHazards.map((hazard) => {
            const isSelected = selectedHazard?.id === hazard.id;
            const isLevelFour =
              hazard.kind === "volcano" && hazard.level === 4;
            const title = getHazardTitle(hazard);
            const statusText = getHazardStatusBadgeText(hazard);
            const radiusKm = getHazardRadiusKm(hazard);
            const distFromUser = userLocation
              ? calculateHaversineKm(userLocation, hazard.coordinates)
              : null;

            if (isLevelFour && hazard.kind === "volcano") {
              return (
                <button
                  key={hazard.id}
                  type="button"
                  onClick={() => onSelectHazard(hazard)}
                  aria-pressed={isSelected}
                  className={`w-full rounded-lg border-2 p-3.5 text-left transition-colors ${
                    isSelected
                      ? "border-tactical-ink bg-alert-awasBg"
                      : "border-alert-awasEdge bg-[#290814] hover:bg-alert-awasBg"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-alert-awasText">
                      <Mountain className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span className="font-mono text-[11px] font-bold uppercase">
                        Prioritas Tertinggi PVMBG
                      </span>
                    </div>
                    <span className="rounded border border-alert-awasEdge bg-alert-awasBg px-2 py-0.5 font-mono text-[11px] font-bold text-alert-awasText">
                      {statusText}
                    </span>
                  </div>

                  <h3 className="mt-1.5 text-base font-bold text-tactical-ink">
                    {title}
                  </h3>
                  <p className="text-xs text-tactical-secondary">
                    {hazard.province} ({hazard.elevationMeters} mdpl)
                  </p>

                  <p className="mt-2 text-xs leading-relaxed text-tactical-ink">
                    {hazard.visualObservation}
                  </p>

                  <div className="mt-2.5 flex flex-wrap gap-2 rounded bg-tactical-canvas/80 px-2.5 py-1.5 font-mono text-[11px] text-tactical-secondary">
                    <span>
                      LAT {hazard.coordinates.latitude.toFixed(3)} | LON{" "}
                      {hazard.coordinates.longitude.toFixed(3)}
                    </span>
                    <span>| Radius Larangan: {radiusKm} km</span>
                    {distFromUser !== null && (
                      <span className="text-tactical-accent">
                        | Jarak Anda: {distFromUser} km
                      </span>
                    )}
                  </div>
                </button>
              );
            }

            return (
              <button
                key={hazard.id}
                type="button"
                onClick={() => onSelectHazard(hazard)}
                aria-pressed={isSelected}
                className={`w-full rounded-md border p-3 text-left transition-colors ${
                  isSelected
                    ? "border-tactical-accent bg-tactical-elevated"
                    : "border-tactical-border bg-tactical-canvas hover:bg-tactical-elevated"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-tactical-ink">
                    <HazardIcon kind={hazard.kind} />
                    <h3 className="text-sm font-semibold leading-snug">
                      {title}
                    </h3>
                  </div>
                  <span
                    className={`shrink-0 rounded border px-2 py-0.5 font-mono text-[11px] font-semibold ${getHazardBadgeStyle(
                      hazard
                    )}`}
                  >
                    {statusText}
                  </span>
                </div>

                <p className="mt-1 text-xs text-tactical-secondary">
                  {hazard.kind === "volcano"
                    ? `${hazard.province} | ${hazard.observerPost}`
                    : hazard.kind === "earthquake"
                      ? `${hazard.region} | ${hazard.feltScaleMMI}`
                      : hazard.kind === "landslide"
                        ? `${hazard.region} | Pemicu: ${hazard.rainfallTrigger}`
                        : hazard.coastalZones.join(", ")}
                </p>

                <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[11px] text-tactical-muted">
                  <span>
                    LAT {hazard.coordinates.latitude.toFixed(3)}, LON{" "}
                    {hazard.coordinates.longitude.toFixed(3)}
                  </span>
                  <span>Radius {radiusKm} km</span>
                  {distFromUser !== null && (
                    <span className="font-semibold text-tactical-accent">
                      Jarak {distFromUser} km
                    </span>
                  )}
                </div>
              </button>
            );
          })}

        {!isLoading &&
          !errorMessage &&
          visibleReports.map((report) => {
            const isSelected = selectedReport?.id === report.id;
            return (
              <button
                key={report.id}
                type="button"
                onClick={() => onSelectReport(report)}
                aria-pressed={isSelected}
                className={`w-full rounded-md border p-3 text-left transition-colors ${
                  isSelected
                    ? "border-sky-400 bg-tactical-elevated"
                    : "border-tactical-border bg-tactical-canvas hover:bg-tactical-elevated"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-tactical-ink">
                    <Radio className="h-4 w-4 shrink-0 text-sky-300" aria-hidden="true" />
                    <h3 className="text-sm font-semibold leading-snug">
                      {report.title}
                    </h3>
                  </div>
                  <span className="shrink-0 rounded border border-sky-400 bg-[#0C253C] px-2 py-0.5 font-mono text-[11px] font-semibold text-sky-200">
                    {report.category.replace("_", " ")}
                  </span>
                </div>

                <p className="mt-1 line-clamp-2 text-xs text-tactical-secondary">
                  {report.description}
                </p>

                <div className="mt-2 flex flex-wrap items-center gap-2 font-mono text-[11px] text-tactical-muted">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3 w-3" aria-hidden="true" />
                    {report.locationName}
                  </span>
                  <span>| {report.reporterUnit}</span>
                </div>
              </button>
            );
          })}
      </div>

      {selectedHazard && (
        <div className="border-t border-tactical-border bg-tactical-canvas p-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-tactical-ink">
              Rekomendasi Resmi: {getHazardTitle(selectedHazard)}
            </span>
            {selectedHazard.isSimulated && (
              <span className="font-mono text-[10px] text-alert-waspadaText">
                [SIMULASI]
              </span>
            )}
          </div>
          <ul className="mt-1.5 list-disc space-y-1 pl-4 text-tactical-secondary">
            {selectedHazard.officialRecommendations.slice(0, 2).map((rec) => (
              <li key={rec}>{rec}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
