"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  Box,
  ChevronDown,
  ChevronRight,
  Crosshair,
  FileText,
  HelpCircle,
  Info,
  Layers,
  Map as MapIcon,
  MapPin,
  Menu,
  Mountain,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { GeocareLogo } from "@/components/brand/GeocareLogo";
import {
  PVMBG_WMS_LAYERS,
  type BasemapStyleId,
  type WmsLayerId,
} from "@/components/map/GeologicalMapCanvas";
import type { GuideSection } from "@/components/hud/UserGuideModal";
import type { FeedFilterCategory } from "@/components/panels/HazardFeedPanel";
import type {
  CacheMetadata,
  Coordinates,
  LocationAwarenessResult,
} from "@/types/geology";

type NavbarDropdownId = "hazards" | "map" | "guide" | "location";

interface TopHudBarProps {
  meta: CacheMetadata;
  isRefreshing: boolean;
  refreshNotice: string | null;
  activeFilter: FeedFilterCategory;
  is3DView: boolean;
  basemap: BasemapStyleId;
  activeWmsLayer: WmsLayerId | null;
  userLocation: Coordinates | null;
  krbResult: LocationAwarenessResult | null;
  gpsLoading: boolean;
  gpsError: string | null;
  guideTriggerRef?: React.RefObject<HTMLButtonElement | null>;
  onSelectFilter: (filter: FeedFilterCategory) => void;
  onRefresh: () => void;
  onToggle3DView: () => void;
  onCycleBasemap: () => void;
  onSelectWmsLayer: (layer: WmsLayerId | null) => void;
  onOpenAiAssistant: () => void;
  onOpenReportsPanel: () => void;
  onOpenGuide: (section?: GuideSection) => void;
  onRequestGps: () => void;
}

