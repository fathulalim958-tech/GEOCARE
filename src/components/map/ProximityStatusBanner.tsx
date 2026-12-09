"use client";

import React from "react";
import { LocateFixed, Crosshair, X, ShieldAlert, ShieldCheck, AlertTriangle } from "lucide-react";
import { getHazardTitle, type NearestHazardAssessment } from "@/lib/geo";
import type { Coordinates } from "@/types/geology";

interface ProximityStatusBannerProps {
  userLocation: Coordinates | null;
  assessment: NearestHazardAssessment | null;
  gpsLoading: boolean;
  gpsError: string | null;
  pickLocationMode: boolean;
  onRequestGps: () => void;
  onTogglePickMode: () => void;
  onApplyPresetLocation: (coords: Coordinates) => void;
  onClearLocation: () => void;
}

export function ProximityStatusBanner({
  userLocation,
  assessment,
  gpsLoading,
  gpsError,
  pickLocationMode,
  onRequestGps,
  onTogglePickMode,
  onApplyPresetLocation,
  onClearLocation,
}: ProximityStatusBannerProps) {
  const bandConfig =
    assessment?.safetyBand === "DALAM_RADIUS_BAHAYA"
      ? {
          bg: "bg-alert-awasBg",
          border: "border-alert-awasEdge",
          text: "text-alert-awasText",
          label: "DALAM RADIUS BAHAYA",
          Icon: ShieldAlert,
        }
      : assessment?.safetyBand === "ZONA_WASPADA"
        ? {
            bg: "bg-alert-waspadaBg",
            border: "border-alert-waspadaEdge",
            text: "text-alert-waspadaText",
            label: "ZONA PENYANGGA WASPADA",
            Icon: AlertTriangle,
          }
        : {
            bg: "bg-alert-normalBg",
            border: "border-alert-normalEdge",
            text: "text-alert-normalText",
            label: "DI LUAR RADIUS BAHAYA",
            Icon: ShieldCheck,
          };

  return (
    <section
      aria-label="Pemeriksa radius keamanan lokasi"
      className="rounded-lg border border-tactical-border bg-tactical-panel p-3 text-tactical-ink"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wide text-tactical-secondary">
            Cek Radius Bahaya Lokasi Saya
          </h2>
          <p className="text-xs text-tactical-muted">
            Hitung jarak Haversine ke pusat bahaya geologi terdekat.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onRequestGps}
            disabled={gpsLoading}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md bg-tactical-accent px-3 py-2 text-xs font-semibold text-tactical-accentDark transition-colors hover:bg-emerald-300 active:bg-emerald-400 disabled:opacity-60"
          >
            <LocateFixed className="h-4 w-4" aria-hidden="true" />
            <span>{gpsLoading ? "Mencari GPS..." : "Cek GPS Saya"}</span>
          </button>

          <button
            type="button"
            onClick={onTogglePickMode}
            aria-pressed={pickLocationMode}
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-md border px-3 py-2 text-xs font-semibold transition-colors ${
              pickLocationMode
                ? "border-tactical-accent bg-tactical-elevated text-tactical-accent"
                : "border-tactical-border bg-tactical-canvas text-tactical-ink hover:bg-tactical-elevated"
            }`}
          >
            <Crosshair className="h-4 w-4" aria-hidden="true" />
            <span>{pickLocationMode ? "Batal Klik Peta" : "Klik Titik Peta"}</span>
          </button>

          {userLocation && (
            <button
              type="button"
              onClick={onClearLocation}
              aria-label="Reset titik lokasi pengguna"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md border border-tactical-border bg-tactical-canvas px-2.5 text-xs text-tactical-secondary hover:bg-tactical-elevated"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <span className="text-xs text-tactical-muted">Uji cepat titik simulasi:</span>
        <button
          type="button"
          onClick={() =>
            onApplyPresetLocation({ latitude: -7.575, longitude: 110.442 })
          }
          className="min-h-[44px] rounded-md border border-tactical-border bg-tactical-canvas px-3 py-1.5 text-xs font-medium text-tactical-secondary hover:bg-tactical-elevated hover:text-tactical-ink"
        >
          Lereng Merapi (3.8 km)
        </button>
        <button
          type="button"
          onClick={() =>
            onApplyPresetLocation({ latitude: -8.562, longitude: 122.731 })
          }
          className="min-h-[44px] rounded-md border border-tactical-border bg-tactical-canvas px-3 py-1.5 text-xs font-medium text-tactical-secondary hover:bg-tactical-elevated hover:text-tactical-ink"
        >
          Wulanggitang Lewotobi (5.5 km)
        </button>
        <button
          type="button"
          onClick={() =>
            onApplyPresetLocation({ latitude: -7.797, longitude: 110.369 })
          }
          className="min-h-[44px] rounded-md border border-tactical-border bg-tactical-canvas px-3 py-1.5 text-xs font-medium text-tactical-secondary hover:bg-tactical-elevated hover:text-tactical-ink"
        >
          Kota Yogyakarta (30 km)
        </button>
      </div>

      {gpsError && (
        <div
          role="alert"
          className="mt-2.5 rounded-md border border-alert-awasEdge bg-alert-awasBg px-3 py-2 text-xs text-alert-awasText"
        >
          Gagal membaca GPS perangkat: {gpsError} Gunakan tombol &quot;Klik Titik Peta&quot; atau tombol uji cepat di atas.
        </div>
      )}

      {!userLocation && !gpsError && !gpsLoading && (
        <p className="mt-2.5 rounded border border-tactical-subtle bg-tactical-canvas px-3 py-2 text-xs text-tactical-muted">
          Belum ada titik lokasi yang dipilih. Tekan &quot;Cek GPS Saya&quot; atau &quot;Klik Titik Peta&quot; untuk memeriksa apakah posisi Anda berada di luar radius bahaya PVMBG.
        </p>
      )}

      {userLocation && assessment && (
        <div
          role="status"
          aria-live="polite"
          className={`mt-2.5 rounded-md border ${bandConfig.border} ${bandConfig.bg} p-2.5 ${bandConfig.text}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-bold">
              <bandConfig.Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{bandConfig.label}</span>
            </div>
            <span className="font-mono text-[11px]">
              LAT {userLocation.latitude.toFixed(4)} | LON{" "}
              {userLocation.longitude.toFixed(4)}
            </span>
          </div>
          <p className="mt-1 text-xs leading-relaxed">{assessment.summaryText}</p>
          <div className="mt-1.5 flex flex-wrap gap-3 font-mono text-[11px]">
            <span>Titik Terdekat: {getHazardTitle(assessment.hazard)}</span>
            <span>Jarak Haversine: {assessment.distanceKm} km</span>
            <span>Radius Resmi: {assessment.hazardRadiusKm} km</span>
          </div>
        </div>
      )}
    </section>
  );
}
