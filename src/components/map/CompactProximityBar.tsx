"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  Check,
  ChevronUp,
  Copy,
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
  krbResult,
  krbLoading,
  gpsLoading,
  gpsError,
  pickLocationMode,
  onRequestGps,
  onTogglePickMode,
  onApplyPresetLocation,
  onClearLocation,
}: CompactProximityBarProps) {
  const [presetsOpen, setPresetsOpen] = useState(false);
  const [auditCopied, setAuditCopied] = useState(false);

  const handleCopyAuditSummary = async () => {
    if (!userLocation || !krbResult) return;
    const region =
      [krbResult.kabKota, krbResult.provinsi].filter(Boolean).join(", ") ||
      "Indonesia";
    const volcanoText = krbResult.volcanoKrb
      ? `${krbResult.volcanoKrb.name} (Tingkat ${krbResult.volcanoKrb.krbLevel})`
      : "Di luar KRB";
    const landslideText = krbResult.groundMovementZone
      ? `${krbResult.groundMovementZone.level} (${krbResult.groundMovementZone.area})`
      : "Di luar zona";
    const quakeText = krbResult.earthquakeKrb
      ? krbResult.earthquakeKrb.className
      : "Di luar KRB";
    const tsunamiText = krbResult.tsunamiKrb
      ? krbResult.tsunamiKrb.level
      : "Di luar KRB";

    const lines = [
      `AUDIT RISIKO LOKASI GEOCARE (PVMBG)`,
      `Koordinat: ${userLocation.latitude.toFixed(5)}, ${userLocation.longitude.toFixed(5)}`,
      `Wilayah: ${region}`,
      `- KRB Gunung Api: ${volcanoText}`,
      `- Zona Gerakan Tanah: ${landslideText}`,
      `- KRB Gempa Bumi: ${quakeText}`,
      `- KRB Tsunami: ${tsunamiText}`,
    ];
    if (assessment) {
      lines.push(
        `- Bahaya Terdekat: ${getHazardTitle(assessment.hazard)} (${assessment.distanceKm.toFixed(1)} km)`
      );
    }

    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setAuditCopied(true);
      setTimeout(() => setAuditCopied(false), 2000);
    } catch {
      // Ignore clipboard errors in restricted contexts
    }
  };

  useEffect(() => {
    if (!presetsOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setPresetsOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [presetsOpen]);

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
      {presetsOpen && (
        <div
          role="dialog"
          aria-label="Pilih titik simulasi lokasi"
          className="mb-2 w-full max-w-md rounded-xl border border-slate-700/90 bg-tactical-panel p-3 shadow-2xl"
        >
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[13px] font-semibold text-tactical-ink">
              Uji Cepat Simulasi Jarak Haversine
            </span>
            <button
              type="button"
              onClick={() => setPresetsOpen(false)}
              aria-label="Tutup menu titik simulasi"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-tactical-border bg-tactical-canvas text-tactical-secondary hover:bg-tactical-elevated"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => {
                onApplyPresetLocation({ latitude: -7.575, longitude: 110.442 });
                setPresetsOpen(false);
              }}
              className="min-h-[44px] rounded-lg border border-tactical-border bg-tactical-canvas px-3 py-2 text-left text-[13px] font-medium text-tactical-secondary hover:bg-tactical-elevated hover:text-tactical-ink"
            >
              Lereng Merapi (3.8 km)
            </button>
            <button
              type="button"
              onClick={() => {
                onApplyPresetLocation({ latitude: -8.562, longitude: 122.731 });
                setPresetsOpen(false);
              }}
              className="min-h-[44px] rounded-lg border border-tactical-border bg-tactical-canvas px-3 py-2 text-left text-[13px] font-medium text-tactical-secondary hover:bg-tactical-elevated hover:text-tactical-ink"
            >
              Wulanggitang (5.5 km)
            </button>
            <button
              type="button"
              onClick={() => {
                onApplyPresetLocation({ latitude: -7.797, longitude: 110.369 });
                setPresetsOpen(false);
              }}
              className="min-h-[44px] rounded-lg border border-tactical-border bg-tactical-canvas px-3 py-2 text-left text-[13px] font-medium text-tactical-secondary hover:bg-tactical-elevated hover:text-tactical-ink"
            >
              Kota Yogyakarta (30 km)
            </button>
          </div>

          {userLocation && (
            <div className="mt-3 rounded-lg border border-slate-800 bg-tactical-canvas p-3 text-xs leading-relaxed text-tactical-secondary">
              <div className="flex items-center justify-between gap-2">
                <div className="font-semibold text-tactical-ink">
                  Audit Risiko Lokasi (Site Risk Screener)
                </div>
                {krbResult && krbResult.upstreamStatus !== "UNAVAILABLE_FALLBACK" && (
                  <button
                    type="button"
                    onClick={() => void handleCopyAuditSummary()}
                    className="inline-flex items-center gap-1 rounded-md border border-tactical-border bg-tactical-panel px-2 py-1 text-[11px] font-medium text-tactical-ink hover:bg-tactical-elevated"
                    aria-label="Salin ringkasan audit risiko lokasi"
                  >
                    {auditCopied ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                        <span>Tersalin</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3 text-tactical-accent" aria-hidden="true" />
                        <span>Salin Audit</span>
                      </>
                    )}
                  </button>
                )}
              </div>
              {krbLoading ? (
                <p className="mt-1 text-tactical-muted">
                  Memeriksa poligon KRB resmi untuk koordinat Anda...
                </p>
              ) : krbResult && krbResult.upstreamStatus !== "UNAVAILABLE_FALLBACK" ? (
                <div className="mt-1.5 space-y-1.5">
                  {(krbResult.kabKota || krbResult.provinsi) && (
                    <p className="text-tactical-muted">
                      Wilayah: {[krbResult.kabKota, krbResult.provinsi].filter(Boolean).join(", ")}
                    </p>
                  )}
                  <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                    <div
                      className={`rounded-md border px-2 py-1 ${
                        krbResult.volcanoKrb
                          ? "border-alert-siagaEdge/60 bg-alert-siagaBg/40 text-alert-siagaText"
                          : "border-slate-700/80 bg-tactical-panel/70 text-tactical-muted"
                      }`}
                    >
                      <span className="block font-semibold">KRB Gunung Api</span>
                      <span className="truncate block">
                        {krbResult.volcanoKrb
                          ? `Tk. ${krbResult.volcanoKrb.krbLevel} (${krbResult.volcanoKrb.name})`
                          : "Di luar KRB"}
                      </span>
                    </div>
                    <div
                      className={`rounded-md border px-2 py-1 ${
                        krbResult.groundMovementZone
                          ? "border-alert-waspadaEdge/60 bg-alert-waspadaBg/40 text-alert-waspadaText"
                          : "border-slate-700/80 bg-tactical-panel/70 text-tactical-muted"
                      }`}
                    >
                      <span className="block font-semibold">Gerakan Tanah</span>
                      <span className="truncate block">
                        {krbResult.groundMovementZone
                          ? krbResult.groundMovementZone.level
                          : "Di luar zona"}
                      </span>
                    </div>
                    <div
                      className={`rounded-md border px-2 py-1 ${
                        krbResult.earthquakeKrb
                          ? "border-alert-siagaEdge/60 bg-alert-siagaBg/40 text-alert-siagaText"
                          : "border-slate-700/80 bg-tactical-panel/70 text-tactical-muted"
                      }`}
                    >
                      <span className="block font-semibold">KRB Gempa</span>
                      <span className="truncate block">
                        {krbResult.earthquakeKrb
                          ? krbResult.earthquakeKrb.className
                          : "Di luar KRB"}
                      </span>
                    </div>
                    <div
                      className={`rounded-md border px-2 py-1 ${
                        krbResult.tsunamiKrb
                          ? "border-sky-500/60 bg-sky-950/50 text-sky-200"
                          : "border-slate-700/80 bg-tactical-panel/70 text-tactical-muted"
                      }`}
                    >
                      <span className="block font-semibold">KRB Tsunami</span>
                      <span className="truncate block">
                        {krbResult.tsunamiKrb
                          ? krbResult.tsunamiKrb.level
                          : "Di luar KRB"}
                      </span>
                    </div>
                  </div>
                  {krbResult.volcanoAdvisory && (
                    <p className="text-alert-waspadaText">
                      Catatan Pemodelan: {krbResult.volcanoAdvisory.remark}
                    </p>
                  )}
                </div>
              ) : (
                <p className="mt-1 text-tactical-muted">
                  Layanan poligon KRB tidak tersedia sementara; jarak Haversine lokal tetap aktif.
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {gpsError && (
        <div
          role="alert"
          className="mb-2 rounded-lg border border-alert-awasEdge bg-alert-awasBg px-3.5 py-2 text-[13px] text-alert-awasText shadow-lg"
        >
          {gpsError} Gunakan tombol &quot;Klik Peta&quot; atau &quot;Uji Lokasi&quot;.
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

          <button
            type="button"
            onClick={() => setPresetsOpen((prev) => !prev)}
            aria-expanded={presetsOpen}
            className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-tactical-border bg-tactical-canvas px-2.5 py-1.5 text-[13px] font-medium text-tactical-secondary hover:bg-tactical-elevated hover:text-tactical-ink"
          >
            <span>Uji Lokasi</span>
            <ChevronUp
              className={`h-3.5 w-3.5 transition-transform ${
                presetsOpen ? "rotate-180" : ""
              }`}
              aria-hidden="true"
            />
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