export function formatIndonesianTimestamp(iso: string): string {
  try {
    return new Intl.DateTimeFormat("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      timeZoneName: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

const BASEMAP_LABELS: Record<BasemapStyleId, string> = {
  "esri-world-topo": "Topografi",
  "osm-standard": "Peta Jalan",
};

const HAZARD_MENU_ITEMS: {
  id: FeedFilterCategory;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
}[] = [
  {
    id: "ALL",
    label: "Semua",
    description: "Tampilkan seluruh titik bahaya dan laporan warga.",
    icon: Layers,
  },
  {
    id: "VOLCANO",
    label: "Gunung Api",
    description: "Status aktivitas dan informasi gunung api.",
    icon: Mountain,
  },
  {
    id: "EARTHQUAKE",
    label: "Gempa Bumi",
    description: "Informasi kejadian dan aktivitas gempa.",
    icon: Activity,
  },
  {
    id: "LANDSLIDE",
    label: "Gerakan Tanah",
    description: "Informasi kejadian tanah longsor dan pergerakan tanah.",
    icon: AlertTriangle,
  },
];

export function TopHudBar({
  meta,
  isRefreshing,
  refreshNotice,
  activeFilter,
  is3DView,
  basemap,
  activeWmsLayer,
  userLocation,
  krbResult,
  gpsLoading,
  gpsError,
  guideTriggerRef,
  onSelectFilter,
  onRefresh,
  onToggle3DView,
  onCycleBasemap,
  onSelectWmsLayer,
  onOpenAiAssistant,
  onOpenReportsPanel,
  onOpenGuide,
  onRequestGps,
}: TopHudBarProps) {
  const [openMenu, setOpenMenu] = useState<NavbarDropdownId | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [mobileAccordion, setMobileAccordion] =
    useState<NavbarDropdownId | null>("hazards");
  const headerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      if (!headerRef.current?.contains(event.target as Node)) {
        setOpenMenu(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenMenu(null);
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const toggleDesktopMenu = (menu: NavbarDropdownId) => {
    setOpenMenu((prev) => (prev === menu ? null : menu));
  };

  const toggleMobileAccordion = (menu: NavbarDropdownId) => {
    setMobileAccordion((prev) => (prev === menu ? null : menu));
  };

  const gpsStatusLabel = userLocation
    ? "Izin Aktif"
    : gpsError
      ? "Tidak Tersedia / Ditolak"
      : "Belum Diaktifkan";

  const locationSummary = [krbResult?.kabKota, krbResult?.provinsi]
    .filter(Boolean)
    .join(", ");

  const activeHazardOption = HAZARD_MENU_ITEMS.find(
    (item) => item.id === activeFilter
  );

  return (
    <header
      ref={headerRef}
      className="relative z-40 border-b border-slate-800/80 bg-[#0B1120]/95 px-4 py-2.5 backdrop-blur-md"
    >
      <div className="flex items-center justify-between gap-3">
        {/* A. Logo & Identity */}
        <div className="flex min-w-0 items-center gap-3">
          <GeocareLogo className="h-9 w-9 shrink-0" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-base font-bold tracking-tight text-tactical-ink sm:text-lg">
                GEoCARE
              </span>
              {meta.upstreamStatus === "STALE_CACHE" ? (
                <span className="rounded-md border border-alert-siagaEdge bg-alert-siagaBg px-2 py-0.5 text-[11px] font-semibold text-alert-siagaText">
                  Cache Cadangan
                </span>
              ) : meta.dataSourceMode === "SIMULATION_MOCK" ? (
                <span className="rounded-md border border-alert-waspadaEdge bg-alert-waspadaBg px-2 py-0.5 text-[11px] font-semibold text-alert-waspadaText">
                  {meta.isStaleFallback ? "Fallback Simulasi" : "Simulasi Data"}
                </span>
              ) : (
                <span className="rounded-md border border-alert-normalEdge bg-alert-normalBg px-2 py-0.5 text-[11px] font-semibold text-alert-normalText">
                  MAGMA API Live
                </span>
              )}
            </div>
            <p className="hidden truncate text-[12px] text-tactical-muted xl:block">
              Pemantauan Bahaya Geologi &amp; Mitigasi Komunitas Indonesia
            </p>
          </div>
        </div>

        {/* B. Main Desktop Navigation */}
        <nav
          aria-label="Navigasi utama GEoCARE"
          className="hidden items-center gap-1.5 lg:flex"
        >
          {/* 1. Pantauan Bahaya */}
          <div className="relative">
            <button
              type="button"
              onClick={() => toggleDesktopMenu("hazards")}
              aria-expanded={openMenu === "hazards"}
              aria-haspopup="menu"
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[13px] font-semibold transition-colors ${
                openMenu === "hazards" || activeFilter !== "ALL"
                  ? "border-tactical-accent/70 bg-tactical-elevated text-tactical-accent"
                  : "border-slate-800 bg-tactical-panel text-tactical-ink hover:border-tactical-border hover:bg-tactical-elevated"
              }`}
            >
              <Activity className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Pantauan Bahaya
                {activeFilter !== "ALL" && activeHazardOption
                  ? ` · ${activeHazardOption.label}`
                  : ""}
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform duration-150 ${
                  openMenu === "hazards" ? "rotate-180" : ""
                }`}
                aria-hidden="true"
              />
            </button>

            {openMenu === "hazards" && (
              <div
                role="menu"
                aria-label="Menu kategori pantauan bahaya"
                className="geocare-dropdown-panel absolute left-0 top-full z-50 mt-2 w-80 rounded-2xl border border-slate-700/80 bg-[#0B1120] p-2 shadow-2xl"
              >
                <div className="space-y-1">
                  {HAZARD_MENU_ITEMS.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeFilter === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={isActive}
                        onClick={() => {
                          onSelectFilter(item.id);
                          setOpenMenu(null);
                        }}
                        className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors ${
                          isActive
                            ? "border-tactical-accent/60 bg-emerald-950/50 text-tactical-ink"
                            : "border-transparent text-tactical-secondary hover:border-slate-800 hover:bg-tactical-elevated/80 hover:text-tactical-ink"
                        }`}
                      >
                        <div className="flex min-w-0 items-start gap-2.5">
                          <span
                            className={`mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                              isActive
                                ? "border-tactical-accent/60 bg-emerald-950 text-tactical-accent"
                                : "border-slate-800 bg-tactical-panel text-teal-300"
                            }`}
                          >
                            <Icon className="h-4 w-4" aria-hidden={true} />
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 text-[13px] font-semibold">
                              <span>{item.label}</span>
                              {isActive && (
                                <span className="h-1.5 w-1.5 rounded-full bg-tactical-accent" />
                              )}
                            </div>
                            <p className="mt-0.5 text-[11.5px] leading-snug text-tactical-muted">
                              {item.description}
                            </p>
                          </div>
                        </div>
                        <ChevronRight
                          className="h-4 w-4 shrink-0 text-tactical-muted"
                          aria-hidden="true"
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* 2. Peta & Data */}
          <div className="relative">
            <button
              type="button"
              onClick={() => toggleDesktopMenu("map")}
              aria-expanded={openMenu === "map"}
              aria-haspopup="menu"
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[13px] font-semibold transition-colors ${
                openMenu === "map"
                  ? "border-tactical-accent/70 bg-tactical-elevated text-tactical-accent"
                  : "border-slate-800 bg-tactical-panel text-tactical-ink hover:border-tactical-border hover:bg-tactical-elevated"
              }`}
            >
              <MapIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Peta &amp; Data</span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform duration-150 ${
                  openMenu === "map" ? "rotate-180" : ""
                }`}
                aria-hidden="true"
              />
            </button>

            {openMenu === "map" && (
              <div
                role="menu"
                aria-label="Menu peta dan data"
                className="geocare-dropdown-panel absolute left-0 top-full z-50 mt-2 w-80 rounded-2xl border border-slate-700/80 bg-[#0B1120] p-2 shadow-2xl"
              >
                <div className="space-y-1">
                  {/* Peta Dasar */}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={onCycleBasemap}
                    className="flex w-full items-center justify-between gap-3 rounded-xl border border-transparent px-3 py-2.5 text-left transition-colors hover:border-slate-800 hover:bg-tactical-elevated/80"
                  >
                    <div className="flex items-start gap-2.5">
                      <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-800 bg-tactical-panel text-teal-300">
                        <Layers className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div>
                        <div className="text-[13px] font-semibold text-tactical-ink">
                          Peta Dasar · {BASEMAP_LABELS[basemap]}
                        </div>
                        <p className="mt-0.5 text-[11.5px] leading-snug text-tactical-muted">
                          Mengatur jenis tampilan dasar peta.
                        </p>
                      </div>
                    </div>
                    <ChevronRight
                      className="h-4 w-4 shrink-0 text-tactical-muted"
                      aria-hidden="true"
                    />
                  </button>

                  {/* Peta KRB Resmi PVMBG */}
                  <div className="rounded-xl border border-slate-800/80 bg-tactical-panel/70 px-3 py-2.5">
                    <div className="flex items-start gap-2.5">
                      <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-800 bg-[#0B1120] text-tactical-accent">
                        <MapIcon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-[13px] font-semibold text-tactical-ink">
                          Peta KRB Resmi PVMBG
                        </div>
                        <p className="mt-0.5 text-[11.5px] leading-snug text-tactical-muted">
                          Aktifkan layer Kawasan Rawan Bencana resmi.
                        </p>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => onSelectWmsLayer(null)}
                            className={`rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors ${
                              activeWmsLayer === null
                                ? "border-tactical-accent bg-emerald-950/60 text-tactical-accent"
                                : "border-slate-700 bg-[#0B1120] text-tactical-muted hover:text-tactical-ink"
                            }`}
                          >
                            Nonaktif
                          </button>
                          {PVMBG_WMS_LAYERS.map((layer) => (
                            <button
                              key={layer.id}
                              type="button"
                              onClick={() => onSelectWmsLayer(layer.id)}
                              className={`rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors ${
                                activeWmsLayer === layer.id
                                  ? "border-tactical-accent bg-emerald-950/60 text-tactical-accent"
                                  : "border-slate-700 bg-[#0B1120] text-tactical-muted hover:text-tactical-ink"
                              }`}
                            >
                              {layer.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Data Geologi */}
                  <button
                    type="button"
                    role="menuitem"
                    disabled={isRefreshing}
                    onClick={onRefresh}
                    className="flex w-full items-center justify-between gap-3 rounded-xl border border-transparent px-3 py-2.5 text-left transition-colors hover:border-slate-800 hover:bg-tactical-elevated/80 disabled:opacity-60"
                  >
                    <div className="flex items-start gap-2.5">
                      <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-800 bg-tactical-panel text-emerald-300">
                        <RefreshCw
                          className={`h-4 w-4 ${
                            isRefreshing ? "animate-spin" : ""
                          }`}
                          aria-hidden="true"
                        />
                      </span>
                      <div>
                        <div className="text-[13px] font-semibold text-tactical-ink">
                          Data Geologi ·{" "}
                          {isRefreshing
                            ? "Menyegarkan..."
                            : meta.cacheHit
                              ? `Cache (${meta.cacheAgeSeconds}s)`
                              : "Data Segar"}
                        </div>
                        <p className="mt-0.5 text-[11.5px] leading-snug text-tactical-muted">
                          Segarkan data pemantauan terbaru MAGMA Indonesia.
                        </p>
                      </div>
                    </div>
                    <ChevronRight
                      className="h-4 w-4 shrink-0 text-tactical-muted"
                      aria-hidden="true"
                    />
                  </button>

                  {/* Mode 2D / 3D */}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={onToggle3DView}
                    className="flex w-full items-center justify-between gap-3 rounded-xl border border-transparent px-3 py-2.5 text-left transition-colors hover:border-slate-800 hover:bg-tactical-elevated/80"
                  >
                    <div className="flex items-start gap-2.5">
                      <span
                        className={`mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                          is3DView
                            ? "border-tactical-accent/60 bg-emerald-950 text-tactical-accent"
                            : "border-slate-800 bg-tactical-panel text-teal-300"
                        }`}
                      >
                        <Box className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div>
                        <div className="text-[13px] font-semibold text-tactical-ink">
                          Mode 2D / 3D · {is3DView ? "3D (45°)" : "2D Datar"}
                        </div>
                        <p className="mt-0.5 text-[11.5px] leading-snug text-tactical-muted">
                          Mengubah sudut perspektif peta 2D atau 3D.
                        </p>
                      </div>
                    </div>
                    <ChevronRight
                      className="h-4 w-4 shrink-0 text-tactical-muted"
                      aria-hidden="true"
                    />
                  </button>

                  {/* Disaster Impact Simulator */}
                  <Link
                    href="/simulator"
                    role="menuitem"
                    onClick={() => setOpenMenu(null)}
                    className="flex w-full items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-950/25 px-3 py-2.5 text-left transition-colors hover:border-tactical-accent hover:bg-emerald-950/50"
                  >
                    <div className="flex items-start gap-2.5">
                      <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-emerald-500/40 bg-emerald-950 text-tactical-accent">
                        <Sparkles className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div>
                        <div className="text-[13px] font-semibold text-emerald-300">
                          Disaster Impact Simulator
                        </div>
                        <p className="mt-0.5 text-[11.5px] leading-snug text-tactical-muted">
                          Simulasi skenario dampak &amp; fasilitas sekitar.
                        </p>
                      </div>
                    </div>
                    <ChevronRight
                      className="h-4 w-4 shrink-0 text-emerald-400"
                      aria-hidden="true"
                    />
                  </Link>
                </div>
              </div>
            )}
          </div>

          {/* 3. Laporan Kejadian (Standalone menu) */}
          <button
            type="button"
            onClick={() => {
              setOpenMenu(null);
              onOpenReportsPanel();
            }}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-800 bg-tactical-panel px-3 py-1.5 text-[13px] font-semibold text-tactical-ink transition-colors hover:border-teal-400/70 hover:bg-tactical-elevated hover:text-teal-300"
          >
            <FileText
              className="h-4 w-4 shrink-0 text-teal-300"
              aria-hidden="true"
            />
            <span>Laporan Kejadian</span>
          </button>

          {/* 4. AI Assistant */}
          <button
            type="button"
            onClick={() => {
              setOpenMenu(null);
              onOpenAiAssistant();
            }}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-800 bg-tactical-panel px-3 py-1.5 text-[13px] font-semibold text-tactical-ink transition-colors hover:border-tactical-accent/70 hover:bg-tactical-elevated hover:text-tactical-accent"
          >
            <Sparkles
              className="h-4 w-4 shrink-0 text-tactical-accent"
              aria-hidden="true"
            />
            <span>AI Assistant</span>
          </button>

          {/* 4. Panduan */}
          <div className="relative">
            <button
              ref={guideTriggerRef}
              type="button"
              onClick={() => toggleDesktopMenu("guide")}
              aria-expanded={openMenu === "guide"}
              aria-haspopup="menu"
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[13px] font-semibold transition-colors ${
                openMenu === "guide"
                  ? "border-tactical-accent/70 bg-tactical-elevated text-tactical-accent"
                  : "border-slate-800 bg-tactical-panel text-tactical-ink hover:border-tactical-border hover:bg-tactical-elevated"
              }`}
            >
              <HelpCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Panduan</span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform duration-150 ${
                  openMenu === "guide" ? "rotate-180" : ""
                }`}
                aria-hidden="true"
              />
            </button>

            {openMenu === "guide" && (
              <div
                role="menu"
                aria-label="Menu panduan"
                className="geocare-dropdown-panel absolute right-0 top-full z-50 mt-2 w-72 rounded-2xl border border-slate-700/80 bg-[#0B1120] p-2 shadow-2xl"
              >
                <div className="space-y-1">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setOpenMenu(null);
                      onOpenGuide("usage");
                    }}
                    className="flex w-full items-center justify-between gap-3 rounded-xl border border-transparent px-3 py-2.5 text-left transition-colors hover:border-slate-800 hover:bg-tactical-elevated/80"
                  >
                    <div className="flex items-start gap-2.5">
                      <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-800 bg-tactical-panel text-teal-300">
                        <HelpCircle className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div>
                        <div className="text-[13px] font-semibold text-tactical-ink">
                          Panduan Penggunaan
                        </div>
                        <p className="mt-0.5 text-[11.5px] leading-snug text-tactical-muted">
                          Cara membaca peta dan fitur GEoCARE.
                        </p>
                      </div>
                    </div>
                    <ChevronRight
                      className="h-4 w-4 shrink-0 text-tactical-muted"
                      aria-hidden="true"
                    />
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setOpenMenu(null);
                      onOpenGuide("mitigation");
                    }}
                    className="flex w-full items-center justify-between gap-3 rounded-xl border border-transparent px-3 py-2.5 text-left transition-colors hover:border-slate-800 hover:bg-tactical-elevated/80"
                  >
                    <div className="flex items-start gap-2.5">
                      <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-800 bg-tactical-panel text-tactical-accent">
                        <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div>
                        <div className="text-[13px] font-semibold text-tactical-ink">
                          Mitigasi Bencana
                        </div>
                        <p className="mt-0.5 text-[11.5px] leading-snug text-tactical-muted">
                          Radius aman Haversine dan kesiapsiagaan.
                        </p>
                      </div>
                    </div>
                    <ChevronRight
                      className="h-4 w-4 shrink-0 text-tactical-muted"
                      aria-hidden="true"
                    />
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setOpenMenu(null);
                      onOpenGuide("about");
                    }}
                    className="flex w-full items-center justify-between gap-3 rounded-xl border border-transparent px-3 py-2.5 text-left transition-colors hover:border-slate-800 hover:bg-tactical-elevated/80"
                  >
                    <div className="flex items-start gap-2.5">
                      <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-800 bg-tactical-panel text-sky-300">
                        <Info className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div>
                        <div className="text-[13px] font-semibold text-tactical-ink">
                          Tentang GEoCARE
                        </div>
                        <p className="mt-0.5 text-[11.5px] leading-snug text-tactical-muted">
                          Sumber data MAGMA PVMBG &amp; kebijakan.
                        </p>
                      </div>
                    </div>
                    <ChevronRight
                      className="h-4 w-4 shrink-0 text-tactical-muted"
                      aria-hidden="true"
                    />
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* 5. Lokasi Saya */}
          <div className="relative">
            <button
              type="button"
              onClick={() => toggleDesktopMenu("location")}
              aria-expanded={openMenu === "location"}
              aria-haspopup="dialog"
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[13px] font-semibold transition-colors ${
                openMenu === "location" || userLocation
                  ? "border-tactical-accent/70 bg-tactical-elevated text-tactical-accent"
                  : "border-slate-800 bg-tactical-panel text-tactical-ink hover:border-tactical-border hover:bg-tactical-elevated"
              }`}
            >
              <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Lokasi Saya</span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform duration-150 ${
                  openMenu === "location" ? "rotate-180" : ""
                }`}
                aria-hidden="true"
              />
            </button>

            {openMenu === "location" && (
              <div
                role="dialog"
                aria-label="Informasi lokasi saya"
                className="geocare-dropdown-panel absolute right-0 top-full z-50 mt-2 w-80 rounded-2xl border border-slate-700/80 bg-[#0B1120] p-3.5 shadow-2xl"
              >
                <div className="mb-2.5 flex items-center justify-between border-b border-slate-800 pb-2">
                  <span className="text-[13px] font-bold text-tactical-ink">
                    Status Lokasi GPS
                  </span>
                  <span
                    className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                      userLocation
                        ? "border-alert-normalEdge bg-alert-normalBg text-alert-normalText"
                        : gpsError
                          ? "border-alert-awasEdge bg-alert-awasBg text-alert-awasText"
                          : "border-slate-700 bg-tactical-panel text-tactical-muted"
                    }`}
                  >
                    {gpsStatusLabel}
                  </span>
                </div>

                <div className="space-y-1.5 text-[12.5px]">
                  <div className="flex items-center justify-between">
                    <span className="text-tactical-muted">Latitude</span>
                    <span className="font-mono font-semibold text-tactical-ink">
                      {userLocation
                        ? userLocation.latitude.toFixed(4)
                        : "Belum tersedia"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-tactical-muted">Longitude</span>
                    <span className="font-mono font-semibold text-tactical-ink">
                      {userLocation
                        ? userLocation.longitude.toFixed(4)
                        : "Belum tersedia"}
                    </span>
                  </div>
                  {locationSummary && (
                    <div className="flex items-baseline justify-between gap-2 pt-0.5">
                      <span className="shrink-0 text-tactical-muted">
                        Wilayah
                      </span>
                      <span className="text-right font-medium text-tactical-secondary">
                        {locationSummary}
                      </span>
                    </div>
                  )}
                </div>

                {gpsError && (
                  <p
                    role="alert"
                    className="mt-2.5 rounded-lg border border-alert-awasEdge/70 bg-alert-awasBg/70 px-2.5 py-2 text-[11.5px] leading-snug text-alert-awasText"
                  >
                    {gpsError}
                  </p>
                )}

                <button
                  type="button"
                  disabled={gpsLoading}
                  onClick={onRequestGps}
                  className="mt-3 inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl bg-tactical-accent px-3 py-2 text-[12.5px] font-semibold text-tactical-accentDark transition-colors hover:bg-emerald-300 disabled:opacity-60"
                >
                  <Crosshair className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {gpsLoading ? "Memperbarui GPS..." : "Perbarui Lokasi"}
                  </span>
                </button>
              </div>
            )}
          </div>
        </nav>

        {/* Mobile Hamburger Button */}
        <button
          type="button"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          aria-expanded={mobileMenuOpen}
          aria-label={mobileMenuOpen ? "Tutup menu navigasi" : "Buka menu navigasi"}
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-700 bg-tactical-panel text-tactical-ink transition-colors hover:border-tactical-accent lg:hidden"
        >
          {mobileMenuOpen ? (
            <X className="h-5 w-5" aria-hidden="true" />
          ) : (
            <Menu className="h-5 w-5" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Mobile Drawer Navigation */}
      {mobileMenuOpen && (
        <nav
          aria-label="Menu navigasi seluler"
          className="geocare-dropdown-panel mt-3 space-y-2 border-t border-slate-800 pt-3 lg:hidden"
        >
          {/* Mobile: Pantauan Bahaya */}
          <div className="rounded-xl border border-slate-800 bg-tactical-panel">
            <button
              type="button"
              onClick={() => toggleMobileAccordion("hazards")}
              aria-expanded={mobileAccordion === "hazards"}
              className="flex min-h-[44px] w-full items-center justify-between px-3.5 py-2.5 text-left text-[13.5px] font-semibold text-tactical-ink"
            >
              <span className="flex items-center gap-2">
                <Activity
                  className="h-4 w-4 text-tactical-accent"
                  aria-hidden="true"
                />
                <span>Pantauan Bahaya</span>
              </span>
              <ChevronDown
                className={`h-4 w-4 text-tactical-muted transition-transform ${
                  mobileAccordion === "hazards" ? "rotate-180" : ""
                }`}
                aria-hidden="true"
              />
            </button>
            {mobileAccordion === "hazards" && (
              <div className="space-y-1 border-t border-slate-800 p-2">
                {HAZARD_MENU_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeFilter === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onSelectFilter(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`flex min-h-[44px] w-full items-center justify-between rounded-lg px-3 py-2 text-left text-[13px] font-medium ${
                        isActive
                          ? "bg-emerald-950/60 text-tactical-accent"
                          : "text-tactical-secondary hover:bg-tactical-elevated"
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <Icon className="h-4 w-4" aria-hidden={true} />
                        <span>{item.label}</span>
                      </span>
                      <ChevronRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Mobile: Peta & Data */}
          <div className="rounded-xl border border-slate-800 bg-tactical-panel">
            <button
              type="button"
              onClick={() => toggleMobileAccordion("map")}
              aria-expanded={mobileAccordion === "map"}
              className="flex min-h-[44px] w-full items-center justify-between px-3.5 py-2.5 text-left text-[13.5px] font-semibold text-tactical-ink"
            >
              <span className="flex items-center gap-2">
                <MapIcon className="h-4 w-4 text-teal-300" aria-hidden="true" />
                <span>Peta &amp; Data</span>
              </span>
              <ChevronDown
                className={`h-4 w-4 text-tactical-muted transition-transform ${
                  mobileAccordion === "map" ? "rotate-180" : ""
                }`}
                aria-hidden="true"
              />
            </button>
            {mobileAccordion === "map" && (
              <div className="grid grid-cols-2 gap-1.5 border-t border-slate-800 p-2">
                <button
                  type="button"
                  onClick={onCycleBasemap}
                  className="min-h-[44px] rounded-lg border border-slate-700 bg-[#0B1120] px-3 py-2 text-left text-xs font-semibold text-tactical-ink"
                >
                  Peta: {BASEMAP_LABELS[basemap]}
                </button>
                <button
                  type="button"
                  onClick={onToggle3DView}
                  className="min-h-[44px] rounded-lg border border-slate-700 bg-[#0B1120] px-3 py-2 text-left text-xs font-semibold text-tactical-ink"
                >
                  Mode: {is3DView ? "3D (45°)" : "2D Datar"}
                </button>
                <button
                  type="button"
                  onClick={onRefresh}
                  disabled={isRefreshing}
                  className="min-h-[44px] rounded-lg border border-slate-700 bg-[#0B1120] px-3 py-2 text-left text-xs font-semibold text-tactical-accent"
                >
                  {isRefreshing ? "Menyegarkan..." : "Segarkan Data"}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onSelectWmsLayer(
                      activeWmsLayer ? null : PVMBG_WMS_LAYERS[0].id
                    )
                  }
                  className="min-h-[44px] rounded-lg border border-slate-700 bg-[#0B1120] px-3 py-2 text-left text-xs font-semibold text-tactical-ink"
                >
                  KRB PVMBG: {activeWmsLayer ? "Aktif" : "Nonaktif"}
                </button>
                <Link
                  href="/simulator"
                  onClick={() => setMobileMenuOpen(false)}
                  className="col-span-2 flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-emerald-500/50 bg-emerald-950/40 px-3 py-2 text-xs font-semibold text-emerald-300"
                >
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  <span>Buka Disaster Impact Simulator</span>
                </Link>
              </div>
            )}
          </div>

          {/* Mobile: Laporan Kejadian, AI Assistant, Panduan, Lokasi */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenReportsPanel();
              }}
              className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-teal-500/50 bg-slate-900 px-2.5 py-2 text-xs font-semibold text-teal-300"
            >
              <FileText className="h-4 w-4" aria-hidden="true" />
              <span>Laporan Kejadian</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenAiAssistant();
              }}
              className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-tactical-accent/60 bg-emerald-950/50 px-2.5 py-2 text-xs font-semibold text-tactical-accent"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>AI Assistant</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenGuide("usage");
              }}
              className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-800 bg-tactical-panel px-2.5 py-2 text-xs font-semibold text-tactical-ink"
            >
              <HelpCircle className="h-4 w-4" aria-hidden="true" />
              <span>Panduan</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onRequestGps();
              }}
              disabled={gpsLoading}
              className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-800 bg-tactical-panel px-2.5 py-2 text-xs font-semibold text-tactical-ink"
            >
              <MapPin className="h-4 w-4 text-tactical-accent" aria-hidden="true" />
              <span>{gpsLoading ? "GPS..." : "Lokasi Saya"}</span>
            </button>
          </div>
        </nav>
      )}

      {refreshNotice && (
        <p
          role="status"
          aria-live="polite"
          className="mt-2 rounded-lg border border-alert-waspadaEdge bg-alert-waspadaBg px-3 py-1.5 text-xs font-medium text-alert-waspadaText"
        >
          {refreshNotice}
        </p>
      )}
    </header>
  );
}
