"use client";

import React from "react";
import {
  AlertTriangle,
  Bookmark,
  Check,
  History,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import type {
  HybridSimulationResult,
  SimulationHistoryRecord,
} from "@/services/simulator/types";

interface HybridResultPanelProps {
  result: HybridSimulationResult | null;
  loading: boolean;
  onRerun: () => void;
  onSaveHistory: () => void;
  savingHistory: boolean;
  savedJustNow: boolean;
  historyOpen: boolean;
  onToggleHistory: () => void;
  historyItems: SimulationHistoryRecord[];
  onLoadHistory: (rec: SimulationHistoryRecord) => void;
  onDeleteHistory: (id: string) => void;
}

export function HybridResultPanel({
  result,
  loading,
  onRerun,
  onSaveHistory,
  savingHistory,
  savedJustNow,
  historyOpen,
  onToggleHistory,
  historyItems,
  onLoadHistory,
  onDeleteHistory,
}: HybridResultPanelProps) {
  return (
    <div className="space-y-3">
      {/* Top Action Bar: Simpan Hasil & Riwayat */}
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <h2 className="text-sm font-bold text-tactical-ink">
          Hasil Simulasi Hybrid
        </h2>
        <div className="flex items-center gap-1.5">
          {result && (
            <>
              <button
                type="button"
                onClick={onRerun}
                disabled={loading}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-tactical-canvas px-2 py-1 text-[11px] font-medium text-tactical-secondary hover:bg-tactical-elevated hover:text-tactical-ink disabled:opacity-50"
                title="Simulasi Ulang"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                <span>Ulang</span>
              </button>
              <button
                type="button"
                onClick={onSaveHistory}
                disabled={savingHistory}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/50 bg-emerald-950/50 px-2 py-1 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-900/60 disabled:opacity-50"
              >
                {savedJustNow ? (
                  <>
                    <Check className="h-3 w-3" aria-hidden="true" />
                    <span>Tersimpan</span>
                  </>
                ) : (
                  <>
                    <Bookmark className="h-3 w-3" aria-hidden="true" />
                    <span>Simpan</span>
                  </>
                )}
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onToggleHistory}
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors ${
              historyOpen
                ? "border-teal-400 bg-teal-950/60 text-teal-200"
                : "border-slate-700 bg-tactical-canvas text-tactical-secondary hover:bg-tactical-elevated"
            }`}
          >
            <History className="h-3 w-3" aria-hidden="true" />
            <span>Riwayat ({historyItems.length})</span>
          </button>
        </div>
      </div>

      {/* Saved Simulation History Drawer */}
      {historyOpen && (
        <div className="rounded-xl border border-teal-500/40 bg-tactical-canvas p-3 text-xs">
          <p className="mb-2 font-semibold text-teal-300">
            Riwayat Simulasi Tersimpan (Reproducible)
          </p>
          {historyItems.length === 0 ? (
            <p className="text-[11.5px] text-tactical-muted">
              Belum ada hasil simulasi tersimpan. Tekan <strong>Simpan</strong>{" "}
              setelah menjalankan simulasi.
            </p>
          ) : (
            <ul className="max-h-48 space-y-1.5 overflow-y-auto pr-1">
              {historyItems.map((item) => (
                <li
                  key={item.id}
                  className="flex items-start justify-between gap-2 rounded-lg border border-slate-800 bg-tactical-panel p-2"
                >
                  <button
                    type="button"
                    onClick={() => onLoadHistory(item)}
                    className="min-w-0 flex-1 text-left hover:opacity-90"
                  >
                    <p className="truncate font-semibold text-tactical-ink">
                      {item.summaryHeadline}
                    </p>
                    <p className="truncate text-[10.5px] text-tactical-muted">
                      {item.locationName} ·{" "}
                      {new Date(item.createdAt).toLocaleString("id-ID")}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteHistory(item.id)}
                    aria-label="Hapus riwayat simulasi"
                    className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {!result && !loading && (
        <p className="text-[12.5px] leading-relaxed text-tactical-muted">
          Pilih lokasi di peta, atur parameter di panel kiri, lalu tekan{" "}
          <strong>Mulai Simulasi</strong> untuk menghitung estimasi dampak dan
          menampilkannya pada peta.
        </p>
      )}

      {/* EARTHQUAKE RESULT */}
      {result && result.hazardType === "earthquake" && (
        <div className="space-y-3 text-[12.5px]">
          <div className="rounded-lg border border-purple-500/40 bg-tactical-canvas p-3">
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-purple-300">
              Simulasi Gempa Bumi · {result.gmpeModelName}
            </p>
            <p className="mt-0.5 font-bold text-tactical-ink">
              {result.locationName}
            </p>
            <p className="text-[11px] text-tactical-muted">
              Mw {result.inputParameters.magnitude.toFixed(1)} · Kedalaman{" "}
              {result.inputParameters.depthKm} km · Tanah{" "}
              {result.inputParameters.soilType}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg border border-slate-800 bg-tactical-canvas p-2.5">
              <p className="text-[10.5px] text-tactical-muted">Estimasi PGA Episentrum</p>
              <p className="font-mono text-base font-bold text-purple-300">
                {result.epicenterPgaG} g
              </p>
            </div>
            <div className="rounded-lg border border-slate-800 bg-tactical-canvas p-2.5">
              <p className="text-[10.5px] text-tactical-muted">Intensitas MMI</p>
              <p className="font-mono text-base font-bold text-amber-300">
                {result.epicenterMmiRoman} ({result.epicenterMmi})
              </p>
            </div>
          </div>

          {result.zones.length > 0 && (
            <div>
              <p className="mb-1.5 text-xs font-semibold text-tactical-secondary">
                Distribusi Radius Guncangan (GMPE)
              </p>
              <ul className="space-y-1">
                {result.zones.map((z) => (
                  <li
                    key={z.mmiRoman}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-tactical-canvas px-2.5 py-1.5 text-xs"
                  >
                    <span className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-sm"
                        style={{ backgroundColor: z.color }}
                      />
                      <span className="font-semibold text-tactical-ink">
                        MMI {z.mmiRoman}
                      </span>
                      <span className="text-[11px] text-tactical-muted">
                        ({z.pgaRangeG})
                      </span>
                    </span>
                    <span className="font-mono font-semibold text-teal-300">
                      ~{z.radiusKm} km
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* TSUNAMI RESULT */}
      {result && result.hazardType === "tsunami" && (
        <div className="space-y-3 text-[12.5px]">
          <div className="rounded-lg border border-sky-500/40 bg-tactical-canvas p-3">
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-sky-300">
              Simulasi Tsunami · Tier 1 Screening Pesisir
            </p>
            <p className="mt-0.5 font-bold text-tactical-ink">
              {result.potentialLabel}
            </p>
            <p className="mt-0.5 text-[11px] text-tactical-muted">
              {result.locationName} · Mw {result.inputParameters.magnitude.toFixed(1)} ·{" "}
              {result.inputParameters.depthKm} km
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg border border-slate-800 bg-tactical-canvas p-2.5">
              <p className="text-[10.5px] text-tactical-muted">Pesisir ≤ 15 mdpl</p>
              <p className="font-mono text-base font-bold text-sky-300">
                {result.coastalExposureCount} titik
              </p>
            </div>
            <div className="rounded-lg border border-slate-800 bg-tactical-canvas p-2.5">
              <p className="text-[10.5px] text-tactical-muted">Dataran ≥ 25 mdpl</p>
              <p className="font-mono text-base font-bold text-emerald-400">
                {result.higherGroundCount} titik
              </p>
            </div>
          </div>

          <div className="rounded-lg border border-amber-500/45 bg-amber-950/30 p-2.5 text-[11.5px] leading-relaxed text-amber-100">
            <div className="mb-1 flex items-center gap-1.5 font-bold text-amber-200">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Tier 2 (Pemodelan Inundasi Numerik): Belum Tersedia</span>
            </div>
            <p>{result.tier2UnavailableReason}</p>
            <p className="mt-1 text-[11px] text-amber-200/80">
              {result.scenarioWaveNote}
            </p>
          </div>
        </div>
      )}

      {/* LANDSLIDE RESULT */}
      {result && result.hazardType === "landslide" && (
        <div className="space-y-3 text-[12.5px]">
          <div className="rounded-lg border border-amber-500/40 bg-tactical-canvas p-3">
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-amber-300">
              Indeks Kerawanan Berbasis Skenario (Weighted Overlay)
            </p>
            <div className="mt-1 flex items-baseline justify-between gap-2">
              <span className="font-mono text-xl font-bold text-tactical-ink">
                {result.overallIndex.toFixed(2)} / 5.00
              </span>
              <span
                className="rounded-md px-2 py-0.5 text-xs font-bold text-slate-950"
                style={{ backgroundColor: result.classificationColor }}
              >
                {result.classification}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-tactical-muted">
              {result.locationName} ·{" "}
              {result.usedDemGrid
                ? "Grid 5×5 (Copernicus DEM 90m)"
                : "Sel tunggal (DEM tidak tersedia)"}
            </p>
          </div>

          <div>
            <p className="mb-1.5 text-xs font-semibold text-tactical-secondary">
              Persentase Luas per Kelas Kerawanan
            </p>
            <div className="space-y-1.5">
              {result.classDistribution.map((cls) => (
                <div key={cls.id} className="space-y-0.5">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-tactical-secondary">{cls.label}</span>
                    <span className="font-mono font-semibold text-tactical-ink">
                      {cls.areaPercent}% ({cls.cellCount} sel)
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${cls.areaPercent}%`,
                        backgroundColor: cls.color,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-1 text-xs font-semibold text-tactical-secondary">
              Kontribusi Faktor (I = Σ Wi × Si)
            </p>
            <div className="grid grid-cols-2 gap-1.5 text-[11px]">
              {result.factorScores.map((f) => (
                <div
                  key={f.factor}
                  className="rounded-md border border-slate-800 bg-tactical-canvas px-2 py-1"
                >
                  <p className="truncate font-semibold text-tactical-ink">
                    {f.factor}
                  </p>
                  <p className="text-[10.5px] text-tactical-muted">
                    Skor {f.score}/5 × {f.weightPercent}% ={" "}
                    <strong className="text-teal-300">
                      {f.weightedContribution}
                    </strong>
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SHARED SECTIONS: Dominant Factors, Mitigation, Limitations & Metadata */}
      {result && (
        <div className="space-y-2.5 text-[12px]">
          <div className="rounded-lg border border-slate-800 bg-tactical-canvas p-2.5">
            <p className="mb-1 font-semibold text-tactical-ink">
              Faktor Dominan
            </p>
            <ul className="list-disc space-y-1 pl-4 text-[11.5px] text-tactical-secondary">
              {result.dominantFactors.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          </div>

          <div className="rounded-lg border border-emerald-500/35 bg-emerald-950/20 p-2.5">
            <div className="mb-1 flex items-center gap-1.5 font-semibold text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Rekomendasi Mitigasi</span>
            </div>
            <ul className="list-disc space-y-1 pl-4 text-[11.5px] text-emerald-100/90">
              {result.mitigationRecommendations.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </div>

          <div className="rounded-lg border border-slate-800 bg-tactical-canvas/80 p-2.5 text-[11px] leading-relaxed text-tactical-muted">
            <div className="mb-1 flex items-center gap-1 font-semibold text-amber-200">
              <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Keterbatasan Model &amp; Sumber Data</span>
            </div>
            <ul className="list-disc space-y-0.5 pl-4">
              {result.limitations.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
            <p className="mt-1.5 border-t border-slate-800 pt-1">
              Versi: <strong className="text-slate-300">{result.modelVersion}</strong>
            </p>
            <p>
              Status Data: <strong>{result.dataStatus}</strong> ·{" "}
              {new Date(result.simulatedAt).toLocaleString("id-ID")}
            </p>
            <p className="mt-0.5 text-[10.5px]">
              Sumber: {result.sources.join(" · ")}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
