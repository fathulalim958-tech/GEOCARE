"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ChevronDown,
  MapPin,
  Mountain,
  Radio,
  Search,
  Waves,
  X,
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
  detailRequest?: { hazardId: string; nonce: number } | null;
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

function getShortStatusLine(hazard: GeologicalHazard): string {
  if (hazard.kind === "volcano") {
    return hazard.visualObservation;
  }
  if (hazard.kind === "earthquake") {
    return `${hazard.region} (${hazard.feltScaleMMI})`;
  }
  if (hazard.kind === "landslide") {
    return `${hazard.region} · Pemicu: ${hazard.rainfallTrigger}`;
  }
  return `Kawasan pantau: ${hazard.coastalZones.join(", ")}`;
}

function getLocationLabel(hazard: GeologicalHazard): string {
  if (hazard.kind === "volcano") {
    return hazard.province;
  }
  if (hazard.kind === "earthquake") {
    return hazard.tsunamiPotential === "TIDAK_BERPOTENSI"
      ? "Tidak berpotensi tsunami"
      : "Waspada tsunami";
  }
  if (hazard.kind === "landslide") {
    return hazard.province;
  }
  return "Pesisir Selat Sunda";
}

function HazardIcon({ kind }: { kind: GeologicalHazard["kind"] }) {
  if (kind === "volcano") {
    return <Mountain className="h-4 w-4 shrink-0 text-tactical-accent" aria-hidden="true" />;
  }
  if (kind === "earthquake") {
    return <Activity className="h-4 w-4 shrink-0 text-orange-300" aria-hidden="true" />;
  }
  if (kind === "landslide") {
    return <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />;
  }
  return <Waves className="h-4 w-4 shrink-0 text-sky-300" aria-hidden="true" />;
}

