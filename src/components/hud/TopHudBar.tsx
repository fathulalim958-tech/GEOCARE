"use client";

import React from "react";
import {
  Box,
  HelpCircle,
  Layers,
  Pause,
  Play,
  Radio,
  RefreshCw,
} from "lucide-react";
import { GeocareLogo } from "@/components/brand/GeocareLogo";
import type { BasemapStyleId } from "@/components/map/GeologicalMapCanvas";
import type { CacheMetadata } from "@/types/geology";

interface TopHudBarProps {
  meta: CacheMetadata;
  isRefreshing: boolean;
  refreshNotice: string | null;
  is3DView: boolean;
  basemap: BasemapStyleId;
  motionPaused: boolean;
  guideTriggerRef?: React.RefObject<HTMLButtonElement | null>;
  onRefresh: () => void;
  onToggle3DView: () => void;
  onCycleBasemap: () => void;
  onToggleMotionPaused: () => void;
  onOpenGuide: () => void;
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
  "openfreemap-dark": "Peta Gelap",
  "esri-world-topo": "Topografi",
  "osm-standard": "Peta Jalan",
};

export function TopHudBar({
  meta,
  isRefreshing,
  refreshNotice,
  is3DView,
  basemap,
  motionPaused,
  guideTriggerRef,
  onRefresh,
  onToggle3DView,
  onCycleBasemap,
  onToggleMotionPaused,
  onOpenGuide,
}: TopHudBarProps) {
  return (
    <header className="z-30 border-b border-slate-800/80 bg-[#111827]/90 px-4 py-2.5 backdrop-blur-md">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <GeocareLogo className="h-9 w-9 shrink-0" />
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-base font-bold tracking-tight text-tactical-ink sm:text-lg">
                GEOCARE
              </h1>
              {meta.upstreamStatus === "STALE_CACHE" ? (
                <span className="rounded-md border border-alert-siagaEdge bg-alert-siagaBg px-2.5 py-0.5 text-xs font-semibold text-alert-siagaText">
                  Cache Cadangan
                </span>
              ) : meta.dataSourceMode === "SIMULATION_MOCK" ? (
                <span className="rounded-md border border-alert-waspadaEdge bg-alert-waspadaBg px-2.5 py-0.5 text-xs font-semibold text-alert-waspadaText">
                  {meta.isStaleFallback ? "Fallback Simulasi" : "Simulasi Data"}
                </span>
              ) : (
                <span className="rounded-md border border-alert-normalEdge bg-alert-normalBg px-2.5 py-0.5 text-xs font-semibold text-alert-normalText">
                  MAGMA API Live
                </span>
              )}
            </div>
            <p className="hidden text-[13px] text-tactical-muted sm:block">
              Pemantauan Bahaya Geologi &amp; Mitigasi Komunitas Indonesia
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="status"
            aria-live="polite"
            className="flex items-center gap-2 rounded-lg border border-slate-800 bg-tactical-canvas px-3 py-2 text-[13px] text-tactical-secondary"
          >
            <Radio
              className={`h-3.5 w-3.5 shrink-0 ${
                meta.cacheHit ? "text-amber-300" : "text-tactical-accent"
              }`}
              aria-hidden="true"
            />
            <span className="font-semibold text-tactical-ink">
              {meta.cacheHit ? "Cache Server" : "Data Segar"}
            </span>
            <span className="hidden text-tactical-muted lg:inline">
              · <span className="font-mono">{meta.cacheAgeSeconds}s</span> /{" "}
              <span className="font-mono">{meta.ttlSeconds}s</span> ·{" "}
              <span className="font-mono">
                {formatIndonesianTimestamp(meta.fetchedAt)}
              </span>
            </span>
          </div>

          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            aria-label="Segarkan data geologi dari server proxy"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-lg border border-tactical-border bg-tactical-canvas px-3.5 py-2 text-[13px] font-semibold text-tactical-ink transition-colors hover:bg-tactical-elevated active:bg-slate-800 disabled:opacity-60"
          >
            <RefreshCw
              className={`h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            <span className="hidden sm:inline">
              {isRefreshing ? "Memuat..." : "Segarkan"}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggle3DView}
            aria-pressed={is3DView}
            className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-lg border px-3.5 py-2 text-[13px] font-semibold transition-colors ${
              is3DView
                ? "border-tactical-accent bg-tactical-elevated text-tactical-accent"
                : "border-tactical-border bg-tactical-canvas text-tactical-ink hover:bg-tactical-elevated"
            }`}
          >
            <Box className="h-4 w-4" aria-hidden="true" />
            <span>{is3DView ? "3D (45°)" : "2D Datar"}</span>
          </button>

          <button
            type="button"
            onClick={onCycleBasemap}
            aria-label={`Ganti peta dasar, saat ini ${BASEMAP_LABELS[basemap]}`}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-lg border border-tactical-border bg-tactical-canvas px-3.5 py-2 text-[13px] font-semibold text-tactical-ink transition-colors hover:bg-tactical-elevated"
          >
            <Layers className="h-4 w-4" aria-hidden="true" />
            <span>{BASEMAP_LABELS[basemap]}</span>
          </button>

          <button
            type="button"
            onClick={onToggleMotionPaused}
            aria-pressed={motionPaused}
            aria-label={
              motionPaused
                ? "Aktifkan kembali animasi peta"
                : "Jeda animasi penanda peta"
            }
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-lg border border-tactical-border bg-tactical-canvas px-3 py-2 text-[13px] font-medium text-tactical-secondary transition-colors hover:bg-tactical-elevated hover:text-tactical-ink"
          >
            {motionPaused ? (
              <Play className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Pause className="h-4 w-4" aria-hidden="true" />
            )}
            <span className="hidden xl:inline">
              {motionPaused ? "Putar Animasi" : "Jeda Animasi"}
            </span>
          </button>

          <button
            ref={guideTriggerRef}
            type="button"
            onClick={onOpenGuide}
            aria-haspopup="dialog"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-lg border border-tactical-border bg-tactical-canvas px-3.5 py-2 text-[13px] font-semibold text-tactical-ink transition-colors hover:border-tactical-accent hover:bg-tactical-elevated"
          >
            <HelpCircle
              className="h-4 w-4 text-tactical-accent"
              aria-hidden="true"
            />
            <span>Panduan</span>
          </button>
        </div>
      </div>

      {refreshNotice && (
        <div
          role="status"
          aria-live="polite"
          className="mt-2 rounded-lg border border-tactical-border bg-tactical-canvas px-3.5 py-2 text-[13px] text-tactical-secondary"
        >
          {refreshNotice}
        </div>
      )}
    </header>
  );
}
