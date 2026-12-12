"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  BookOpen,
  CheckSquare,
  ChevronDown,
  LogIn,
  LogOut,
  MapPin,
  MessageSquare,
  Send,
  ShieldCheck,
  Upload,
  Users,
} from "lucide-react";
import { getHazardTitle } from "@/lib/geo";
import type {
  CommunityReport,
  Coordinates,
  CopilotGuidanceResponse,
  GeologicalHazard,
  ReportCategory,
} from "@/types/geology";

interface VolunteerSession {
  unitName: string;
  role: "RELAWAN_TERVERIFIKASI" | "WARGA_TERDAFTAR";
  expiresAt: string;
}

interface ChatMessage {
  id: string;
  role: "assistant" | "user";
  text: string;
}

interface RightWorkspacePanelProps {
  selectedHazard: GeologicalHazard | null;
  userLocation: Coordinates | null;
  reports: CommunityReport[];
  selectedReport: CommunityReport | null;
  onSelectReport: (report: CommunityReport) => void;
  onReportCreated: (report: CommunityReport) => void;
}

const CHECKLIST_STORAGE_KEY = "geocare_gobag_checked_v1";

const QUICK_PROMPTS = [
  "Apa langkah evakuasi terdekat?",
  "Isi tas siaga 72 jam",
  "Arti status Level saat ini",
  "Perlindungan hujan abu & lahar",
];

