"use client";

import React from "react";
import {
  AlertTriangle,
  Crosshair,
  LocateFixed,
  ShieldAlert,
  ShieldCheck,
  X,
} from "lucide-react";
import { getHazardTitle, type NearestHazardAssessment } from "@/lib/geo";
import type { Coordinates, LocationAwarenessResult } from "@/types/geology";

interface CompactProximityBarProps {
  userLocation: Coordinates | null;
  assessment: NearestHazardAssessment | null;
  krbResult: LocationAwarenessResult | null;
  krbLoading: boolean;
  gpsLoading: boolean;
  gpsError: string | null;
  pickLocationMode: boolean;
  onRequestGps: () => void;
  onTogglePickMode: () => void;
  onApplyPresetLocation: (coords: Coordinates) => void;
  onClearLocation: () => void;
}

export function CompactProximityBar({
  userLocation,
  assessment,
  gpsLoading,
  gpsError,
  pickLocationMode,
  onRequestGps,
  onTogglePickMode,
  onClearLocation,
}: CompactProximityBarProps) {
  const badgeConfig =
    assessment?.safetyBand === "DALAM_RADIUS_BAHAYA"
      ? {
          bg: "bg-alert-awasBg",
          border: "border-alert-awasEdge",
          text: "text-alert-awasText",
          shortLabel: "DALAM RADIUS BAHAYA",
          Icon: ShieldAlert,
        }
      : assessment?.safetyBand === "ZONA_WASPADA"
        ? {
            bg: "bg-alert-waspadaBg",
            border: "border-alert-waspadaEdge",
            text: "text-alert-waspadaText",
            shortLabel: "ZONA WASPADA",
            Icon: AlertTriangle,
          }
        : {
            bg: "bg-alert-normalBg",
            border: "border-alert-normalEdge",
            text: "text-alert-normalText",
            shortLabel: "DI LUAR RADIUS BAHAYA",
            Icon: ShieldCheck,
          };

  return (
    <section
      aria-label="Pemeriksa jarak aman lokasi pengguna"
      className="relative flex flex-col items-center"
    >
      {gpsError && (
        <div
          role="alert"
          className="mb-2 rounded-lg border border-alert-awasEdge bg-alert-awasBg px-3.5 py-2 text-[13px] text-alert-awasText shadow-lg"
        >
          {gpsError} Gunakan tombol &quot;Klik Peta&quot;.
        </div>
      )}

      {/* Compact floating pill bar: max height 56px on desktop, single clean row */}
      <div className="flex min-h-[50px] flex-wrap items-center justify-between gap-2.5 rounded-xl border border-slate-700/80 bg-tactical-panel px-3 py-1.5 shadow-2xl lg:h-14 lg:flex-nowrap">
        <div
          role="status"
          aria-live="polite"
          className="flex min-w-0 items-center gap-2.5"
        >
          {userLocation && assessment ? (
            <>
              <span
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-bold ${badgeConfig.border} ${badgeConfig.bg} ${badgeConfig.text}`}
              >
                <badgeConfig.Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{badgeConfig.shortLabel}</span>
              </span>
              <span className="truncate text-[13px] text-tactical-secondary">
                <strong className="font-mono font-semibold text-tactical-ink">
                  {assessment.distanceKm} km
                </strong>{" "}
                dari {getHazardTitle(assessment.hazard)}{" "}
                <span className="hidden text-tactical-muted sm:inline">
                  (Radius{" "}
                  <span className="font-mono">
                    {assessment.hazardRadiusKm} km
                  </span>
                  )
                </span>
              </span>
            </>
          ) : (
            <span className="truncate px-1 text-[12.5px] font-medium text-tactical-secondary xl:text-[13px]">
              Cek jarak aman lokasi Anda
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 lg:shrink-0 lg:flex-nowrap">
          <button
            type="button"
            onClick={onRequestGps}
            disabled={gpsLoading}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-tactical-accent px-3 py-1.5 text-[13px] font-semibold text-tactical-accentDark transition-colors hover:bg-emerald-300 active:bg-emerald-400 disabled:opacity-60"
          >
            <LocateFixed className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{gpsLoading ? "GPS..." : "Cek GPS"}</span>
          </button>

          <button
            type="button"
            onClick={onTogglePickMode}
            aria-pressed={pickLocationMode}
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[13px] font-semibold transition-colors ${
              pickLocationMode
                ? "border-tactical-accent bg-tactical-elevated text-tactical-accent"
                : "border-tactical-border bg-tactical-canvas text-tactical-ink hover:bg-tactical-elevated"
            }`}
          >
            <Crosshair className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{pickLocationMode ? "Batal" : "Klik Peta"}</span>
          </button>

          {userLocation && (
            <button
              type="button"
              onClick={onClearLocation}
              aria-label="Reset titik lokasi pengguna"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-tactical-border bg-tactical-canvas text-tactical-secondary hover:bg-tactical-elevated hover:text-tactical-ink"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
