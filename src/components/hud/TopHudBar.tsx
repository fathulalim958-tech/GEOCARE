"use client";

import React from "react";
import { Box, Layers, Pause, Play, RefreshCw, Radio } from "lucide-react";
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
  onRefresh: () => void;
  onToggle3DView: () => void;
  onToggleBasemap: () => void;
  onToggleMotionPaused: () => void;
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

export function TopHudBar({
  meta,
  isRefreshing,
  refreshNotice,
  is3DView,
  basemap,
  motionPaused,
  onRefresh,
  onToggle3DView,
  onToggleBasemap,
  onToggleMotionPaused,
}: TopHudBarProps) {
  return (
    <header className="z-30 border-b border-tactical-border bg-[#0E1525]/90 px-3 py-2 backdrop-blur-md sm:px-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5">
          <GeocareLogo className="h-9 w-9 shrink-0" />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-base font-bold tracking-tight text-tactical-ink sm:text-lg">
                GEOCARE
              </h1>
              {meta.dataSourceMode === "SIMULATION_MOCK" ? (
                <span className="rounded border border-alert-waspadaEdge bg-alert-waspadaBg px-2 py-0.5 font-mono text-[11px] font-semibold text-alert-waspadaText">
                  [DATASET SIMULASI]
                </span>
              ) : (
                <span className="rounded border border-alert-normalEdge bg-alert-normalBg px-2 py-0.5 font-mono text-[11px] font-semibold text-alert-normalText">
                  MAGMA API AKTIF
                </span>
              )}
            </div>
            <p className="hidden text-xs text-tactical-secondary sm:block">
              Intelijen Bahaya Geologi &amp; Mitigasi Komunitas Berbasis Data PVMBG
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="status"
            aria-live="polite"
            className="flex items-center gap-2 rounded-md border border-tactical-subtle bg-tactical-canvas px-2.5 py-1.5 text-xs text-tactical-secondary"
          >
            <Radio
              className={`h-3.5 w-3.5 shrink-0 ${
                meta.cacheHit ? "text-amber-300" : "text-tactical-accent"
              }`}
              aria-hidden="true"
            />
            <span className="font-mono font-semibold text-tactical-ink">
              {meta.cacheHit ? "CACHED" : "LIVE FETCH"}
            </span>
            <span className="hidden font-mono text-tactical-muted md:inline">
              | Usia cache {meta.cacheAgeSeconds}s / {meta.ttlSeconds}s |{" "}
              {formatIndonesianTimestamp(meta.fetchedAt)}
            </span>
          </div>

          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            aria-label="Segarkan data geologi dari server proxy"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-md border border-tactical-border bg-tactical-canvas px-3 py-2 text-xs font-semibold text-tactical-ink transition-colors hover:bg-tactical-elevated active:bg-slate-800 disabled:opacity-60"
          >
            <RefreshCw
              className={`h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            <span className="hidden sm:inline">
              {isRefreshing ? "Menyinkronkan..." : "Segarkan"}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggle3DView}
            aria-pressed={is3DView}
            className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-md border px-3 py-2 text-xs font-semibold transition-colors ${
              is3DView
                ? "border-tactical-accent bg-tactical-elevated text-tactical-accent"
                : "border-tactical-border bg-tactical-canvas text-tactical-ink hover:bg-tactical-elevated"
            }`}
          >
            <Box className="h-4 w-4" aria-hidden="true" />
            <span>{is3DView ? "Peta 3D (45°)" : "Peta 2D"}</span>
          </button>

          <button
            type="button"
            onClick={onToggleBasemap}
            aria-pressed={basemap === "opentopomap"}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-md border border-tactical-border bg-tactical-canvas px-3 py-2 text-xs font-semibold text-tactical-ink transition-colors hover:bg-tactical-elevated"
          >
            <Layers className="h-4 w-4" aria-hidden="true" />
            <span className="hidden xl:inline">
              {basemap === "carto-dark" ? "CARTO Gelap" : "OpenTopoMap"}
            </span>
            <span className="xl:hidden">
              {basemap === "carto-dark" ? "CARTO" : "Topo"}
            </span>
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
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-md border border-tactical-border bg-tactical-canvas px-3 py-2 text-xs font-semibold text-tactical-secondary transition-colors hover:bg-tactical-elevated hover:text-tactical-ink"
          >
            {motionPaused ? (
              <Play className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Pause className="h-4 w-4" aria-hidden="true" />
            )}
            <span className="hidden lg:inline">
              {motionPaused ? "Putar Animasi" : "Jeda Animasi"}
            </span>
          </button>
        </div>
      </div>

      {refreshNotice && (
        <div
          role="status"
          aria-live="polite"
          className="mt-2 rounded border border-tactical-border bg-tactical-canvas px-3 py-1.5 text-xs text-tactical-secondary"
        >
          {refreshNotice}
        </div>
      )}
    </header>
  );
}