export function RightWorkspacePanel({
  selectedHazard,
  userLocation,
  reports,
  selectedReport,
  onSelectReport,
  onReportCreated,
}: RightWorkspacePanelProps) {
  const [activeTab, setActiveTab] = useState<"copilot" | "community">(
    "copilot"
  );

  const [guidance, setGuidance] = useState<CopilotGuidanceResponse | null>(
    null
  );
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [copilotLoading, setCopilotLoading] = useState<boolean>(false);
  const [copilotError, setCopilotError] = useState<string | null>(null);
  const [questionInput, setQuestionInput] = useState<string>("");
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({});
  const [checklistOpen, setChecklistOpen] = useState<boolean>(false);
  const [glossaryOpen, setGlossaryOpen] = useState<boolean>(false);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const [session, setSession] = useState<VolunteerSession | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [unitNameInput, setUnitNameInput] = useState<string>("");
  const [roleInput, setRoleInput] = useState<
    "RELAWAN_TERVERIFIKASI" | "WARGA_TERDAFTAR"
  >("RELAWAN_TERVERIFIKASI");
  const [passcodeInput, setPasscodeInput] = useState<string>("SIAGA2026");

  const [reportCategory, setReportCategory] =
    useState<ReportCategory>("HUJAN_ABU");
  const [reportTitle, setReportTitle] = useState<string>("");
  const [reportLocationName, setReportLocationName] = useState<string>("");
  const [reportLat, setReportLat] = useState<string>("-7.5850");
  const [reportLon, setReportLon] = useState<string>("110.4420");
  const [reportDescription, setReportDescription] = useState<string>("");
  const [reportPhoto, setReportPhoto] = useState<File | null>(null);
  const [submitLoading, setSubmitLoading] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(CHECKLIST_STORAGE_KEY);
      if (saved) {
        setCheckedItems(JSON.parse(saved) as Record<string, boolean>);
      }
    } catch {
      // Ignore storage access errors in restricted private browsing modes.
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/reports/auth")
      .then((res) => res.json())
      .then((data: { authenticated?: boolean; session?: VolunteerSession }) => {
        if (active && data.authenticated && data.session) {
          setSession(data.session);
        }
      })
      .catch(() => {
        // Keep unauthenticated state if session probe fails.
      });
    return () => {
      active = false;
    };
  }, []);

  const requestCopilot = async (opts: {
    customQuestion?: string;
    resetThread?: boolean;
  }) => {
    setCopilotLoading(true);
    setCopilotError(null);

    const trimmedQuestion = opts.customQuestion?.trim();
    if (trimmedQuestion && !opts.resetThread) {
      setMessages((prev) => [
        ...prev,
        {
          id: `user-${Date.now()}`,
          role: "user",
          text: trimmedQuestion,
        },
      ]);
      if (trimmedQuestion.toLowerCase().includes("tas siaga")) {
        setChecklistOpen(true);
      }
    }

    try {
      const res = await fetch("/api/ai/copilot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hazardId: selectedHazard?.id ?? null,
          userCoordinates: userLocation,
          customQuestion: trimmedQuestion || undefined,
        }),
      });

      const responseText = await res.text();
      let json: CopilotGuidanceResponse & { error?: string };
      try {
        json = JSON.parse(responseText) as CopilotGuidanceResponse & {
          error?: string;
        };
      } catch {
        const failure = res.ok
          ? "Server asisten mengirim respons yang tidak valid."
          : `Server asisten gagal (HTTP ${res.status}).`;
        throw new Error(
          `${failure} Coba muat ulang; jika berulang, periksa server API.`
        );
      }
      if (!res.ok) {
        throw new Error(json.error || "Gagal memuat analisis mitigasi.");
      }

      setGuidance(json);
      const replyText = json.distanceContext
        ? `${json.distanceContext} ${json.assistantReply}`
        : json.assistantReply;

      if (opts.resetThread) {
        setMessages([
          {
            id: `init-${json.hazardId}-${Date.now()}`,
            role: "assistant",
            text: replyText,
          },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: `reply-${Date.now()}`,
            role: "assistant",
            text: json.assistantReply,
          },
        ]);
      }
    } catch (err) {
      setCopilotError(
        err instanceof Error
          ? err.message
          : "Terjadi kendala saat menghubungi asisten mitigasi."
      );
    } finally {
      setCopilotLoading(false);
    }
  };

  useEffect(() => {
    void requestCopilot({ resetThread: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedHazard?.id, userLocation?.latitude, userLocation?.longitude]);

  useEffect(() => {
    if (messages.length > 1) {
      chatEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [messages.length]);

  const toggleChecklistItem = (id: string) => {
    setCheckedItems((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      try {
        window.localStorage.setItem(
          CHECKLIST_STORAGE_KEY,
          JSON.stringify(next)
        );
      } catch {
        // Ignore storage write errors.
      }
      return next;
    });
  };

  const handleAskCopilot = (e: React.FormEvent) => {
    e.preventDefault();
    if (!questionInput.trim()) return;
    const q = questionInput;
    setQuestionInput("");
    void requestCopilot({ customQuestion: q });
  };

  const handleQuickPrompt = (promptText: string) => {
    if (copilotLoading) return;
    void requestCopilot({ customQuestion: promptText });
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
          role: roleInput,
          passcode: passcodeInput,
        }),
      });
      const json = (await res.json()) as {
        authenticated?: boolean;
        session?: VolunteerSession;
        error?: string;
      };

      if (!res.ok || !json.session) {
        throw new Error(json.error || "Gagal memverifikasi sesi relawan.");
      }
      setSession(json.session);
      setUnitNameInput("");
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : "Autentikasi sesi gagal."
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/reports/auth", { method: "DELETE" });
    setSession(null);
  };

  const fillCoordinatesFromCurrentTarget = () => {
    if (userLocation) {
      setReportLat(String(userLocation.latitude));
      setReportLon(String(userLocation.longitude));
      return;
    }
    if (selectedHazard) {
      setReportLat(String(selectedHazard.coordinates.latitude));
      setReportLon(String(selectedHazard.coordinates.longitude));
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitLoading(true);
    setSubmitError(null);
    setSubmitSuccess(null);

    if (reportPhoto && reportPhoto.size > 2 * 1024 * 1024) {
      setSubmitLoading(false);
      setSubmitError("Ukuran file foto melebihi batas maksimum 2 MB.");
      return;
    }

    const form = new FormData();
    form.set("category", reportCategory);
    form.set("title", reportTitle);
    form.set("locationName", reportLocationName);
    form.set("latitude", reportLat);
    form.set("longitude", reportLon);
    form.set("description", reportDescription);
    if (selectedHazard) {
      form.set("relatedHazardId", selectedHazard.id);
    }
    if (reportPhoto) {
      form.set("photo", reportPhoto);
    }

    try {
      const res = await fetch("/api/reports", {
        method: "POST",
        body: form,
      });
      const json = (await res.json()) as {
        report?: CommunityReport;
        error?: string;
      };

      if (!res.ok || !json.report) {
        throw new Error(json.error || "Gagal menyimpan laporan lapangan.");
      }

      onReportCreated(json.report);
      setReportTitle("");
      setReportLocationName("");
      setReportDescription("");
      setReportPhoto(null);
      setSubmitSuccess(
        "Laporan kondisi lapangan tersimpan dan langsung ditampilkan pada peta 3D."
      );
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : "Gagal mengirim laporan warga."
      );
    } finally {
      setSubmitLoading(false);
    }
  };

  const checklistTotal = guidance?.goBagChecklist.length ?? 0;
  const checklistDone =
    guidance?.goBagChecklist.filter((item) => checkedItems[item.id]).length ??
    0;

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      const next = activeTab === "copilot" ? "community" : "copilot";
      setActiveTab(next);
      const targetId =
        next === "copilot" ? "tab-btn-copilot" : "tab-btn-community";
      document.getElementById(targetId)?.focus();
    }
  };

  const engineBadge = guidance?.engineBadgeLabel ?? "Mode Panduan Terstruktur";
  const isAiLive = guidance?.engineMode === "AI_PROVIDER";

  return (
    <section
      aria-label="Asisten edukasi mitigasi dan laporan komunitas"
      className="flex h-full flex-col rounded-xl border border-slate-800/80 bg-tactical-panel text-tactical-ink shadow-2xl"
    >
      <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 px-4 pb-2.5 pt-3.5">
        <h2 className="text-[15px] font-bold text-tactical-ink">
          Asisten Mitigasi &amp; Warga
        </h2>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
            isAiLive
              ? "border-alert-normalEdge bg-alert-normalBg text-alert-normalText"
              : "border-slate-700 bg-tactical-elevated text-tactical-secondary"
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full ${
              isAiLive ? "bg-emerald-400" : "bg-sky-400"
            }`}
            aria-hidden="true"
          />
          <span>{engineBadge}</span>
        </span>
      </div>

      <div
        role="tablist"
        aria-label="Mode panel kanan"
        className="grid grid-cols-2 gap-2 border-b border-slate-800/80 px-4 py-2.5"
      >
        <button
          type="button"
          role="tab"
          id="tab-btn-copilot"
          aria-controls="tabpanel-copilot"
          aria-selected={activeTab === "copilot"}
          tabIndex={activeTab === "copilot" ? 0 : -1}
          onKeyDown={handleTabKeyDown}
          onClick={() => setActiveTab("copilot")}
          className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border px-3 py-2 text-[13px] font-semibold transition-colors ${
            activeTab === "copilot"
              ? "border-tactical-accent bg-tactical-elevated text-tactical-ink"
              : "border-tactical-border bg-tactical-canvas text-tactical-secondary hover:bg-tactical-elevated"
          }`}
        >
          <MessageSquare className="h-4 w-4" aria-hidden="true" />
          <span>AI Copilot</span>
        </button>

        <button
          type="button"
          role="tab"
          id="tab-btn-community"
          aria-controls="tabpanel-community"
          aria-selected={activeTab === "community"}
          tabIndex={activeTab === "community" ? 0 : -1}
          onKeyDown={handleTabKeyDown}
          onClick={() => setActiveTab("community")}
          className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border px-3 py-2 text-[13px] font-semibold transition-colors ${
            activeTab === "community"
              ? "border-tactical-accent bg-tactical-elevated text-tactical-ink"
              : "border-tactical-border bg-tactical-canvas text-tactical-secondary hover:bg-tactical-elevated"
          }`}
        >
          <Users className="h-4 w-4" aria-hidden="true" />
          <span>Respons Warga ({reports.length})</span>
        </button>
      </div>

      {activeTab === "copilot" && (
        <div
          role="tabpanel"
          id="tabpanel-copilot"
          aria-labelledby="tab-btn-copilot"
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="flex-1 space-y-3.5 overflow-y-auto p-4">
            {/* Active official hazard header pill */}
            <div className="rounded-xl border border-slate-800/90 bg-tactical-canvas p-3.5">
              <span className="text-xs font-semibold text-tactical-accent">
                Fokus Analisis Resmi PVMBG
              </span>
              <h3 className="mt-0.5 text-sm font-bold text-tactical-ink">
                {guidance?.officialStatusSummary ||
                  (selectedHazard
                    ? getHazardTitle(selectedHazard)
                    : "Memuat titik bahaya...")}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-tactical-muted">
                Edukasi berbasis status resmi MAGMA Indonesia tanpa prediksi waktu letusan atau pengubahan level bahaya.
              </p>
            </div>

            {/* Chat conversation stream */}
            <div className="space-y-3" aria-live="polite">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${
                    msg.role === "user" ? "justify-end" : "justify-start"
                  }`}
                >
                  <div
                    className={`max-w-[92%] rounded-2xl px-3.5 py-3 text-[13.5px] leading-relaxed ${
                      msg.role === "user"
                        ? "rounded-br-sm border border-emerald-500/40 bg-emerald-950/80 text-emerald-50"
                        : "rounded-bl-sm border border-slate-800/90 bg-tactical-canvas text-tactical-secondary"
                    }`}
                  >
                    {msg.text}
                  </div>
                </div>
              ))}

              {copilotLoading && (
                <div
                  role="status"
                  className="rounded-2xl rounded-bl-sm border border-slate-800 bg-tactical-canvas px-3.5 py-3 text-[13px] text-tactical-muted"
                >
                  Menyiapkan panduan mitigasi untuk{" "}
                  {selectedHazard ? getHazardTitle(selectedHazard) : "lokasi Anda"}...
                </div>
              )}

              {copilotError && (
                <div
                  role="alert"
                  className="rounded-xl border border-alert-awasEdge bg-alert-awasBg p-3.5 text-[13px] text-alert-awasText"
                >
                  <p className="font-semibold">Gagal memuat jawaban asisten</p>
                  <p className="mt-1">{copilotError}</p>
                  <button
                    type="button"
                    onClick={() => void requestCopilot({ resetThread: true })}
                    className="mt-2.5 inline-flex min-h-[44px] items-center rounded-lg border border-alert-awasText bg-tactical-canvas px-3 py-1.5 text-[13px] font-semibold text-tactical-ink"
                  >
                    Muat Ulang Panduan
                  </button>
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            {/* Quick prompt chips */}
            <div className="space-y-2 pt-1">
              <p className="text-xs font-semibold text-tactical-muted">
                Pertanyaan Cepat:
              </p>
              <div className="flex flex-wrap gap-2">
                {QUICK_PROMPTS.map((promptText) => (
                  <button
                    key={promptText}
                    type="button"
                    disabled={copilotLoading}
                    onClick={() => handleQuickPrompt(promptText)}
                    className="min-h-[44px] rounded-lg border border-tactical-border bg-tactical-canvas px-3 py-2 text-left text-[13px] font-medium text-tactical-secondary transition-colors hover:border-tactical-accent hover:bg-tactical-elevated hover:text-tactical-ink disabled:opacity-60"
                  >
                    {promptText}
                  </button>
                ))}
              </div>
            </div>

            {/* Collapsible Go-Bag 72h Checklist Drawer */}
            {guidance && (
              <div className="rounded-xl border border-slate-800/90 bg-tactical-canvas">
                <button
                  type="button"
                  onClick={() => setChecklistOpen((prev) => !prev)}
                  aria-expanded={checklistOpen}
                  className="flex min-h-[48px] w-full items-center justify-between gap-2 px-3.5 py-3 text-left"
                >
                  <span className="flex items-center gap-2 text-[13.5px] font-semibold text-tactical-ink">
                    <CheckSquare
                      className="h-4 w-4 shrink-0 text-tactical-accent"
                      aria-hidden="true"
                    />
                    <span>Checklist Tas Siaga 72 Jam</span>
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="rounded-md bg-tactical-panel px-2 py-0.5 font-mono text-xs font-semibold text-tactical-accent">
                      {checklistDone}/{checklistTotal} siap
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 text-tactical-muted transition-transform ${
                        checklistOpen ? "rotate-180 text-tactical-ink" : ""
                      }`}
                      aria-hidden="true"
                    />
                  </span>
                </button>

                {checklistOpen && (
                  <div className="space-y-2 border-t border-slate-800/80 p-3.5">
                    {guidance.goBagChecklist.map((item) => {
                      const checked = Boolean(checkedItems[item.id]);
                      return (
                        <label
                          key={item.id}
                          htmlFor={`gobag-${item.id}`}
                          className={`flex min-h-[44px] items-start gap-3 rounded-lg border p-3 text-[13px] leading-relaxed transition-colors ${
                            checked
                              ? "border-alert-normalEdge bg-alert-normalBg/50 text-tactical-ink"
                              : "border-slate-800 bg-tactical-panel text-tactical-secondary hover:border-tactical-border"
                          }`}
                        >
                          <input
                            id={`gobag-${item.id}`}
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleChecklistItem(item.id)}
                            className="mt-1 h-4 w-4 shrink-0 accent-emerald-400"
                          />
                          <span>
                            <span className="block font-semibold text-tactical-ink">
                              {item.label}
                            </span>
                            <span className="mt-0.5 block text-xs text-tactical-muted">
                              {item.reason}
                            </span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Collapsible Technical Glossary Accordion */}
            {guidance && guidance.glossary.length > 0 && (
              <div className="rounded-xl border border-slate-800/90 bg-tactical-canvas">
                <button
                  type="button"
                  onClick={() => setGlossaryOpen((prev) => !prev)}
                  aria-expanded={glossaryOpen}
                  className="flex min-h-[48px] w-full items-center justify-between gap-2 px-3.5 py-3 text-left"
                >
                  <span className="flex items-center gap-2 text-[13.5px] font-semibold text-tactical-ink">
                    <BookOpen
                      className="h-4 w-4 shrink-0 text-sky-300"
                      aria-hidden="true"
                    />
                    <span>
                      Kamus Istilah Geologi ({guidance.glossary.length})
                    </span>
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 text-tactical-muted transition-transform ${
                      glossaryOpen ? "rotate-180 text-tactical-ink" : ""
                    }`}
                    aria-hidden="true"
                  />
                </button>

                {glossaryOpen && (
                  <dl className="space-y-2.5 border-t border-slate-800/80 p-3.5 text-[13px] leading-relaxed">
                    {guidance.glossary.map((entry) => (
                      <div
                        key={entry.term}
                        className="rounded-lg border border-slate-800 bg-tactical-panel p-3"
                      >
                        <dt className="font-semibold text-tactical-ink">
                          {entry.term}
                        </dt>
                        <dd className="mt-1 text-tactical-secondary">
                          {entry.plainExplanation}
                        </dd>
                      </div>
                    ))}
                  </dl>
                )}
              </div>
            )}
          </div>

          {/* Docked bottom chat input form */}
          <form
            onSubmit={handleAskCopilot}
            className="border-t border-slate-800/80 bg-tactical-panel p-3.5"
          >
            <label
              htmlFor="copilot-question-input"
              className="sr-only"
            >
              Tulis pertanyaan mitigasi bencana geologi
            </label>
            <div className="flex gap-2">
              <input
                id="copilot-question-input"
                type="text"
                value={questionInput}
                onChange={(e) => setQuestionInput(e.target.value)}
                maxLength={280}
                placeholder="Tanya langkah mitigasi atau istilah..."
                className="min-h-[44px] flex-1 rounded-lg border border-tactical-border bg-tactical-canvas px-3.5 py-2 text-[13.5px] text-tactical-ink placeholder:text-tactical-muted"
              />
              <button
                type="submit"
                disabled={copilotLoading}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-tactical-accent px-4 py-2 text-[13px] font-semibold text-tactical-accentDark transition-colors hover:bg-emerald-300 active:bg-emerald-400 disabled:opacity-60"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                <span>Tanya</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {activeTab === "community" && (
        <div
          role="tabpanel"
          id="tabpanel-community"
          aria-labelledby="tab-btn-community"
          className="flex-1 space-y-4 overflow-y-auto p-4 pb-6"
        >
          {!session ? (
            <form
              onSubmit={handleLogin}
              className="space-y-3 rounded-xl border border-slate-800/90 bg-tactical-canvas p-4"
            >
              <div className="flex items-center gap-2 text-sm font-bold text-tactical-ink">
                <LogIn
                  className="h-4 w-4 text-tactical-accent"
                  aria-hidden="true"
                />
                <span>Verifikasi Sesi Relawan / Warga</span>
              </div>
              <p className="text-[13px] leading-relaxed text-tactical-secondary">
                Unggah laporan lapangan dilindungi cookie sesi JWT HttpOnly agar terhindar dari laporan palsu.
              </p>

              <div>
                <label
                  htmlFor="volunteer-unit-input"
                  className="block text-[13px] font-semibold text-tactical-secondary"
                >
                  Nama Pos / Unit Relawan
                </label>
                <input
                  id="volunteer-unit-input"
                  type="text"
                  required
                  minLength={3}
                  maxLength={60}
                  value={unitNameInput}
                  onChange={(e) => setUnitNameInput(e.target.value)}
                  placeholder="Contoh: Pos Siaga Desa Umbulharjo"
                  className="mt-1.5 min-h-[44px] w-full rounded-lg border border-tactical-border bg-tactical-panel px-3.5 py-2 text-[13.5px] text-tactical-ink placeholder:text-tactical-muted"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="volunteer-role-select"
                    className="block text-[13px] font-semibold text-tactical-secondary"
                  >
                    Peran Pelapor
                  </label>
                  <select
                    id="volunteer-role-select"
                    value={roleInput}
                    onChange={(e) =>
                      setRoleInput(
                        e.target.value as
                          | "RELAWAN_TERVERIFIKASI"
                          | "WARGA_TERDAFTAR"
                      )
                    }
                    className="mt-1.5 min-h-[44px] w-full rounded-lg border border-tactical-border bg-tactical-panel px-3 py-2 text-[13px] text-tactical-ink"
                  >
                    <option value="RELAWAN_TERVERIFIKASI">
                      Relawan Terverifikasi
                    </option>
                    <option value="WARGA_TERDAFTAR">Warga Terdaftar</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="volunteer-passcode-input"
                    className="block text-[13px] font-semibold text-tactical-secondary"
                  >
                    Kode Demo (SIAGA2026)
                  </label>
                  <input
                    id="volunteer-passcode-input"
                    type="text"
                    required
                    value={passcodeInput}
                    onChange={(e) => setPasscodeInput(e.target.value)}
                    placeholder="SIAGA2026"
                    className="mt-1.5 min-h-[44px] w-full rounded-lg border border-tactical-border bg-tactical-panel px-3 py-2 font-mono text-[13px] text-tactical-ink"
                  />
                </div>
              </div>

              {authError && (
                <div
                  role="alert"
                  className="rounded-lg border border-alert-awasEdge bg-alert-awasBg px-3 py-2.5 text-[13px] text-alert-awasText"
                >
                  {authError}
                </div>
              )}

              <button
                type="submit"
                disabled={authLoading}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-tactical-accent px-4 py-2.5 text-[13.5px] font-semibold text-tactical-accentDark hover:bg-emerald-300 disabled:opacity-60"
              >
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                <span>
                  {authLoading
                    ? "Memverifikasi Sesi..."
                    : "Aktifkan Sesi Relawan"}
                </span>
              </button>
            </form>
          ) : (
            <form
              onSubmit={handleReportSubmit}
              className="space-y-3 rounded-xl border border-slate-800/90 bg-tactical-canvas p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
                <div className="text-[13px]">
                  <span className="font-semibold text-tactical-accent">
                    Sesi Aktif:
                  </span>{" "}
                  <span className="font-bold text-tactical-ink">
                    {session.unitName}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-tactical-border bg-tactical-panel px-3 py-1.5 text-[13px] text-tactical-secondary hover:bg-tactical-elevated hover:text-tactical-ink"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Keluar</span>
                </button>
              </div>

              <div>
                <label
                  htmlFor="report-category-select"
                  className="block text-[13px] font-semibold text-tactical-secondary"
                >
                  Kategori Kondisi Lapangan
                </label>
                <select
                  id="report-category-select"
                  value={reportCategory}
                  onChange={(e) =>
                    setReportCategory(e.target.value as ReportCategory)
                  }
                  className="mt-1.5 min-h-[44px] w-full rounded-lg border border-tactical-border bg-tactical-panel px-3 py-2 text-[13.5px] text-tactical-ink"
                >
                  <option value="HUJAN_ABU">Hujan Abu Vulkanik</option>
                  <option value="VISUAL_KAWAH">Visual Asap / Guguran Kawah</option>
                  <option value="GUNCANGAN_GEMPA">Dampak Guncangan Gempa</option>
                  <option value="RETAKAN_TANAH">Retakan / Gerakan Tanah</option>
                  <option value="JALUR_EVAKUASI">Kondisi Jalur Evakuasi</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="report-title-input"
                  className="block text-[13px] font-semibold text-tactical-secondary"
                >
                  Judul Laporan Singkat
                </label>
                <input
                  id="report-title-input"
                  type="text"
                  required
                  minLength={5}
                  maxLength={90}
                  value={reportTitle}
                  onChange={(e) => setReportTitle(e.target.value)}
                  placeholder="Contoh: Hujan abu tipis di Dusun Kalitengah Lor"
                  className="mt-1.5 min-h-[44px] w-full rounded-lg border border-tactical-border bg-tactical-panel px-3.5 py-2 text-[13.5px] text-tactical-ink placeholder:text-tactical-muted"
                />
              </div>

              <div>
                <label
                  htmlFor="report-location-input"
                  className="block text-[13px] font-semibold text-tactical-secondary"
                >
                  Desa / Kecamatan Lokasi
                </label>
                <input
                  id="report-location-input"
                  type="text"
                  required
                  minLength={3}
                  maxLength={80}
                  value={reportLocationName}
                  onChange={(e) => setReportLocationName(e.target.value)}
                  placeholder="Contoh: Glagaharjo, Cangkringan, Sleman"
                  className="mt-1.5 min-h-[44px] w-full rounded-lg border border-tactical-border bg-tactical-panel px-3.5 py-2 text-[13.5px] text-tactical-ink placeholder:text-tactical-muted"
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-semibold text-tactical-secondary">
                    Koordinat Laporan
                  </span>
                  <button
                    type="button"
                    onClick={fillCoordinatesFromCurrentTarget}
                    className="min-h-[44px] rounded-lg border border-tactical-border bg-tactical-panel px-3 py-1.5 text-xs font-semibold text-tactical-accent hover:bg-tactical-elevated"
                  >
                    Ambil Titik Aktif
                  </button>
                </div>
                <div className="mt-1.5 grid grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="report-lat-input"
                      className="block text-xs text-tactical-muted"
                    >
                      Lintang (Lat)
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
                      className="mt-1 min-h-[44px] w-full rounded-lg border border-tactical-border bg-tactical-panel px-3 py-1.5 font-mono text-[13px] text-tactical-ink"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="report-lon-input"
                      className="block text-xs text-tactical-muted"
                    >
                      Bujur (Lon)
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
                      className="mt-1 min-h-[44px] w-full rounded-lg border border-tactical-border bg-tactical-panel px-3 py-1.5 font-mono text-[13px] text-tactical-ink"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label
                  htmlFor="report-description-input"
                  className="block text-[13px] font-semibold text-tactical-secondary"
                >
                  Rincian Kondisi Lapangan
                </label>
                <textarea
                  id="report-description-input"
                  rows={3}
                  required
                  minLength={12}
                  maxLength={500}
                  value={reportDescription}
                  onChange={(e) => setReportDescription(e.target.value)}
                  placeholder="Tuliskan jarak pandang, arah angin, atau kondisi jalur evakuasi..."
                  className="mt-1.5 w-full rounded-lg border border-tactical-border bg-tactical-panel px-3.5 py-2.5 text-[13.5px] leading-relaxed text-tactical-ink placeholder:text-tactical-muted"
                />
              </div>

              <div>
                <label
                  htmlFor="report-photo-input"
                  className="block text-[13px] font-semibold text-tactical-secondary"
                >
                  Foto Dokumentasi (Opsional, JPEG/PNG/WebP maks 2 MB)
                </label>
                <input
                  id="report-photo-input"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setReportPhoto(e.target.files?.[0] ?? null)}
                  className="mt-1.5 block min-h-[44px] w-full rounded-lg border border-tactical-border bg-tactical-panel px-3 py-2 text-xs text-tactical-secondary file:mr-3 file:rounded-md file:border-0 file:bg-tactical-elevated file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-tactical-ink"
                />
              </div>

              {submitError && (
                <div
                  role="alert"
                  className="rounded-lg border border-alert-awasEdge bg-alert-awasBg px-3 py-2.5 text-[13px] text-alert-awasText"
                >
                  {submitError}
                </div>
              )}

              {submitSuccess && (
                <div
                  role="status"
                  aria-live="polite"
                  className="rounded-lg border border-alert-normalEdge bg-alert-normalBg px-3 py-2.5 text-[13px] text-alert-normalText"
                >
                  {submitSuccess}
                </div>
              )}

              <button
                type="submit"
                disabled={submitLoading}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-tactical-accent px-4 py-2.5 text-[13.5px] font-semibold text-tactical-accentDark hover:bg-emerald-300 disabled:opacity-60"
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                <span>
                  {submitLoading
                    ? "Mengunggah Laporan..."
                    : "Kirim Laporan Warga"}
                </span>
              </button>
            </form>
          )}

          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wide text-tactical-muted">
              Laporan Lapangan Terverifikasi
            </h3>

            {reports.length === 0 ? (
              <div className="rounded-xl border border-slate-800 bg-tactical-canvas p-4 text-[13.5px] leading-relaxed text-tactical-secondary">
                Belum ada laporan warga yang masuk pada sesi ini. Aktifkan sesi relawan di atas untuk mengirim pengamatan pertama.
              </div>
            ) : (
              reports.map((rep) => {
                const isSelected = selectedReport?.id === rep.id;
                return (
                  <article
                    key={rep.id}
                    className={`rounded-xl border p-4 transition-colors ${
                      isSelected
                        ? "border-sky-400 bg-tactical-elevated"
                        : "border-slate-800/90 bg-tactical-canvas"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="rounded-md border border-sky-400 bg-[#0C253C] px-2.5 py-0.5 text-xs font-semibold text-sky-200">
                        {rep.category.replace("_", " ")}
                      </span>
                      {rep.isSimulatedExample ? (
                        <span className="text-xs font-medium text-alert-waspadaText">
                          Contoh Simulasi
                        </span>
                      ) : (
                        <span className="text-xs font-semibold text-tactical-accent">
                          TERVERIFIKASI JWT
                        </span>
                      )}
                    </div>

                    <h4 className="mt-2 text-sm font-bold text-tactical-ink">
                      {rep.title}
                    </h4>
                    <p className="mt-1 text-[13.5px] leading-relaxed text-tactical-secondary">
                      {rep.description}
                    </p>

                    {rep.photoDataUrl && (
                      <div className="mt-3 overflow-hidden rounded-lg border border-slate-800">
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

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-2.5 text-xs text-tactical-muted">
                      <span className="truncate">
                        {rep.reporterUnit} · {rep.locationName}
                      </span>
                      <button
                        type="button"
                        onClick={() => onSelectReport(rep)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-tactical-border bg-tactical-panel px-3 py-1.5 text-[13px] font-semibold text-tactical-ink hover:border-tactical-accent"
                      >
                        <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Fokus Peta</span>
                      </button>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </div>
      )}
    </section>
  );
}
