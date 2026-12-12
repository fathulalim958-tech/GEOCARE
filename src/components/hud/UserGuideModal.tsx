"use client";

import React, { useEffect, useRef } from "react";
import { Compass, MessageSquare, Mountain, ShieldCheck, X } from "lucide-react";

export type GuideSection = "usage" | "mitigation" | "about";

interface UserGuideModalProps {
  open: boolean;
  initialSection?: GuideSection;
  onClose: () => void;
}

export function UserGuideModal({
  open,
  initialSection = "usage",
  onClose,
}: UserGuideModalProps) {
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const mitigationRef = useRef<HTMLDivElement | null>(null);
  const aboutRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    closeButtonRef.current?.focus();

    if (initialSection === "mitigation") {
      mitigationRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    } else if (initialSection === "about") {
      aboutRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, initialSection, onClose]);

  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="geocare-guide-title"
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-700 bg-tactical-panel p-5 text-tactical-ink shadow-2xl sm:p-6"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3.5">
          <div>
            <h2
              id="geocare-guide-title"
              className="text-base font-bold text-tactical-ink sm:text-lg"
            >
              Panduan Penggunaan GEOCARE
            </h2>
            <p className="mt-0.5 text-[13px] text-tactical-muted">
              Pemantauan bahaya geologi, radius aman, dan kesiapsiagaan komunitas
            </p>
          </div>

          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Tutup jendela panduan pengguna"
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg border border-tactical-border bg-tactical-canvas text-tactical-secondary hover:bg-tactical-elevated hover:text-tactical-ink"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 space-y-3">
          <div className="rounded-xl border border-slate-800 bg-tactical-canvas p-3.5">
            <div className="flex items-center gap-2 text-sm font-bold text-tactical-ink">
              <Mountain
                className="h-4 w-4 shrink-0 text-tactical-accent"
                aria-hidden="true"
              />
              <span>Pantau Titik Bahaya &amp; Rekomendasi Resmi</span>
            </div>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-tactical-secondary">
              Pilih kartu gunung api, gempa bumi, atau gerakan tanah di panel kiri (atau klik penanda langsung pada peta 3D) untuk mengarahkan kamera ke titik bahaya dan membuka rincian rekomendasi resmi PVMBG.
            </p>
          </div>

          <div
            ref={mitigationRef}
            className="rounded-xl border border-slate-800 bg-tactical-canvas p-3.5"
          >
            <div className="flex items-center gap-2 text-sm font-bold text-tactical-ink">
              <Compass
                className="h-4 w-4 shrink-0 text-amber-300"
                aria-hidden="true"
              />
              <span>Mitigasi Bencana &amp; Radius Aman Haversine</span>
            </div>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-tactical-secondary">
              Gunakan tombol <strong>Cek GPS</strong>, <strong>Klik Peta</strong>, atau <strong>Uji Lokasi</strong> pada bar di bawah peta untuk mengukur jarak garis lurus ke pusat bahaya terdekat dan memvisualisasikan poligon zona larangan.
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-tactical-canvas p-3.5">
            <div className="flex items-center gap-2 text-sm font-bold text-tactical-ink">
              <MessageSquare
                className="h-4 w-4 shrink-0 text-sky-300"
                aria-hidden="true"
              />
              <span>Konsultasi Mitigasi &amp; Laporan Warga</span>
            </div>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-tactical-secondary">
              Gunakan tab <strong>AI Copilot</strong> di panel kanan untuk menanyakan langkah evakuasi, membuka Checklist Tas Siaga 72 Jam, serta Kamus Istilah Geologi. Relawan dapat masuk di tab <strong>Respons Warga</strong> (kode demo: <span className="font-mono font-semibold text-tactical-ink">SIAGA2026</span>) untuk mengunggah laporan kondisi lapangan.
            </p>
          </div>
        </div>

        <div
          ref={aboutRef}
          className="mt-4 rounded-xl border border-alert-waspadaEdge/70 bg-alert-waspadaBg/60 p-3.5 text-[13px] leading-relaxed text-alert-waspadaText"
        >
          <div className="flex items-center gap-2 font-bold">
            <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Tentang GEOCARE &amp; Kebijakan PVMBG</span>
          </div>
          <p className="mt-1">
            Aplikasi ini bukan kanal peringatan resmi PVMBG. Asisten AI GEOCARE dibatasi secara ketat hanya untuk edukasi kesiapsiagaan dan dilarang memprediksi waktu letusan, menaksir gempa berikutnya, atau mengubah status resmi yang ditetapkan oleh MAGMA Indonesia (PVMBG).
          </p>
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-tactical-accent px-5 py-2 text-[13.5px] font-semibold text-tactical-accentDark transition-colors hover:bg-emerald-300 active:bg-emerald-400"
          >
            Mengerti, Kembali ke Peta
          </button>
        </div>
      </div>
    </div>
  );
}
