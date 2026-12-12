"use client";

import React, { useEffect, useState } from "react";
import {
  ChevronDown,
  Crosshair,
  FileText,
  LogIn,
  LogOut,
  MapPin,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type {
  CommunityReport,
  Coordinates,
  GeologicalHazard,
  LocationAwarenessResult,
  ReportCategory,
  ReportStatus,
} from "@/types/geology";

interface OfficerSession {
  unitName: string;
  role: "PETUGAS" | "RELAWAN_TERVERIFIKASI" | "WARGA_TERDAFTAR";
  expiresAt: string;
}

const REPORT_CATEGORY_OPTIONS: { value: ReportCategory; label: string }[] = [
  { value: "GUNUNG_API", label: "Gunung Api" },
  { value: "GEMPA_BUMI", label: "Gempa Bumi" },
  { value: "GERAKAN_TANAH", label: "Gerakan Tanah" },
  { value: "TSUNAMI", label: "Tsunami" },
  { value: "LAINNYA", label: "Bencana Geologi Lainnya" },
];

const REPORT_STATUS_LABELS: Record<ReportStatus, string> = {
  DRAFT: "Draft",
  MENUNGGU_VERIFIKASI: "Menunggu Verifikasi",
  TERVERIFIKASI: "Terverifikasi",
  DIPUBLIKASIKAN: "Dipublikasikan",
  DITOLAK: "Ditolak",
};

const REPORT_STATUS_BADGE: Record<ReportStatus, string> = {
  DRAFT: "border-slate-600 bg-slate-800/80 text-slate-300",
  MENUNGGU_VERIFIKASI: "border-amber-500/60 bg-amber-950/60 text-amber-200",
  TERVERIFIKASI: "border-sky-500/60 bg-sky-950/60 text-sky-200",
  DIPUBLIKASIKAN: "border-emerald-500/60 bg-emerald-950/60 text-emerald-200",
  DITOLAK: "border-rose-500/60 bg-rose-950/60 text-rose-200",
};

function formatCategoryLabel(cat: ReportCategory): string {
  const map: Record<ReportCategory, string> = {
    GUNUNG_API: "Gunung Api",
    GEMPA_BUMI: "Gempa Bumi",
    GERAKAN_TANAH: "Gerakan Tanah",
    TSUNAMI: "Tsunami",
    LAINNYA: "Bencana Geologi Lainnya",
    HUJAN_ABU: "Gunung Api · Hujan Abu",
    VISUAL_KAWAH: "Gunung Api · Visual Kawah",
    GUNCANGAN_GEMPA: "Gempa Bumi",
    RETAKAN_TANAH: "Gerakan Tanah",
    JALUR_EVAKUASI: "Jalur Evakuasi",
  };
  return map[cat] ?? cat.replace(/_/g, " ");
}

interface IncidentReportsPanelProps {
  reports: CommunityReport[];
  selectedReport: CommunityReport | null;
  selectedHazard: GeologicalHazard | null;
  userLocation: Coordinates | null;
  krbResult?: LocationAwarenessResult | null;
  gpsLoading: boolean;
  gpsError: string | null;
  pickLocationMode: boolean;
  onRequestGps: () => void;
  onTogglePickMode: () => void;
  onSelectReport: (report: CommunityReport) => void;
  onReportCreated: (report: CommunityReport) => void;
  onReportUpdated?: (report: CommunityReport) => void;
  onReportDeleted?: (reportId: string) => void;
  onReportsSynced?: (reports: CommunityReport[]) => void;
}

export function IncidentReportsPanel({
  reports,
  selectedReport,
  selectedHazard,
  userLocation,
  krbResult,
  gpsLoading,
  gpsError,
  pickLocationMode,
  onRequestGps,
  onTogglePickMode,
  onSelectReport,
  onReportCreated,
  onReportUpdated,
  onReportDeleted,
  onReportsSynced,
}: IncidentReportsPanelProps) {
  const [session, setSession] = useState<OfficerSession | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [unitNameInput, setUnitNameInput] = useState<string>("");
  const [passcodeInput, setPasscodeInput] = useState<string>("");
  const [officerLoginOpen, setOfficerLoginOpen] = useState<boolean>(false);
  const [officerFormOpen, setOfficerFormOpen] = useState<boolean>(false);
  const [editingReportId, setEditingReportId] = useState<string | null>(null);

  const [reportCategory, setReportCategory] =
    useState<ReportCategory>("GUNUNG_API");
  const [reportStatus, setReportStatus] =
    useState<ReportStatus>("DIPUBLIKASIKAN");
  const [reportOccurredAt, setReportOccurredAt] = useState<string>(() =>
    new Date().toISOString().slice(0, 16)
  );
  const [reportTitle, setReportTitle] = useState<string>("");
  const [reportLocationName, setReportLocationName] = useState<string>("");
  const [locationLookupLoading, setLocationLookupLoading] =
    useState<boolean>(false);
  const [reportLat, setReportLat] = useState<string>("-7.5850");
  const [reportLon, setReportLon] = useState<string>("110.4420");
  const [reportDescription, setReportDescription] = useState<string>("");
  const [reportPhoto, setReportPhoto] = useState<File | null>(null);
  const [submitLoading, setSubmitLoading] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>("");

  const isOfficer = session?.role === "PETUGAS";

  useEffect(() => {
    let active = true;
    fetch("/api/reports/auth")
      .then((res) => res.json())
      .then((data: { authenticated?: boolean; session?: OfficerSession }) => {
        if (active && data.authenticated && data.session) {
          setSession(data.session);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!userLocation) return;
    setReportLat(userLocation.latitude.toFixed(4));
    setReportLon(userLocation.longitude.toFixed(4));

    let active = true;
    setLocationLookupLoading(true);
    fetch(
      `/api/geocode/reverse?lat=${encodeURIComponent(
        userLocation.latitude
      )}&lng=${encodeURIComponent(userLocation.longitude)}`
    )
      .then((res) => (res.ok ? res.json() : { locationName: null }))
      .then((data: { locationName?: string | null }) => {
        if (!active) return;
        if (data.locationName) {
          setReportLocationName(data.locationName);
          return;
        }
        const fallback = [krbResult?.kabKota, krbResult?.provinsi]
          .filter(Boolean)
          .join(", ");
        if (fallback) setReportLocationName(fallback);
      })
      .catch(() => {
        if (!active) return;
        const fallback = [krbResult?.kabKota, krbResult?.provinsi]
          .filter(Boolean)
          .join(", ");
        if (fallback) setReportLocationName(fallback);
      })
      .finally(() => {
        if (active) setLocationLookupLoading(false);
      });

    return () => {
      active = false;
    };
  }, [
    userLocation?.latitude,
    userLocation?.longitude,
    krbResult?.kabKota,
    krbResult?.provinsi,
  ]);

  const syncReportsFromServer = async () => {
    try {
      const res = await fetch("/api/reports", { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as { reports?: CommunityReport[] };
      if (json.reports && onReportsSynced) {
        onReportsSynced(json.reports);
      }
    } catch {}
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError(null);
    try {
      const res = await fetch("/api/reports/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          unitName: unitNameInput,
          role: "PETUGAS",
          passcode: passcodeInput,
        }),
      });
      const json = (await res.json()) as {
        authenticated?: boolean;
        session?: OfficerSession;
        error?: string;
      };
      if (!res.ok || !json.session) {
        throw new Error(json.error || "Gagal memverifikasi akun petugas.");
      }
      setSession(json.session);
      setUnitNameInput("");
      setPasscodeInput("");
      setOfficerLoginOpen(false);
      await syncReportsFromServer();
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : "Autentikasi petugas gagal."
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/reports/auth", { method: "DELETE" });
    setSession(null);
    setOfficerFormOpen(false);
    setEditingReportId(null);
    await syncReportsFromServer();
  };

  const resetReportForm = () => {
    setEditingReportId(null);
    setReportCategory("GUNUNG_API");
    setReportStatus("DIPUBLIKASIKAN");
    setReportOccurredAt(new Date().toISOString().slice(0, 16));
    setReportTitle("");
    setReportLocationName("");
    setReportDescription("");
    setReportPhoto(null);
    setSubmitError(null);
  };

  const startEditReport = (rep: CommunityReport) => {
    setEditingReportId(rep.id);
    setReportCategory(rep.category);
    setReportStatus(rep.status ?? "DIPUBLIKASIKAN");
    setReportOccurredAt((rep.occurredAt ?? rep.createdAt).slice(0, 16));
    setReportTitle(rep.title);
    setReportLocationName(rep.locationName);
    setReportLat(String(rep.coordinates.latitude));
    setReportLon(String(rep.coordinates.longitude));
    setReportDescription(rep.description);
    setReportPhoto(null);
    setSubmitError(null);
    setSubmitSuccess(null);
    setOfficerFormOpen(true);
  };

  const handleChangeReportStatus = async (
    reportId: string,
    nextStatus: ReportStatus
  ) => {
    try {
      const res = await fetch(`/api/reports/${encodeURIComponent(reportId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const json = (await res.json()) as {
        report?: CommunityReport;
        error?: string;
      };
      if (!res.ok || !json.report) {
        setSubmitError(json.error || "Gagal memperbarui status laporan.");
        return;
      }
      onReportUpdated?.(json.report);
    } catch {
      setSubmitError("Gagal terhubung ke server saat mengubah status.");
    }
  };

  const handleDeleteReport = async (reportId: string) => {
    try {
      const res = await fetch(`/api/reports/${encodeURIComponent(reportId)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        setSubmitError(json.error || "Gagal menghapus laporan.");
        return;
      }
      onReportDeleted?.(reportId);
    } catch {
      setSubmitError("Gagal terhubung ke server saat menghapus laporan.");
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitLoading(true);
    setSubmitError(null);
    setSubmitSuccess(null);

    if (editingReportId) {
      try {
        const res = await fetch(
          `/api/reports/${encodeURIComponent(editingReportId)}`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              category: reportCategory,
              status: reportStatus,
              title: reportTitle,
              locationName: reportLocationName,
              latitude: Number(reportLat),
              longitude: Number(reportLon),
              occurredAt: reportOccurredAt
                ? new Date(reportOccurredAt).toISOString()
                : undefined,
              description: reportDescription,
            }),
          }
        );
        const json = (await res.json()) as {
          report?: CommunityReport;
          error?: string;
        };
        if (!res.ok || !json.report) {
          throw new Error(json.error || "Gagal memperbarui laporan.");
        }
        onReportUpdated?.(json.report);
        resetReportForm();
        setOfficerFormOpen(false);
        setSubmitSuccess("Laporan petugas berhasil diperbarui.");
      } catch (err) {
        setSubmitError(
          err instanceof Error ? err.message : "Gagal memperbarui laporan."
        );
      } finally {
        setSubmitLoading(false);
      }
      return;
    }

    if (reportPhoto && reportPhoto.size > 2 * 1024 * 1024) {
      setSubmitLoading(false);
      setSubmitError("Ukuran file foto melebihi batas maksimum 2 MB.");
      return;
    }

    const form = new FormData();
    form.set("category", reportCategory);
    form.set("status", reportStatus);
    form.set("title", reportTitle);
    form.set("locationName", reportLocationName);
    form.set("latitude", reportLat);
    form.set("longitude", reportLon);
    form.set(
      "occurredAt",
      reportOccurredAt ? new Date(reportOccurredAt).toISOString() : ""
    );
    form.set("description", reportDescription);
    if (selectedHazard) {
      form.set("relatedHazardId", selectedHazard.id);
    }
    if (reportPhoto) {
      form.set("photo", reportPhoto);
    }

    try {
      const res = await fetch("/api/reports", { method: "POST", body: form });
      const json = (await res.json()) as {
        report?: CommunityReport;
        error?: string;
      };
      if (!res.ok || !json.report) {
        throw new Error(json.error || "Gagal menyimpan laporan petugas.");
      }
      onReportCreated(json.report);
      resetReportForm();
      setOfficerFormOpen(false);
      setSubmitSuccess(
        json.report.status === "DIPUBLIKASIKAN"
          ? "Laporan dipublikasikan dan langsung tampil pada peta."
          : `Laporan tersimpan dengan status ${
              REPORT_STATUS_LABELS[json.report.status ?? "DRAFT"]
            }.`
      );
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : "Gagal mengirim laporan."
      );
    } finally {
      setSubmitLoading(false);
    }
  };

  const baseVisibleList = isOfficer
    ? reports
    : reports.filter((r) => (r.status ?? "DIPUBLIKASIKAN") === "DIPUBLIKASIKAN");

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const visibleList = normalizedSearch
    ? baseVisibleList.filter((r) => {
        const statusKey: ReportStatus = r.status ?? "DIPUBLIKASIKAN";
        const haystack = [
          r.title,
          r.description,
          r.locationName,
          r.reporterUnit,
          formatCategoryLabel(r.category),
          REPORT_STATUS_LABELS[statusKey],
        ]
          .join(" ")
          .toLowerCase();
        return haystack.includes(normalizedSearch);
      })
    : baseVisibleList;

  return (
    <section
      aria-label="Panel Laporan Kejadian"
      className="flex h-full flex-col rounded-xl border border-slate-800/80 bg-tactical-panel text-tactical-ink shadow-2xl"
    >
      <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 px-4 py-3">
        <div className="flex items-center gap-2">
          <FileText
            className="h-4 w-4 shrink-0 text-teal-300"
            aria-hidden="true"
          />
          <h2 className="text-[15px] font-bold tracking-tight text-tactical-ink">
            Laporan Kejadian
          </h2>
        </div>
        <span className="rounded-md border border-slate-700 bg-tactical-canvas px-2 py-0.5 font-mono text-[11px] font-semibold text-tactical-accent">
          {visibleList.length} laporan
        </span>
      </div>

      <div className="border-b border-slate-800/80 px-4 py-2.5">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-tactical-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari judul, lokasi, kategori, atau petugas..."
            aria-label="Cari laporan kejadian"
            className="min-h-[40px] w-full rounded-lg border border-slate-700 bg-tactical-canvas py-1.5 pl-9 pr-8 text-[13px] text-tactical-ink placeholder:text-tactical-muted focus:border-tactical-accent focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Hapus pencarian"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-tactical-muted hover:text-tactical-ink"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-4 pb-6">
        {isOfficer && session && (
          <div className="space-y-2.5 rounded-xl border border-emerald-500/40 bg-emerald-950/25 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0 text-[12.5px]">
                <span className="font-semibold text-tactical-accent">
                  Petugas Aktif:
                </span>{" "}
                <span className="font-bold text-tactical-ink">
                  {session.unitName}
                </span>
              </div>
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-tactical-border bg-tactical-panel px-2.5 py-1 text-xs font-semibold text-tactical-secondary hover:bg-tactical-elevated hover:text-tactical-ink"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Keluar</span>
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                if (officerFormOpen) {
                  resetReportForm();
                  setOfficerFormOpen(false);
                } else {
                  resetReportForm();
                  setOfficerFormOpen(true);
                }
              }}
              className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-lg bg-tactical-accent px-3 py-2 text-[13px] font-semibold text-tactical-accentDark hover:bg-emerald-300"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>
                {officerFormOpen ? "Tutup Form Laporan" : "Tambah Laporan"}
              </span>
            </button>
          </div>
        )}

        {isOfficer && session && officerFormOpen && (
          <form
            onSubmit={handleReportSubmit}
            className="space-y-3 rounded-xl border border-slate-700/90 bg-tactical-canvas p-4"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <h3 className="text-[13.5px] font-bold text-tactical-ink">
                {editingReportId
                  ? "Edit Laporan Petugas"
                  : "Buat Laporan Kejadian Baru"}
              </h3>
              <span className="text-[11px] font-medium text-tactical-accent">
                {session.unitName}
              </span>
            </div>

            <div>
              <label
                htmlFor="report-title-input"
                className="block text-[12.5px] font-semibold text-tactical-secondary"
              >
                Judul Laporan
              </label>
              <input
                id="report-title-input"
                type="text"
                required
                minLength={5}
                maxLength={90}
                value={reportTitle}
                onChange={(e) => setReportTitle(e.target.value)}
                placeholder="Contoh: Aktivitas guguran lava sektor selatan"
                className="mt-1 min-h-[40px] w-full rounded-lg border border-tactical-border bg-tactical-panel px-3 py-1.5 text-[13px] text-tactical-ink placeholder:text-tactical-muted"
              />
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="report-category-select"
                  className="block text-[12.5px] font-semibold text-tactical-secondary"
                >
                  Kategori Kejadian
                </label>
                <select
                  id="report-category-select"
                  value={reportCategory}
                  onChange={(e) =>
                    setReportCategory(e.target.value as ReportCategory)
                  }
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-tactical-border bg-tactical-panel px-2.5 py-1.5 text-[12.5px] text-tactical-ink"
                >
                  {REPORT_CATEGORY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="report-status-select"
                  className="block text-[12.5px] font-semibold text-tactical-secondary"
                >
                  Status Laporan
                </label>
                <select
                  id="report-status-select"
                  value={reportStatus}
                  onChange={(e) =>
                    setReportStatus(e.target.value as ReportStatus)
                  }
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-tactical-border bg-tactical-panel px-2.5 py-1.5 text-[12.5px] text-tactical-ink"
                >
                  {(Object.keys(REPORT_STATUS_LABELS) as ReportStatus[]).map(
                    (st) => (
                      <option key={st} value={st}>
                        {REPORT_STATUS_LABELS[st]}
                      </option>
                    )
                  )}
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="report-occurred-input"
                className="block text-[12.5px] font-semibold text-tactical-secondary"
              >
                Tanggal &amp; Waktu Kejadian
              </label>
              <input
                id="report-occurred-input"
                type="datetime-local"
                required
                value={reportOccurredAt}
                onChange={(e) => setReportOccurredAt(e.target.value)}
                className="mt-1 min-h-[40px] w-full rounded-lg border border-tactical-border bg-tactical-panel px-3 py-1.5 text-[12.5px] text-tactical-ink"
              />
            </div>

            <div>
              <label
                htmlFor="report-location-input"
                className="block text-[12.5px] font-semibold text-tactical-secondary"
              >
                Lokasi Kejadian
              </label>
              <input
                id="report-location-input"
                type="text"
                required
                minLength={3}
                maxLength={100}
                value={reportLocationName}
                onChange={(e) => setReportLocationName(e.target.value)}
                placeholder={
                  locationLookupLoading
                    ? "Mendeteksi nama desa/kecamatan..."
                    : "Contoh: Glagaharjo, Cangkringan, Sleman"
                }
                className="mt-1 min-h-[40px] w-full rounded-lg border border-tactical-border bg-tactical-panel px-3 py-1.5 text-[13px] text-tactical-ink placeholder:text-tactical-muted"
              />
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span className="text-[12.5px] font-semibold text-tactical-secondary">
                  Koordinat Lokasi
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onRequestGps}
                    disabled={gpsLoading}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-tactical-border bg-tactical-panel px-2.5 py-1 text-[11.5px] font-semibold text-tactical-accent hover:bg-tactical-elevated disabled:opacity-60"
                  >
                    <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{gpsLoading ? "GPS..." : "Pakai GPS"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onTogglePickMode}
                    aria-pressed={pickLocationMode}
                    className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2.5 py-1 text-[11.5px] font-semibold transition-colors ${
                      pickLocationMode
                        ? "border-tactical-accent bg-tactical-accentDark text-tactical-accent"
                        : "border-tactical-border bg-tactical-panel text-tactical-ink hover:bg-tactical-elevated"
                    }`}
                  >
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{pickLocationMode ? "Batal" : "Pilih di Peta"}</span>
                  </button>
                </div>
              </div>
              {pickLocationMode && (
                <p className="mt-1 text-[11.5px] text-tactical-accent">
                  Klik titik kejadian pada peta untuk mengisi Lat/Lon dan lokasi otomatis.
                </p>
              )}
              {gpsError && (
                <p role="alert" className="mt-1 text-[11.5px] text-alert-awasText">
                  {gpsError}
                </p>
              )}
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                <div>
                  <label
                    htmlFor="report-lat-input"
                    className="block text-[11px] text-tactical-muted"
                  >
                    Latitude
                  </label>
                  <input
                    id="report-lat-input"
                    type="number"
                    step="0.0001"
                    min={-12}
                    max={7}
                    required
                    value={reportLat}
                    onChange={(e) => setReportLat(e.target.value)}
                    className="mt-0.5 min-h-[38px] w-full rounded-lg border border-tactical-border bg-tactical-panel px-2.5 py-1 font-mono text-[12.5px] text-tactical-ink"
                  />
                </div>
                <div>
                  <label
                    htmlFor="report-lon-input"
                    className="block text-[11px] text-tactical-muted"
                  >
                    Longitude
                  </label>
                  <input
                    id="report-lon-input"
                    type="number"
                    step="0.0001"
                    min={94}
                    max={142}
                    required
                    value={reportLon}
                    onChange={(e) => setReportLon(e.target.value)}
                    className="mt-0.5 min-h-[38px] w-full rounded-lg border border-tactical-border bg-tactical-panel px-2.5 py-1 font-mono text-[12.5px] text-tactical-ink"
                  />
                </div>
              </div>
            </div>

            <div>
              <label
                htmlFor="report-description-input"
                className="block text-[12.5px] font-semibold text-tactical-secondary"
              >
                Deskripsi Kejadian
              </label>
              <textarea
                id="report-description-input"
                rows={3}
                required
                minLength={12}
                maxLength={800}
                value={reportDescription}
                onChange={(e) => setReportDescription(e.target.value)}
                placeholder="Rincian kondisi lapangan, dampak, dan arahan keselamatan..."
                className="mt-1 w-full rounded-lg border border-tactical-border bg-tactical-panel px-3 py-2 text-[13px] leading-relaxed text-tactical-ink placeholder:text-tactical-muted"
              />
            </div>

            {!editingReportId && (
              <div>
                <label
                  htmlFor="report-photo-input"
                  className="block text-[12.5px] font-semibold text-tactical-secondary"
                >
                  Foto Dokumentasi (Opsional, JPEG/PNG/WebP maks 2 MB)
                </label>
                <input
                  id="report-photo-input"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setReportPhoto(e.target.files?.[0] ?? null)}
                  className="mt-1 block min-h-[40px] w-full rounded-lg border border-tactical-border bg-tactical-panel px-2.5 py-1.5 text-xs text-tactical-secondary file:mr-3 file:rounded-md file:border-0 file:bg-tactical-elevated file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-tactical-ink"
                />
              </div>
            )}

            <p className="text-[11.5px] text-tactical-muted">
              Petugas Pelapor:{" "}
              <strong className="text-tactical-ink">{session.unitName}</strong>{" "}
              (otomatis)
            </p>

            <button
              type="submit"
              disabled={submitLoading}
              className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-tactical-accent px-4 py-2 text-[13px] font-semibold text-tactical-accentDark hover:bg-emerald-300 disabled:opacity-60"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>
                {submitLoading
                  ? "Menyimpan..."
                  : editingReportId
                    ? "Simpan Perubahan"
                    : "Simpan Laporan"}
              </span>
            </button>
          </form>
        )}

        {submitError && (
          <div
            role="alert"
            className="rounded-lg border border-alert-awasEdge bg-alert-awasBg px-3 py-2 text-[12.5px] text-alert-awasText"
          >
            {submitError}
          </div>
        )}

        {submitSuccess && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-lg border border-alert-normalEdge bg-alert-normalBg px-3 py-2 text-[12.5px] text-alert-normalText"
          >
            {submitSuccess}
          </div>
        )}

        <div className="space-y-3">
          {visibleList.length === 0 ? (
            <div className="rounded-xl border border-slate-800 bg-tactical-canvas p-4 text-[13px] leading-relaxed text-tactical-secondary">
              Belum ada laporan yang dipublikasikan saat ini.
            </div>
          ) : (
            visibleList.map((rep) => {
              const isSelected = selectedReport?.id === rep.id;
              const statusKey: ReportStatus = rep.status ?? "DIPUBLIKASIKAN";
              const timestamp = new Date(
                rep.occurredAt ?? rep.createdAt
              ).toLocaleString("id-ID", {
                dateStyle: "medium",
                timeStyle: "short",
              });

              return (
                <article
                  key={rep.id}
                  className={`rounded-xl border p-3.5 transition-colors ${
                    isSelected
                      ? "border-teal-400 bg-tactical-elevated"
                      : "border-slate-800/90 bg-tactical-canvas"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="rounded-md border border-teal-500/40 bg-slate-900 px-2 py-0.5 text-[11px] font-semibold text-teal-300">
                      {formatCategoryLabel(rep.category)}
                    </span>
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${REPORT_STATUS_BADGE[statusKey]}`}
                    >
                      {REPORT_STATUS_LABELS[statusKey]}
                    </span>
                  </div>

                  <h4 className="mt-2 text-[13.5px] font-bold text-tactical-ink">
                    {rep.title}
                  </h4>
                  <p className="mt-1 text-[12.5px] leading-relaxed text-tactical-secondary">
                    {rep.description}
                  </p>

                  {rep.photoDataUrl && (
                    <div className="mt-2.5 overflow-hidden rounded-lg border border-slate-800">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={rep.photoDataUrl}
                        alt={`Dokumentasi lapangan: ${rep.title}`}
                        width={640}
                        height={360}
                        className="aspect-video w-full object-cover"
                      />
                    </div>
                  )}

                  <div className="mt-2.5 space-y-1 border-t border-slate-800/80 pt-2 text-[11.5px] text-tactical-muted">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-medium text-tactical-secondary">
                        {rep.locationName}
                      </span>
                      <span className="shrink-0">{timestamp}</span>
                    </div>
                    <span className="block truncate">
                      {rep.reporterUnit}
                      {rep.isSimulatedExample ? " (Simulasi)" : ""}
                    </span>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5">
                    <button
                      type="button"
                      onClick={() => onSelectReport(rep)}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-tactical-border bg-tactical-panel px-2.5 py-1 text-xs font-semibold text-tactical-ink hover:border-tactical-accent"
                    >
                      <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Fokus Peta</span>
                    </button>

                    {isOfficer && (
                      <div className="flex items-center gap-1.5">
                        <select
                          aria-label="Ubah status laporan"
                          value={statusKey}
                          onChange={(e) =>
                            void handleChangeReportStatus(
                              rep.id,
                              e.target.value as ReportStatus
                            )
                          }
                          className="min-h-[36px] rounded-lg border border-slate-700 bg-tactical-panel px-2 py-1 text-[11px] font-medium text-tactical-ink"
                        >
                          {(
                            Object.keys(REPORT_STATUS_LABELS) as ReportStatus[]
                          ).map((st) => (
                            <option key={st} value={st}>
                              {REPORT_STATUS_LABELS[st]}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          aria-label="Edit laporan"
                          onClick={() => startEditReport(rep)}
                          className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-slate-700 bg-tactical-panel text-tactical-secondary hover:border-tactical-accent hover:text-tactical-ink"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          aria-label="Hapus laporan"
                          onClick={() => void handleDeleteReport(rep.id)}
                          className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-rose-500/40 bg-rose-950/40 text-rose-300 hover:bg-rose-950/80"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              );
            })
          )}
        </div>

        {!isOfficer && (
          <div className="border-t border-slate-800/80 pt-3">
            <button
              type="button"
              onClick={() => setOfficerLoginOpen((prev) => !prev)}
              className="flex w-full items-center justify-between rounded-lg border border-slate-800 bg-tactical-canvas/70 px-3 py-2 text-xs font-medium text-tactical-muted hover:border-slate-700 hover:text-tactical-secondary"
            >
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Akses Khusus Petugas</span>
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform ${
                  officerLoginOpen ? "rotate-180" : ""
                }`}
                aria-hidden="true"
              />
            </button>

            {officerLoginOpen && (
              <form
                onSubmit={handleLogin}
                className="mt-2 space-y-2.5 rounded-xl border border-slate-800 bg-tactical-canvas p-3.5"
              >
                <p className="text-[11.5px] leading-relaxed text-tactical-muted">
                  Hanya petugas berwenang yang dapat membuat, mengedit, memverifikasi, atau menghapus laporan kejadian.
                </p>
                <div>
                  <label
                    htmlFor="officer-unit-input"
                    className="block text-[12px] font-semibold text-tactical-secondary"
                  >
                    Nama Petugas / Unit
                  </label>
                  <input
                    id="officer-unit-input"
                    type="text"
                    required
                    minLength={3}
                    maxLength={60}
                    value={unitNameInput}
                    onChange={(e) => setUnitNameInput(e.target.value)}
                    placeholder="Contoh: Petugas BPBD Sleman"
                    className="mt-1 min-h-[38px] w-full rounded-lg border border-tactical-border bg-tactical-panel px-3 py-1.5 text-[12.5px] text-tactical-ink placeholder:text-tactical-muted"
                  />
                </div>
                <div>
                  <label
                    htmlFor="officer-passcode-input"
                    className="block text-[12px] font-semibold text-tactical-secondary"
                  >
                    Kode Akses Petugas
                  </label>
                  <input
                    id="officer-passcode-input"
                    type="password"
                    required
                    value={passcodeInput}
                    onChange={(e) => setPasscodeInput(e.target.value)}
                    placeholder="Masukkan kode petugas"
                    className="mt-1 min-h-[38px] w-full rounded-lg border border-tactical-border bg-tactical-panel px-3 py-1.5 font-mono text-[12.5px] text-tactical-ink"
                  />
                </div>
                {authError && (
                  <p
                    role="alert"
                    className="rounded-lg border border-alert-awasEdge bg-alert-awasBg px-2.5 py-2 text-[12px] text-alert-awasText"
                  >
                    {authError}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={authLoading}
                  className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-lg bg-tactical-accent px-3 py-1.5 text-[12.5px] font-semibold text-tactical-accentDark hover:bg-emerald-300 disabled:opacity-60"
                >
                  <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {authLoading ? "Memverifikasi..." : "Masuk Petugas"}
                  </span>
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
