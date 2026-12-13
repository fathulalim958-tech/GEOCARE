"use client";

import React from "react";
import { Crosshair, Database, RefreshCw } from "lucide-react";
import type {
  AutoGeographicData,
  EarthquakeInput,
  EarthquakeSoilType,
  LandslideDisturbance,
  LandslideDrainage,
  LandslideInput,
  LandslideLandCover,
  LandslideSoilType,
  TsunamiDeformationLevel,
  TsunamiInput,
} from "@/services/simulator/types";

export interface GeoPreviewData extends AutoGeographicData {
  estimatedSlopeDeg?: number | null;
}

interface HybridParameterPanelProps {
  hazardType: "earthquake" | "tsunami" | "landslide";
  pickPointMode: boolean;
  onTogglePickPoint: () => void;
  geoPreview: GeoPreviewData | null;
  geoPreviewLoading: boolean;
  onRefreshGeoPreview: () => void;
  eqInput: EarthquakeInput;
  onChangeEq: (next: EarthquakeInput) => void;
  tsuInput: TsunamiInput;
  onChangeTsu: (next: TsunamiInput) => void;
  lsInput: LandslideInput;
  onChangeLs: (next: LandslideInput) => void;
}

export function HybridParameterPanel({
  hazardType,
  pickPointMode,
  onTogglePickPoint,
  geoPreview,
  geoPreviewLoading,
  onRefreshGeoPreview,
  eqInput,
  onChangeEq,
  tsuInput,
  onChangeTsu,
  lsInput,
  onChangeLs,
}: HybridParameterPanelProps) {
  const lat =
    hazardType === "earthquake"
      ? eqInput.latitude
      : hazardType === "tsunami"
        ? tsuInput.latitude
        : lsInput.latitude;
  const lng =
    hazardType === "earthquake"
      ? eqInput.longitude
      : hazardType === "tsunami"
        ? tsuInput.longitude
        : lsInput.longitude;

  const updateCoords = (nextLat: number, nextLng: number) => {
    if (hazardType === "earthquake") {
      onChangeEq({ ...eqInput, latitude: nextLat, longitude: nextLng });
    } else if (hazardType === "tsunami") {
      onChangeTsu({ ...tsuInput, latitude: nextLat, longitude: nextLng });
    } else {
      onChangeLs({ ...lsInput, latitude: nextLat, longitude: nextLng });
    }
  };

  return (
    <div className="space-y-3">
      {/* Shared Map Point Picker + Coordinate Inputs */}
      <div className="space-y-2 rounded-lg border border-slate-800 bg-tactical-canvas/80 p-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-tactical-secondary">
            {hazardType === "earthquake"
              ? "Koordinat Episentrum"
              : hazardType === "tsunami"
                ? "Koordinat Sumber Gempa"
                : "Koordinat Pusat Analisis"}
          </span>
          <button
            type="button"
            onClick={onTogglePickPoint}
            aria-pressed={pickPointMode}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors ${
              pickPointMode
                ? "border-emerald-400 bg-emerald-950/70 text-emerald-300"
                : "border-slate-700 bg-tactical-panel text-tactical-ink hover:border-teal-400"
            }`}
          >
            <Crosshair className="h-3 w-3" aria-hidden="true" />
            <span>{pickPointMode ? "Klik Peta Aktif" : "Pilih di Peta"}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label
              htmlFor="hybrid-lat"
              className="block text-[10.5px] text-tactical-muted"
            >
              Latitude (-15 s/d 10)
            </label>
            <input
              id="hybrid-lat"
              type="number"
              step="0.001"
              min={-15}
              max={10}
              value={lat}
              onChange={(e) => updateCoords(Number(e.target.value), lng)}
              className="mt-0.5 w-full rounded-md border border-slate-700 bg-tactical-panel px-2 py-1 font-mono text-xs text-tactical-ink"
            />
          </div>
          <div>
            <label
              htmlFor="hybrid-lng"
              className="block text-[10.5px] text-tactical-muted"
            >
              Longitude (90 s/d 145)
            </label>
            <input
              id="hybrid-lng"
              type="number"
              step="0.001"
              min={90}
              max={145}
              value={lng}
              onChange={(e) => updateCoords(lat, Number(e.target.value))}
              className="mt-0.5 w-full rounded-md border border-slate-700 bg-tactical-panel px-2 py-1 font-mono text-xs text-tactical-ink"
            />
          </div>
        </div>
      </div>

      {/* Automatic Geographic Data Indicator */}
      <div className="rounded-lg border border-teal-500/30 bg-teal-950/20 p-2.5 text-[11px]">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 font-semibold text-teal-300">
            <Database className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Data Geografis Otomatis</span>
          </span>
          <button
            type="button"
            onClick={onRefreshGeoPreview}
            disabled={geoPreviewLoading}
            className="inline-flex items-center gap-1 text-[10.5px] font-medium text-teal-300 hover:underline disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3 w-3 ${geoPreviewLoading ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            <span>Muat</span>
          </button>
        </div>

        {geoPreviewLoading ? (
          <p className="mt-1 text-tactical-muted">
            Mengambil elevasi DEM, hujan 24 jam, &amp; data PVMBG...
          </p>
        ) : geoPreview ? (
          <div className="mt-1.5 space-y-0.5 text-tactical-secondary">
            <p>
              Wilayah: <strong className="text-tactical-ink">{geoPreview.locationName}</strong>
            </p>
            <p>
              Elevasi DEM:{" "}
              <strong>
                {geoPreview.elevationM !== null
                  ? `${geoPreview.elevationM} mdpl`
                  : "Tidak tersedia"}
              </strong>
              {hazardType === "landslide" &&
                typeof geoPreview.estimatedSlopeDeg === "number" && (
                  <> · Lereng DEM: <strong>{geoPreview.estimatedSlopeDeg}°</strong></>
                )}
            </p>
            {hazardType === "landslide" && (
              <p>
                Hujan 24 jam aktual:{" "}
                <strong>
                  {geoPreview.rainfall24hMm !== null
                    ? `${geoPreview.rainfall24hMm} mm`
                    : "Tidak tersedia"}
                </strong>
              </p>
            )}
            {hazardType === "tsunami" && (
              <p className="text-amber-200/90">
                Batimetri laut: <strong>Belum tersedia</strong> (Tier 1 aktif)
              </p>
            )}
          </div>
        ) : (
          <p className="mt-1 text-tactical-muted">
            Pilih lokasi untuk memuat data geografis otomatis.
          </p>
        )}
      </div>

      {/* EARTHQUAKE PARAMETERS */}
      {hazardType === "earthquake" && (
        <div className="space-y-3">
          <div>
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="eq-mw" className="font-semibold text-tactical-secondary">
                Magnitudo (Mw)
              </label>
              <span className="font-mono font-bold text-purple-300">
                Mw {eqInput.magnitude.toFixed(1)}
              </span>
            </div>
            <input
              id="eq-mw"
              type="range"
              min={3.0}
              max={9.0}
              step={0.1}
              value={eqInput.magnitude}
              onChange={(e) =>
                onChangeEq({ ...eqInput, magnitude: Number(e.target.value) })
              }
              className="mt-1 w-full accent-purple-400"
            />
            <div className="flex justify-between text-[10px] text-tactical-muted">
              <span>3.0 Mw</span>
              <span>9.0 Mw</span>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="eq-depth" className="font-semibold text-tactical-secondary">
                Kedalaman Hiposentrum
              </label>
              <span className="font-mono font-bold text-purple-300">
                {eqInput.depthKm} km
              </span>
            </div>
            <input
              id="eq-depth"
              type="range"
              min={0}
              max={300}
              step={5}
              value={eqInput.depthKm}
              onChange={(e) =>
                onChangeEq({ ...eqInput, depthKm: Number(e.target.value) })
              }
              className="mt-1 w-full accent-purple-400"
            />
            <p className="mt-0.5 text-[10.5px] text-tactical-muted">
              &lt; 30 km memakai atenuasi kerak dangkal; ≥ 30 km memakai Youngs et al. (1997) subduksi.
            </p>
          </div>

          <div>
            <label
              htmlFor="eq-soil"
              className="block text-xs font-semibold text-tactical-secondary"
            >
              Jenis Tanah / Kondisi Situs (SNI 1726)
            </label>
            <select
              id="eq-soil"
              value={eqInput.soilType}
              onChange={(e) =>
                onChangeEq({
                  ...eqInput,
                  soilType: e.target.value as EarthquakeSoilType,
                })
              }
              className="mt-1 min-h-[38px] w-full rounded-lg border border-tactical-border bg-tactical-canvas px-2.5 py-1.5 text-xs text-tactical-ink"
            >
              <option value="hard">Keras / Batuan (F_pga = 1.0)</option>
              <option value="medium">Sedang (Amplifikasi moderat)</option>
              <option value="soft">Lunak / Aluvial (Amplifikasi tinggi)</option>
            </select>
          </div>
        </div>
      )}

      {/* TSUNAMI PARAMETERS */}
      {hazardType === "tsunami" && (
        <div className="space-y-3">
          <div>
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="tsu-mw" className="font-semibold text-tactical-secondary">
                Magnitudo Gempa Pemicu (Mw)
              </label>
              <span className="font-mono font-bold text-sky-300">
                Mw {tsuInput.magnitude.toFixed(1)}
              </span>
            </div>
            <input
              id="tsu-mw"
              type="range"
              min={5.0}
              max={9.0}
              step={0.1}
              value={tsuInput.magnitude}
              onChange={(e) =>
                onChangeTsu({ ...tsuInput, magnitude: Number(e.target.value) })
              }
              className="mt-1 w-full accent-sky-400"
            />
            <div className="flex justify-between text-[10px] text-tactical-muted">
              <span>5.0 Mw</span>
              <span>9.0 Mw</span>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="tsu-depth" className="font-semibold text-tactical-secondary">
                Kedalaman Gempa
              </label>
              <span className="font-mono font-bold text-sky-300">
                {tsuInput.depthKm} km
              </span>
            </div>
            <input
              id="tsu-depth"
              type="range"
              min={0}
              max={100}
              step={5}
              value={tsuInput.depthKm}
              onChange={(e) =>
                onChangeTsu({ ...tsuInput, depthKm: Number(e.target.value) })
              }
              className="mt-1 w-full accent-sky-400"
            />
          </div>

          <div>
            <label
              htmlFor="tsu-def"
              className="block text-xs font-semibold text-tactical-secondary"
            >
              Perkiraan Deformasi Dasar Laut (Skenario)
            </label>
            <select
              id="tsu-def"
              value={tsuInput.deformation}
              onChange={(e) =>
                onChangeTsu({
                  ...tsuInput,
                  deformation: e.target.value as TsunamiDeformationLevel,
                })
              }
              className="mt-1 min-h-[38px] w-full rounded-lg border border-tactical-border bg-tactical-canvas px-2.5 py-1.5 text-xs text-tactical-ink"
            >
              <option value="unknown">Tidak diketahui</option>
              <option value="low">Rendah</option>
              <option value="moderate">Sedang</option>
              <option value="high">Tinggi</option>
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="tsu-wave" className="font-semibold text-tactical-secondary">
                Tinggi Gelombang Awal Skenario (Opsional)
              </label>
              <span className="font-mono text-sky-300">
                {tsuInput.initialWaveHeightM ?? 0} m
              </span>
            </div>
            <input
              id="tsu-wave"
              type="number"
              min={0}
              max={30}
              step={0.5}
              value={tsuInput.initialWaveHeightM ?? 0}
              onChange={(e) =>
                onChangeTsu({
                  ...tsuInput,
                  initialWaveHeightM: Number(e.target.value),
                })
              }
              className="mt-1 w-full rounded-lg border border-tactical-border bg-tactical-canvas px-2.5 py-1.5 font-mono text-xs text-tactical-ink"
            />
            <p className="mt-0.5 text-[10.5px] text-tactical-muted">
              Diperlakukan murni sebagai input asumsi skenario, bukan nilai aktual.
            </p>
          </div>
        </div>
      )}

      {/* LANDSLIDE PARAMETERS */}
      {hazardType === "landslide" && (
        <div className="space-y-2.5">
          <div>
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="ls-rain" className="font-semibold text-tactical-secondary">
                Curah Hujan (mm / 24 jam) · Bobot 25%
              </label>
              <span className="font-mono font-bold text-amber-300">
                {lsInput.rainfallMm24h} mm
              </span>
            </div>
            <input
              id="ls-rain"
              type="range"
              min={0}
              max={500}
              step={5}
              value={lsInput.rainfallMm24h}
              onChange={(e) =>
                onChangeLs({ ...lsInput, rainfallMm24h: Number(e.target.value) })
              }
              className="mt-1 w-full accent-amber-400"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="ls-slope" className="font-semibold text-tactical-secondary">
                Kemiringan Lereng (°) · Bobot 25%
              </label>
              <span className="font-mono font-bold text-amber-300">
                {lsInput.slopeDeg}°
              </span>
            </div>
            <input
              id="ls-slope"
              type="range"
              min={0}
              max={90}
              step={1}
              value={lsInput.slopeDeg}
              onChange={(e) =>
                onChangeLs({ ...lsInput, slopeDeg: Number(e.target.value) })
              }
              className="mt-1 w-full accent-amber-400"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="ls-soil" className="block text-[11px] font-semibold text-tactical-secondary">
                Jenis Tanah (20%)
              </label>
              <select
                id="ls-soil"
                value={lsInput.soilType}
                onChange={(e) =>
                  onChangeLs({
                    ...lsInput,
                    soilType: e.target.value as LandslideSoilType,
                  })
                }
                className="mt-0.5 w-full rounded-lg border border-tactical-border bg-tactical-canvas px-2 py-1.5 text-xs text-tactical-ink"
              >
                <option value="clay">Lempung</option>
                <option value="silt">Lanau</option>
                <option value="sand">Pasir</option>
                <option value="mixed">Campuran</option>
                <option value="rocky">Berbatu</option>
              </select>
            </div>
            <div>
              <label htmlFor="ls-cover" className="block text-[11px] font-semibold text-tactical-secondary">
                Tutupan Lahan (15%)
              </label>
              <select
                id="ls-cover"
                value={lsInput.landCover}
                onChange={(e) =>
                  onChangeLs({
                    ...lsInput,
                    landCover: e.target.value as LandslideLandCover,
                  })
                }
                className="mt-0.5 w-full rounded-lg border border-tactical-border bg-tactical-canvas px-2 py-1.5 text-xs text-tactical-ink"
              >
                <option value="forest">Hutan</option>
                <option value="plantation">Perkebunan</option>
                <option value="agriculture">Pertanian</option>
                <option value="settlement">Permukiman</option>
                <option value="bare">Lahan Terbuka</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="ls-drain" className="block text-[11px] font-semibold text-tactical-secondary">
                Drainase (10%)
              </label>
              <select
                id="ls-drain"
                value={lsInput.drainage}
                onChange={(e) =>
                  onChangeLs({
                    ...lsInput,
                    drainage: e.target.value as LandslideDrainage,
                  })
                }
                className="mt-0.5 w-full rounded-lg border border-tactical-border bg-tactical-canvas px-2 py-1.5 text-xs text-tactical-ink"
              >
                <option value="good">Baik</option>
                <option value="moderate">Sedang</option>
                <option value="poor">Buruk</option>
              </select>
            </div>
            <div>
              <label htmlFor="ls-dist" className="block text-[11px] font-semibold text-tactical-secondary">
                Gangguan Lereng (5%)
              </label>
              <select
                id="ls-dist"
                value={lsInput.disturbance}
                onChange={(e) =>
                  onChangeLs({
                    ...lsInput,
                    disturbance: e.target.value as LandslideDisturbance,
                  })
                }
                className="mt-0.5 w-full rounded-lg border border-tactical-border bg-tactical-canvas px-2 py-1.5 text-xs text-tactical-ink"
              >
                <option value="none">Tidak ada</option>
                <option value="moderate">Sedang</option>
                <option value="high">Tinggi</option>
              </select>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