export function HazardFeedPanel({
  hazards,
  reports,
  activeFilter,
  selectedHazard,
  selectedReport,
  detailRequest,
  userLocation,
  isLoading,
  errorMessage,
  onChangeFilter,
  onSelectHazard,
  onSelectReport,
  onRetryLoad,
}: HazardFeedPanelProps) {
  const [expandedDetailId, setExpandedDetailId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const listContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!detailRequest) return;
    setExpandedDetailId(detailRequest.hazardId);
    const timer = window.setTimeout(() => {
      const target = listContainerRef.current?.querySelector<HTMLElement>(
        `[data-hazard-id="${CSS.escape(detailRequest.hazardId)}"]`
      );
      target?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }, 60);
    return () => window.clearTimeout(timer);
  }, [detailRequest]);

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const filteredHazards = hazards.filter((item) => {
    const matchesCategory =
      activeFilter === "ALL" ||
      (activeFilter === "VOLCANO" && item.kind === "volcano") ||
      (activeFilter === "EARTHQUAKE" &&
        (item.kind === "earthquake" || item.kind === "tsunami")) ||
      (activeFilter === "LANDSLIDE" && item.kind === "landslide");
    if (!matchesCategory) return false;
    if (!normalizedSearch) return true;

    const haystack = [
      getHazardTitle(item),
      getHazardStatusBadgeText(item),
      item.kind === "volcano" ? item.province : "",
      item.kind === "earthquake" ? item.region : "",
      item.kind === "landslide" ? `${item.region} ${item.province}` : "",
      item.kind === "tsunami" ? item.coastalZones.join(" ") : "",
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(normalizedSearch);
  });

  const showReports = false;
  const visibleReports: CommunityReport[] = [];

  const filterButtons: { id: FeedFilterCategory; label: string; count: number }[] = [
    {
      id: "ALL",
      label: "Semua",
      count: hazards.length,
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
  ];

  const totalShown = filteredHazards.length + visibleReports.length;

  return (
    <section
      aria-label="Daftar pemantauan bahaya geologi aktif"
      className="flex h-full flex-col rounded-xl border border-slate-800/80 bg-tactical-panel text-tactical-ink shadow-2xl"
    >
      <div className="border-b border-slate-800/80 p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[15px] font-bold text-tactical-ink">
            Pantauan Bahaya
          </h2>
          <span className="rounded-md bg-tactical-canvas px-2 py-0.5 text-xs font-medium text-tactical-muted">
            <span className="font-mono text-tactical-secondary">
              {totalShown}
            </span>{" "}
            titik aktif
          </span>
        </div>

        <div className="relative mt-3">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-tactical-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari gunung, wilayah, atau status..."
            aria-label="Cari titik bahaya"
            className="min-h-[40px] w-full rounded-lg border border-slate-700 bg-tactical-canvas py-1.5 pl-9 pr-8 text-[13px] text-tactical-ink placeholder:text-tactical-muted focus:border-tactical-accent focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Hapus pencarian"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-tactical-muted hover:text-tactical-ink"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        <nav
          aria-label="Filter kategori bahaya geologi"
          className="mt-3 flex flex-wrap gap-1.5"
        >
          {filterButtons.map((tab) => {
            const active = activeFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangeFilter(tab.id)}
                aria-pressed={active}
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[13px] font-semibold transition-colors ${
                  active
                    ? "border-tactical-accent bg-tactical-elevated text-tactical-ink"
                    : "border-tactical-border bg-tactical-canvas text-tactical-secondary hover:bg-tactical-elevated hover:text-tactical-ink"
                }`}
              >
                <span>{tab.label}</span>
                <span className="font-mono text-xs text-tactical-muted">
                  {tab.count}
                </span>
              </button>
            );
          })}
        </nav>
      </div>

      <div
        ref={listContainerRef}
        className="flex-1 space-y-3 overflow-y-auto p-4"
      >
        {isLoading && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-xl border border-slate-800 bg-tactical-canvas p-4 text-[13.5px] leading-relaxed text-tactical-secondary"
          >
            Memuat data pemantauan terbaru dari proxy server MAGMA Indonesia...
          </div>
        )}

        {!isLoading && errorMessage && (
          <div
            role="alert"
            className="rounded-xl border border-alert-awasEdge bg-alert-awasBg p-4 text-[13.5px] leading-relaxed text-alert-awasText"
          >
            <p className="font-semibold">Gagal memuat daftar bahaya</p>
            <p className="mt-1">{errorMessage}</p>
            <button
              type="button"
              onClick={onRetryLoad}
              className="mt-3 inline-flex min-h-[44px] items-center rounded-lg border border-alert-awasText bg-tactical-canvas px-3.5 py-2 text-[13px] font-semibold text-tactical-ink hover:bg-tactical-elevated"
            >
              Muat Ulang Data
            </button>
          </div>
        )}

        {!isLoading && !errorMessage && totalShown === 0 && (
          <div className="rounded-xl border border-slate-800 bg-tactical-canvas p-4 text-[13.5px] leading-relaxed text-tactical-secondary">
            <p className="font-semibold text-tactical-ink">
              Tidak ada titik pada kategori ini
            </p>
            <p className="mt-1">
              Belum terdapat kejadian aktif atau laporan lapangan yang cocok dengan filter tersebut.
            </p>
            <button
              type="button"
              onClick={() => onChangeFilter("ALL")}
              className="mt-3 inline-flex min-h-[44px] items-center rounded-lg border border-tactical-border bg-tactical-elevated px-3.5 py-2 text-[13px] font-semibold text-tactical-ink hover:border-tactical-accent"
            >
              Tampilkan Semua
            </button>
          </div>
        )}

        {!isLoading &&
          !errorMessage &&
          filteredHazards.map((hazard) => {
            const isSelected = selectedHazard?.id === hazard.id;
            const isExpanded = expandedDetailId === hazard.id;
            const isLevelFour =
              hazard.kind === "volcano" && hazard.level === 4;
            const title = getHazardTitle(hazard);
            const statusText = getHazardStatusBadgeText(hazard);
            const radiusKm = getHazardRadiusKm(hazard);
            const distFromUser = userLocation
              ? calculateHaversineKm(userLocation, hazard.coordinates)
              : null;

            return (
              <div
                key={hazard.id}
                data-hazard-id={hazard.id}
                className={`rounded-xl border transition-colors ${
                  isLevelFour
                    ? isSelected
                      ? "border-alert-awasEdge bg-[#2A0915]"
                      : "border-alert-awasEdge/80 bg-[#1F0812] hover:bg-[#2A0915]"
                    : isSelected
                      ? "border-tactical-accent bg-tactical-elevated/90"
                      : "border-slate-800/90 bg-tactical-canvas hover:border-tactical-border"
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    onSelectHazard(hazard);
                    setExpandedDetailId((prev) =>
                      prev === hazard.id ? null : hazard.id
                    );
                  }}
                  aria-expanded={isExpanded}
                  className="w-full p-3.5 text-left"
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex min-w-0 items-center gap-2">
                      <HazardIcon kind={hazard.kind} />
                      <h3 className="truncate text-sm font-bold text-tactical-ink">
                        {title}
                      </h3>
                    </div>
                    <span
                      className={`shrink-0 rounded-md border px-2 py-0.5 text-xs font-semibold ${getHazardBadgeStyle(
                        hazard
                      )}`}
                    >
                      {hazard.kind === "earthquake" ? (
                        <span className="font-mono">{statusText}</span>
                      ) : (
                        statusText
                      )}
                    </span>
                  </div>

                  <p className="mt-1.5 line-clamp-1 text-[13px] leading-relaxed text-tactical-secondary">
                    {getShortStatusLine(hazard)}
                  </p>

                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-tactical-muted">
                    <span>{getLocationLabel(hazard)}</span>
                    <div className="flex items-center gap-2">
                      {distFromUser !== null ? (
                        <span className="font-mono font-semibold text-tactical-accent">
                          {distFromUser} km
                        </span>
                      ) : (
                        <span>
                          Radius{" "}
                          <span className="font-mono text-tactical-secondary">
                            {radiusKm} km
                          </span>
                        </span>
                      )}
                      <ChevronDown
                        className={`h-4 w-4 text-tactical-muted transition-transform duration-300 ease-out motion-reduce:transition-none ${
                          isExpanded ? "rotate-180 text-tactical-ink" : ""
                        }`}
                        aria-hidden="true"
                      />
                    </div>
                  </div>
                </button>

                <div
                  aria-hidden={!isExpanded}
                  className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none ${
                    isExpanded
                      ? "grid-rows-[1fr] opacity-100"
                      : "grid-rows-[0fr] opacity-0"
                  }`}
                >
                  <div className="overflow-hidden">
                    <div className="space-y-2.5 border-t border-slate-800/80 px-3.5 pb-3.5 pt-3 text-[13px] leading-relaxed text-tactical-secondary">
                      <p>{getShortStatusLine(hazard)}</p>

                      <div className="flex flex-wrap gap-x-3 gap-y-1 rounded-lg bg-tactical-panel/90 px-3 py-2 text-xs text-tactical-muted">
                        <span>
                          Koordinat:{" "}
                          <span className="font-mono text-tactical-secondary">
                            {hazard.coordinates.latitude.toFixed(3)},{" "}
                            {hazard.coordinates.longitude.toFixed(3)}
                          </span>
                        </span>
                        <span>
                          Radius Bahaya:{" "}
                          <span className="font-mono text-tactical-secondary">
                            {radiusKm} km
                          </span>
                        </span>
                      </div>

                      {hazard.kind === "volcano" && hazard.latestEruption && (
                        <div className="rounded-lg border border-alert-siagaEdge/60 bg-alert-siagaBg/40 px-3 py-2 text-xs text-alert-siagaText">
                          <span className="font-bold">
                            Erupsi Terkini ({hazard.latestEruption.localDatetime}{" "}
                            {hazard.latestEruption.timeZone}):
                          </span>{" "}
                          {hazard.latestEruption.visualDescription}
                        </div>
                      )}

                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wide text-tactical-ink">
                          Rekomendasi Resmi PVMBG
                        </p>
                        <ul className="mt-1.5 list-disc space-y-1.5 pl-4 text-[13px] leading-relaxed text-tactical-secondary">
                          {hazard.officialRecommendations.map((rec) => (
                            <li key={rec}>{rec}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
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
                className={`w-full rounded-xl border p-3.5 text-left transition-colors ${
                  isSelected
                    ? "border-sky-400 bg-tactical-elevated"
                    : "border-slate-800/90 bg-tactical-canvas hover:border-tactical-border"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2 text-tactical-ink">
                    <Radio
                      className="h-4 w-4 shrink-0 text-sky-300"
                      aria-hidden="true"
                    />
                    <h3 className="truncate text-sm font-semibold">
                      {report.title}
                    </h3>
                  </div>
                  <span className="shrink-0 rounded-md border border-sky-400 bg-[#0C253C] px-2 py-0.5 text-xs font-semibold text-sky-200">
                    {report.category.replace("_", " ")}
                  </span>
                </div>

                <p className="mt-1.5 line-clamp-1 text-[13px] leading-relaxed text-tactical-secondary">
                  {report.description}
                </p>

                <div className="mt-2 flex items-center gap-1.5 text-xs text-tactical-muted">
                  <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{report.locationName}</span>
                </div>
              </button>
            );
          })}
      </div>
    </section>
  );
}
