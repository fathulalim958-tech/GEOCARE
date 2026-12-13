"use client";

import React, { useEffect, useState } from "react";
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Compass,
  Gauge,
  MapPin,
  Mountain,
  Plane,
  Route,
  X,
} from "lucide-react";
import type { AircraftMetadataResponse } from "@/app/api/flights/metadata/route";
import type { FlightTrackPoint } from "@/services/flights/trackHistory";
import type { FlightPosition } from "@/types/flights";

interface AircraftDetailPanelProps {
  flight: FlightPosition;
  isNoLongerDetected?: boolean;
  trackPoints: FlightTrackPoint[];
  showFlightRoutes: boolean;
  onToggleRoutes: () => void;
  onClose: () => void;
}

function formatTime(unixSeconds: number | null | undefined): string {
  if (typeof unixSeconds !== "number" || !Number.isFinite(unixSeconds)) {
    return "Tidak tersedia";
  }
  return new Date(unixSeconds * 1000).toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function AircraftDetailPanel({
  flight,
  isNoLongerDetected = false,
  trackPoints,
  showFlightRoutes,
  onToggleRoutes,
  onClose,
}: AircraftDetailPanelProps) {
  const [metadata, setMetadata] = useState<AircraftMetadataResponse | null>(
    null
  );
  const [metaLoading, setMetaLoading] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setMetaLoading(true);
    setMetadata(null);

    const qs = new URLSearchParams({ icao24: flight.icao24 });
    if (flight.callsign) qs.set("callsign", flight.callsign);

    fetch(`/api/flights/metadata?${qs.toString()}`, {
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: AircraftMetadataResponse | null) => {
        if (!controller.signal.aborted) {
          setMetadata(json);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setMetadata(null);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setMetaLoading(false);
        }
      });

    return () => controller.abort();
  }, [flight.icao24, flight.callsign]);

  const altitudeM =
    flight.barometricAltitudeMeters ?? flight.geometricAltitudeMeters;
  const altitudeFt =
    typeof altitudeM === "number" ? Math.round(altitudeM * 3.28084) : null;

  const speedMs = flight.groundSpeedMetersPerSecond;
  const speedKmh =
    typeof speedMs === "number" ? Math.round(speedMs * 3.6) : null;
  const speedKt =
    typeof speedMs === "number" ? Math.round(speedMs * 1.94384) : null;

  const heading = flight.trackDegrees;
  const vRate = flight.verticalRateMetersPerSecond;

  const freshnessBadge = isNoLongerDetected
    ? {
        label: "Data Terakhir",
        cls: "border-slate-600 bg-slate-800 text-slate-300",
      }
    : flight.freshness === "FRESH"
      ? {
          label: "Fresh",
          cls: "border-emerald-500/50 bg-emerald-950/60 text-emerald-300",
        }
      : flight.freshness === "DELAYED"
        ? {
            label: "Delayed",
            cls: "border-amber-500/50 bg-amber-950/60 text-amber-300",
          }
        : {
            label: "Stale",
            cls: "border-rose-500/50 bg-rose-950/60 text-rose-300",
          };

  const flightStateLabel =
    flight.onGround === true
      ? "On-Ground (Di Darat)"
      : flight.onGround === false
        ? "Airborne (Mengudara)"
        : "Status tidak diketahui";

  const hasTrack = trackPoints.length >= 2;
  const firstPoint = trackPoints[0];
  const lastPoint = trackPoints[trackPoints.length - 1];

  return (
    <aside
      aria-label={`Detail pesawat ${flight.callsign ?? flight.icao24}`}
      className="flex max-h-[62dvh] w-full flex-col overflow-hidden rounded-2xl border border-cyan-500/40 bg-[#0B1120]/96 text-tactical-ink shadow-2xl backdrop-blur-md lg:max-h-full lg:h-full"
    >
      {/* Header */}
      <div className="flex shrink-0 items-start justify-between gap-2 border-b border-slate-800 px-4 py-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-cyan-400/40 bg-cyan-950/60 text-cyan-300">
            <Plane className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-bold text-tactical-ink">
              {flight.callsign ?? flight.icao24.toUpperCase()}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              <span className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[10.5px] font-medium text-cyan-200">
                {flightStateLabel}
              </span>
              <span
                className={`rounded border px-1.5 py-0.5 text-[10.5px] font-semibold ${freshnessBadge.cls}`}
              >
                {freshnessBadge.label}
              </span>
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup panel detail pesawat"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-tactical-canvas text-tactical-secondary transition-colors hover:bg-tactical-elevated hover:text-tactical-ink"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Scrollable body */}
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 text-xs">
        {isNoLongerDetected && (
          <div className="rounded-lg border border-amber-500/40 bg-amber-950/30 p-2.5 text-[11.5px] leading-relaxed text-amber-100">
            Pesawat ini tidak lagi terdeteksi pada pembaruan aktif wilayah
            Indonesia. Informasi di bawah merupakan data posisi terakhir.
          </div>
        )}

        {/* A. Identitas Pesawat */}
        <section className="rounded-xl border border-slate-800 bg-tactical-canvas p-3">
          <p className="mb-2 text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
            Identitas Pesawat
          </p>
          <dl className="grid grid-cols-2 gap-2 text-[11.5px]">
            <div>
              <dt className="text-tactical-muted">ICAO24</dt>
              <dd className="font-mono font-semibold uppercase text-tactical-ink">
                {flight.icao24}
              </dd>
            </div>
            <div>
              <dt className="text-tactical-muted">Negara Registrasi</dt>
              <dd className="font-semibold text-tactical-ink">
                {flight.originCountry ?? "Tidak tersedia"}
              </dd>
            </div>
            <div>
              <dt className="text-tactical-muted">Registrasi</dt>
              <dd className="font-mono font-semibold text-tactical-ink">
                {metaLoading
                  ? "Memuat..."
                  : metadata?.aircraft?.registration ?? "Tidak tersedia"}
              </dd>
            </div>
            <div>
              <dt className="text-tactical-muted">Maskapai / Operator</dt>
              <dd className="truncate font-semibold text-tactical-ink">
                {metaLoading
                  ? "Memuat..."
                  : metadata?.route?.airlineName ??
                    metadata?.aircraft?.registeredOwner ??
                    "Tidak tersedia"}
              </dd>
            </div>
            <div className="col-span-2">
              <dt className="text-tactical-muted">Nama / Tipe Pesawat</dt>
              <dd className="font-semibold text-cyan-200">
                {metaLoading
                  ? "Mencari data pesawat..."
                  : metadata?.aircraft?.type
                    ? [
                        metadata.aircraft.manufacturer,
                        metadata.aircraft.type,
                      ]
                        .filter(Boolean)
                        .join(" ")
                    : "Tidak tersedia"}
              </dd>
            </div>
          </dl>
        </section>

        {/* Asal & Tujuan Penerbangan */}
        <section className="rounded-xl border border-slate-800 bg-tactical-canvas p-3">
          <p className="mb-2 text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
            Rute Asal &amp; Tujuan
          </p>
          {metaLoading ? (
            <p className="text-[11.5px] text-tactical-muted">
              Mencari informasi rute dari adsbdb.com...
            </p>
          ) : metadata?.route?.origin || metadata?.route?.destination ? (
            <div className="flex items-center justify-between gap-2 text-[11.5px]">
              <div className="min-w-0 flex-1">
                <p className="font-mono text-sm font-bold text-emerald-300">
                  {metadata.route.origin?.iata ??
                    metadata.route.origin?.icao ??
                    "—"}
                </p>
                <p className="truncate font-medium text-tactical-ink">
                  {metadata.route.origin?.municipality ??
                    metadata.route.origin?.name ??
                    "Tidak tersedia"}
                </p>
                <p className="truncate text-[10px] text-tactical-muted">
                  {metadata.route.origin?.country ?? ""}
                </p>
              </div>
              <ArrowRight
                className="h-4 w-4 shrink-0 text-cyan-400"
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1 text-right">
                <p className="font-mono text-sm font-bold text-sky-300">
                  {metadata.route.destination?.iata ??
                    metadata.route.destination?.icao ??
                    "—"}
                </p>
                <p className="truncate font-medium text-tactical-ink">
                  {metadata.route.destination?.municipality ??
                    metadata.route.destination?.name ??
                    "Tidak tersedia"}
                </p>
                <p className="truncate text-[10px] text-tactical-muted">
                  {metadata.route.destination?.country ?? ""}
                </p>
              </div>
            </div>
          ) : (
            <p className="text-[11.5px] text-tactical-muted">
              Rute asal &amp; tujuan tidak tersedia pada database adsbdb.com
              untuk callsign ini.
            </p>
          )}
        </section>

        {/* B. Data Penerbangan */}
        <section>
          <p className="mb-1.5 text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
            Data Penerbangan
          </p>
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl border border-slate-800 bg-tactical-canvas p-2.5">
              <p className="flex items-center gap-1 text-[10.5px] text-tactical-muted">
                <Mountain className="h-3 w-3 text-cyan-400" aria-hidden="true" />
                <span>Ketinggian</span>
              </p>
              <p className="mt-0.5 font-mono text-[13px] font-bold text-tactical-ink">
                {altitudeM !== null
                  ? `${Math.round(altitudeM).toLocaleString("id-ID")} m`
                  : "Tidak tersedia"}
              </p>
              {altitudeFt !== null && (
                <p className="text-[10.5px] text-tactical-muted">
                  ≈ {altitudeFt.toLocaleString("id-ID")} ft
                </p>
              )}
            </div>

            <div className="rounded-xl border border-slate-800 bg-tactical-canvas p-2.5">
              <p className="flex items-center gap-1 text-[10.5px] text-tactical-muted">
                <Gauge className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                <span>Kecepatan</span>
              </p>
              <p className="mt-0.5 font-mono text-[13px] font-bold text-tactical-ink">
                {speedKmh !== null ? `${speedKmh} km/jam` : "Tidak tersedia"}
              </p>
              {speedKt !== null && (
                <p className="text-[10.5px] text-tactical-muted">
                  ≈ {speedKt} kt
                </p>
              )}
            </div>

            <div className="rounded-xl border border-slate-800 bg-tactical-canvas p-2.5">
              <p className="flex items-center gap-1 text-[10.5px] text-tactical-muted">
                <Compass className="h-3 w-3 text-teal-400" aria-hidden="true" />
                <span>Heading</span>
              </p>
              <p className="mt-0.5 font-mono text-[13px] font-bold text-tactical-ink">
                {heading !== null ? `${heading}°` : "Tidak tersedia"}
              </p>
            </div>

            <div className="rounded-xl border border-slate-800 bg-tactical-canvas p-2.5">
              <p className="flex items-center gap-1 text-[10.5px] text-tactical-muted">
                {typeof vRate === "number" && vRate > 0.2 ? (
                  <ArrowUpRight className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                ) : typeof vRate === "number" && vRate < -0.2 ? (
                  <ArrowDownRight className="h-3 w-3 text-amber-400" aria-hidden="true" />
                ) : (
                  <ArrowRight className="h-3 w-3 text-slate-400" aria-hidden="true" />
                )}
                <span>Vertical Rate</span>
              </p>
              <p className="mt-0.5 font-mono text-[13px] font-bold text-tactical-ink">
                {typeof vRate === "number"
                  ? `${vRate > 0 ? "+" : ""}${vRate.toFixed(1)} m/dtk`
                  : "Tidak tersedia"}
              </p>
              {typeof vRate === "number" && (
                <p className="text-[10.5px] text-tactical-muted">
                  {vRate > 0.2 ? "Naik" : vRate < -0.2 ? "Turun" : "Datar"}
                </p>
              )}
            </div>
          </div>
        </section>

        {/* Posisi & Waktu */}
        <section className="rounded-xl border border-slate-800 bg-tactical-canvas p-3">
          <p className="mb-2 flex items-center gap-1 text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
            <MapPin className="h-3 w-3 text-sky-400" aria-hidden="true" />
            <span>Posisi Terakhir</span>
          </p>
          <dl className="grid grid-cols-2 gap-2 text-[11.5px]">
            <div>
              <dt className="text-tactical-muted">Latitude</dt>
              <dd className="font-mono font-semibold text-tactical-ink">
                {flight.latitude.toFixed(5)}°
              </dd>
            </div>
            <div>
              <dt className="text-tactical-muted">Longitude</dt>
              <dd className="font-mono font-semibold text-tactical-ink">
                {flight.longitude.toFixed(5)}°
              </dd>
            </div>
            <div>
              <dt className="text-tactical-muted">Waktu Posisi</dt>
              <dd className="font-mono text-tactical-ink">
                {formatTime(flight.positionTime)}
              </dd>
            </div>
            <div>
              <dt className="text-tactical-muted">Usia Posisi</dt>
              <dd className="font-mono text-tactical-ink">
                {flight.positionAgeSeconds} dtk
              </dd>
            </div>
          </dl>
        </section>

        {/* C. Jalur Penerbangan */}
        <section className="rounded-xl border border-slate-800 bg-tactical-canvas p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="flex items-center gap-1 text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
              <Route className="h-3 w-3 text-cyan-400" aria-hidden="true" />
              <span>Jalur Penerbangan</span>
            </p>
            <button
              type="button"
              onClick={onToggleRoutes}
              className={`rounded-md border px-2 py-0.5 text-[10.5px] font-semibold transition-colors ${
                showFlightRoutes
                  ? "border-cyan-400/60 bg-cyan-950/60 text-cyan-200"
                  : "border-slate-700 bg-tactical-panel text-slate-300 hover:text-white"
              }`}
            >
              {showFlightRoutes ? "Sembunyikan Jalur" : "Tampilkan Jalur"}
            </button>
          </div>

          {hasTrack ? (
            <div className="space-y-1 text-[11.5px] text-tactical-secondary">
              <p>
                Status: <strong className="text-emerald-300">Tersedia</strong>{" "}
                ({trackPoints.length} waypoint)
              </p>
              <p>
                Awal: <span className="font-mono">{formatTime(firstPoint?.positionTime)}</span> ·{" "}
                Akhir: <span className="font-mono">{formatTime(lastPoint?.positionTime)}</span>
              </p>
              <p className="text-[10.5px] text-tactical-muted">
                Sumber: Live Position History (OpenSky ADS-B)
              </p>
            </div>
          ) : (
            <p className="text-[11.5px] leading-relaxed text-tactical-muted">
              Sistem sedang mengumpulkan riwayat posisi pesawat ini (tersimpan{" "}
              {trackPoints.length} titik). Garis proyeksi di peta bersifat
              estimasi arah ADS-B.
            </p>
          )}
        </section>

        {/* Sumber Data */}
        <p className="text-[10.5px] leading-relaxed text-tactical-muted">
          Sumber data: <strong>OpenSky Network (ADS-B)</strong> untuk posisi
          langsung dan <strong>adsbdb.com</strong> untuk metadata tipe pesawat
          &amp; rute (jika tercatat).
        </p>
      </div>
    </aside>
  );
}
