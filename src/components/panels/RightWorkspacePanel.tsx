"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Activity,
  MapPin,
  Mountain,
  Send,
  ShieldCheck,
  Sparkles,
  Waves,
} from "lucide-react";
import type {
  Coordinates,
  CopilotChartData,
  CopilotGuidanceResponse,
  CopilotMapAction,
  CopilotTableData,
} from "@/types/geology";

interface ChatMessage {
  id: string;
  role: "assistant" | "user";
  text: string;
  title?: string;
  dataStatusLabel?: string;
  sources?: string[];
  tables?: CopilotTableData[];
  charts?: CopilotChartData[];
  mapActions?: CopilotMapAction[];
  actionNotes?: { ok: boolean; message: string }[];
  followUpQuestions?: string[];
}

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-tactical-ink">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return (
        <em key={idx} className="italic text-slate-200">
          {part.slice(1, -1)}
        </em>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-slate-800/90 px-1 py-0.5 font-mono text-[11.5px] text-emerald-300"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function FormattedAssistantText({ text }: { text: string }) {
  const blocks = text
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);

  return (
    <div className="space-y-2 text-[13px] leading-relaxed text-tactical-secondary">
      {blocks.map((block, bIdx) => {
        const lines = block
          .split("\n")
          .map((l) => l.trim())
          .filter(Boolean);
        const isBulletList =
          lines.length > 0 && lines.every((l) => /^[-•*]\s+/.test(l));

        if (isBulletList) {
          return (
            <ul key={bIdx} className="space-y-1.5 pl-0.5">
              {lines.map((line, lIdx) => (
                <li key={lIdx} className="flex items-start gap-2">
                  <span
                    aria-hidden="true"
                    className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-tactical-accent"
                  />
                  <span className="min-w-0">
                    {renderInlineMarkdown(line.replace(/^[-•*]\s+/, ""))}
                  </span>
                </li>
              ))}
            </ul>
          );
        }

        if (lines.length === 1 && /^#{1,3}\s+/.test(lines[0])) {
          return (
            <h4
              key={bIdx}
              className="pt-0.5 text-[12.5px] font-bold text-tactical-ink"
            >
              {renderInlineMarkdown(lines[0].replace(/^#{1,3}\s+/, ""))}
            </h4>
          );
        }

        return (
          <div key={bIdx} className="space-y-1">
            {lines.map((line, lIdx) =>
              /^[-•*]\s+/.test(line) ? (
                <div key={lIdx} className="flex items-start gap-2 pl-0.5">
                  <span
                    aria-hidden="true"
                    className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-tactical-accent"
                  />
                  <span className="min-w-0">
                    {renderInlineMarkdown(line.replace(/^[-•*]\s+/, ""))}
                  </span>
                </div>
              ) : (
                <p key={lIdx}>{renderInlineMarkdown(line)}</p>
              )
            )}
          </div>
        );
      })}
    </div>
  );
}

interface RightWorkspacePanelProps {
  userLocation: Coordinates | null;
  onExecuteMapAction?: (action: CopilotMapAction) => {
    ok: boolean;
    message: string;
  };
}

type QuickPromptCategoryId =
  | "terkini"
  | "lokasi"
  | "gunung_api"
  | "gempa_tsunami"
  | "mitigasi";

interface QuickPromptCategory {
  id: QuickPromptCategoryId;
  label: string;
  shortcutLabel: string;
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  prompts: string[];
}

const QUICK_PROMPT_CATEGORIES: QuickPromptCategory[] = [
  {
    id: "terkini",
    label: "Informasi Bencana Terkini",
    shortcutLabel: "Pantau Bencana",
    icon: Activity,
    prompts: [
      "Apa saja gempa terbaru di Indonesia?",
      "Gunung api mana yang sedang berstatus Siaga atau Awas?",
      "Apakah terdapat peningkatan aktivitas vulkanik?",
      "Bagaimana perkembangan aktivitas geologi hari ini?",
    ],
  },
  {
    id: "lokasi",
    label: "Analisis Lokasi",
    shortcutLabel: "Analisis Lokasi",
    icon: MapPin,
    prompts: [
      "Apa potensi bahaya geologi di sekitar saya?",
      "Apakah lokasi saya dekat dengan gunung api aktif?",
      "Apakah wilayah saya termasuk kawasan rawan tsunami?",
      "Bagaimana kondisi aktivitas gempa di wilayah tertentu?",
    ],
  },
  {
    id: "gunung_api",
    label: "Gunung Api",
    shortcutLabel: "Gunung Api",
    icon: Mountain,
    prompts: [
      "Apa arti status Level II (Waspada)?",
      "Apa perbedaan status Normal, Waspada, Siaga, dan Awas?",
      "Gunung api mana yang perlu mendapatkan perhatian?",
      "Apa rekomendasi keselamatan ketika terjadi erupsi?",
    ],
  },
  {
    id: "gempa_tsunami",
    label: "Gempa Bumi & Tsunami",
    shortcutLabel: "Gempa & Tsunami",
    icon: Waves,
    prompts: [
      "Apa saja gempa bumi terbaru di Indonesia?",
      "Apa yang harus dilakukan ketika terjadi gempa?",
      "Bagaimana cara mengetahui potensi tsunami?",
      "Kapan masyarakat harus melakukan evakuasi tsunami?",
    ],
  },
  {
    id: "mitigasi",
    label: "Mitigasi dan Keselamatan",
    shortcutLabel: "Mitigasi Bencana",
    icon: ShieldCheck,
    prompts: [
      "Apa yang harus disiapkan dalam tas siaga bencana?",
      "Bagaimana cara menyelamatkan diri ketika terjadi longsor?",
      "Apa yang harus dilakukan setelah gempa bumi?",
      "Bagaimana menentukan jalur evakuasi yang aman?",
      "Apa yang harus dilakukan ketika menerima peringatan bencana?",
    ],
  },
];

export function RightWorkspacePanel({
  userLocation,
  onExecuteMapAction,
}: RightWorkspacePanelProps) {
  const [guidance, setGuidance] = useState<CopilotGuidanceResponse | null>(
    null
  );
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [copilotLoading, setCopilotLoading] = useState<boolean>(false);
  const [copilotError, setCopilotError] = useState<string | null>(null);
  const [questionInput, setQuestionInput] = useState<string>("");
  const [activePromptCategory, setActivePromptCategory] =
    useState<QuickPromptCategoryId>("terkini");
  const chatEndRef = useRef<HTMLDivElement | null>(null);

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
    }

    try {
      const res = await fetch("/api/ai/copilot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hazardId: null,
          userCoordinates: userLocation,
          customQuestion: trimmedQuestion || undefined,
          conversationHistory: opts.resetThread
            ? []
            : messages
                .slice(-8)
                .map(({ role, text }) => ({ role, text: text.slice(0, 1800) })),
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

      const actionNotes =
        json.mapActions && onExecuteMapAction
          ? json.mapActions.map((act) => onExecuteMapAction(act))
          : undefined;

      const assistantMessage: ChatMessage = {
        id: `reply-${Date.now()}`,
        role: "assistant",
        text: opts.resetThread ? replyText : json.assistantReply,
        title: json.title,
        dataStatusLabel: json.dataStatusLabel,
        sources: json.sources,
        tables: json.tables,
        charts: json.charts,
        mapActions: json.mapActions,
        actionNotes,
        followUpQuestions: json.followUpQuestions,
      };

      if (opts.resetThread) {
        setMessages([assistantMessage]);
      } else {
        setMessages((prev) => [...prev, assistantMessage]);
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
    if (messages.length > 1) {
      chatEndRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    }
  }, [messages.length]);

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

  const engineBadge = guidance?.engineBadgeLabel ?? "Mode Panduan Terstruktur";
  const isAiLive = guidance?.engineMode === "AI_PROVIDER";

  return (
    <section
      aria-label="Asisten edukasi mitigasi GEoCARE AI"
      className="flex h-full flex-col rounded-xl border border-slate-800/80 bg-tactical-panel text-tactical-ink shadow-2xl"
    >
      <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 px-4 py-3">
        <div className="flex items-center gap-2">
          <Sparkles
            className="h-4 w-4 shrink-0 text-tactical-accent"
            aria-hidden="true"
          />
          <h2 className="text-[15px] font-bold tracking-tight text-tactical-ink">
            GEoCARE AI
          </h2>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
            isAiLive
              ? "border-alert-normalEdge bg-alert-normalBg text-alert-normalText"
              : "border-tactical-border bg-tactical-canvas text-tactical-secondary"
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              isAiLive ? "bg-tactical-accent" : "bg-sky-400"
            }`}
            aria-hidden="true"
          />
          {engineBadge}
        </span>
      </div>

      <div className="flex min-h-0 flex-1 flex-col">
        <div className="flex-1 space-y-3.5 overflow-y-auto p-4">
          <div className="space-y-3" aria-live="polite">
            {messages.length === 0 && !copilotLoading && (
              <div className="space-y-3.5 rounded-xl border border-slate-800/90 bg-tactical-canvas p-4 shadow-sm">
                <div className="flex items-start gap-2.5">
                  <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-emerald-500/35 bg-emerald-950/70 text-tactical-accent">
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="text-[14.5px] font-bold tracking-tight text-tactical-ink">
                      GEoCARE AI
                    </h3>
                    <p className="text-xs font-medium text-teal-300">
                      Asisten Cerdas Pemantauan dan Mitigasi Bencana Geologi.
                    </p>
                  </div>
                </div>

                <p className="text-[13px] leading-relaxed text-tactical-secondary">
                  Halo! Saya GEoCARE AI. Saya siap membantu Anda memahami
                  informasi bencana geologi, memantau kondisi terkini, dan
                  memberikan panduan mitigasi berdasarkan data yang tersedia.
                </p>

                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    ["terkini", "lokasi", "mitigasi"] as QuickPromptCategoryId[]
                  ).map((catId) => {
                    const cat = QUICK_PROMPT_CATEGORIES.find(
                      (c) => c.id === catId
                    )!;
                    const Icon = cat.icon;
                    const isActive = activePromptCategory === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setActivePromptCategory(cat.id)}
                        className={`flex flex-col items-center gap-1 rounded-lg border px-2 py-2 text-center text-[11.5px] font-semibold transition-colors ${
                          isActive
                            ? "border-tactical-accent bg-tactical-elevated text-tactical-accent"
                            : "border-slate-800 bg-tactical-panel text-tactical-secondary hover:border-tactical-border hover:text-tactical-ink"
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" aria-hidden={true} />
                        <span className="leading-tight">
                          {cat.shortcutLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {messages.map((msg, idx) => {
              const isLastAssistant =
                msg.role === "assistant" && idx === messages.length - 1;
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    msg.role === "user" ? "items-end" : "items-start"
                  }`}
                >
                  <div
                    className={`max-w-[96%] rounded-2xl px-3.5 py-3 text-[13.5px] leading-relaxed ${
                      msg.role === "user"
                        ? "rounded-br-sm border border-emerald-500/40 bg-emerald-950/80 text-emerald-50"
                        : "w-full rounded-bl-sm border border-slate-800/90 bg-tactical-canvas text-tactical-secondary"
                    }`}
                  >
                    {msg.role === "assistant" &&
                      (msg.title || msg.dataStatusLabel) && (
                        <div className="mb-2 flex flex-wrap items-center justify-between gap-1.5 border-b border-slate-800/80 pb-1.5">
                          {msg.title && (
                            <span className="text-[11.5px] font-bold text-emerald-300">
                              {msg.title}
                            </span>
                          )}
                          {msg.dataStatusLabel && (
                            <span className="rounded border border-slate-700/70 bg-slate-900 px-1.5 py-0.5 text-[10px] font-semibold text-teal-300">
                              {msg.dataStatusLabel}
                            </span>
                          )}
                        </div>
                      )}

                    {msg.role === "assistant" ? (
                      <FormattedAssistantText text={msg.text} />
                    ) : (
                      <p className="whitespace-pre-line">{msg.text}</p>
                    )}

                    {msg.charts && msg.charts.length > 0 && (
                      <div className="mt-3 space-y-2.5">
                        {msg.charts.map((chart, cIdx) => {
                          const maxVal = Math.max(
                            1,
                            ...chart.bars.map((b) => b.value)
                          );
                          return (
                            <div
                              key={`${chart.title}-${cIdx}`}
                              className="rounded-xl border border-slate-800 bg-tactical-panel/90 p-2.5"
                            >
                              <p className="mb-2 text-[11px] font-semibold text-tactical-ink">
                                {chart.title}
                              </p>
                              <div className="space-y-1.5">
                                {chart.bars.map((bar) => (
                                  <div key={bar.label} className="space-y-0.5">
                                    <div className="flex justify-between text-[11px]">
                                      <span className="text-tactical-secondary">
                                        {bar.label}
                                      </span>
                                      <span className="font-mono font-semibold text-tactical-ink">
                                        {bar.value}
                                        {chart.unit ? ` ${chart.unit}` : ""}
                                      </span>
                                    </div>
                                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                                      <div
                                        className="h-full rounded-full transition-all"
                                        style={{
                                          width: `${Math.max(
                                            bar.value > 0 ? 4 : 0,
                                            (bar.value / maxVal) * 100
                                          )}%`,
                                          backgroundColor:
                                            bar.color || "#34D399",
                                        }}
                                      />
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {msg.tables && msg.tables.length > 0 && (
                      <div className="mt-3 space-y-2.5">
                        {msg.tables.map((table, tIdx) => (
                          <div
                            key={`${table.title}-${tIdx}`}
                            className="overflow-hidden rounded-xl border border-slate-800 bg-tactical-panel/90"
                          >
                            <p className="border-b border-slate-800 px-2.5 py-1.5 text-[11px] font-semibold text-tactical-ink">
                              {table.title}
                            </p>
                            <div className="overflow-x-auto">
                              <table className="w-full text-left text-[11px]">
                                <thead>
                                  <tr className="border-b border-slate-800 bg-slate-900/70 text-tactical-muted">
                                    {table.columns.map((col) => (
                                      <th
                                        key={col}
                                        className="whitespace-nowrap px-2 py-1.5 font-semibold"
                                      >
                                        {col}
                                      </th>
                                    ))}
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-800/70">
                                  {table.rows.map((row, rIdx) => (
                                    <tr key={rIdx}>
                                      {row.map((cell, cIdx) => (
                                        <td
                                          key={cIdx}
                                          className="px-2 py-1.5 text-tactical-secondary"
                                        >
                                          {cell}
                                        </td>
                                      ))}
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {msg.actionNotes && msg.actionNotes.length > 0 && (
                      <div className="mt-2.5 space-y-1">
                        {msg.actionNotes.map((note, nIdx) => (
                          <div
                            key={nIdx}
                            className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium ${
                              note.ok
                                ? "border-emerald-500/40 bg-emerald-950/50 text-emerald-300"
                                : "border-alert-awasEdge/50 bg-alert-awasBg/50 text-alert-awasText"
                            }`}
                          >
                            <MapPin
                              className="h-3 w-3 shrink-0"
                              aria-hidden="true"
                            />
                            <span>{note.message}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {msg.role === "assistant" &&
                      msg.sources &&
                      msg.sources.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap gap-1 border-t border-slate-800/70 pt-2">
                          {msg.sources.map((src) => (
                            <span
                              key={src}
                              className="rounded bg-slate-900/90 px-1.5 py-0.5 text-[10px] text-tactical-muted"
                            >
                              Sumber: {src}
                            </span>
                          ))}
                        </div>
                      )}
                  </div>

                  {isLastAssistant &&
                    msg.followUpQuestions &&
                    msg.followUpQuestions.length > 0 && (
                      <div className="mt-2 flex w-full flex-col gap-1.5">
                        <span className="text-[10.5px] font-semibold uppercase tracking-wider text-tactical-muted">
                          Pertanyaan Lanjutan
                        </span>
                        {msg.followUpQuestions.slice(0, 3).map((fq) => (
                          <button
                            key={fq}
                            type="button"
                            disabled={copilotLoading}
                            onClick={() => handleQuickPrompt(fq)}
                            className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-tactical-panel/80 px-2.5 py-1.5 text-left text-[12px] text-tactical-secondary transition-colors hover:border-tactical-accent/60 hover:bg-tactical-elevated hover:text-tactical-ink disabled:opacity-60"
                          >
                            <span className="leading-snug">{fq}</span>
                            <Send
                              className="h-3 w-3 shrink-0 text-tactical-accent"
                              aria-hidden="true"
                            />
                          </button>
                        ))}
                      </div>
                    )}
                </div>
              );
            })}

            {copilotLoading && (
              <div
                role="status"
                className="rounded-2xl rounded-bl-sm border border-slate-800 bg-tactical-canvas px-3.5 py-3 text-[13px] text-tactical-muted"
              >
                Menganalisis &amp; mengambil data geologi...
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

          {messages.length === 0 &&
            (() => {
              const currentCategory =
                QUICK_PROMPT_CATEGORIES.find(
                  (c) => c.id === activePromptCategory
                ) ?? QUICK_PROMPT_CATEGORIES[0];

              return (
                <div className="space-y-2.5 rounded-xl border border-slate-800/90 bg-tactical-canvas/80 p-2.5">
                  <div
                    role="tablist"
                    aria-label="Kategori pertanyaan cepat"
                    className="flex gap-1.5 overflow-x-auto pb-1"
                  >
                    {QUICK_PROMPT_CATEGORIES.map((category) => {
                      const Icon = category.icon;
                      const isSelected = activePromptCategory === category.id;
                      return (
                        <button
                          key={category.id}
                          type="button"
                          role="tab"
                          aria-selected={isSelected}
                          onClick={() => setActivePromptCategory(category.id)}
                          className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11.5px] font-semibold transition-colors ${
                            isSelected
                              ? "border-tactical-accent bg-emerald-950/60 text-tactical-accent"
                              : "border-slate-800 bg-tactical-panel text-tactical-muted hover:border-tactical-border hover:text-tactical-secondary"
                          }`}
                        >
                          <Icon
                            className="h-3.5 w-3.5 shrink-0"
                            aria-hidden={true}
                          />
                          <span>{category.shortcutLabel}</span>
                        </button>
                      );
                    })}
                  </div>

                  {activePromptCategory === "lokasi" && !userLocation && (
                    <p className="rounded-lg border border-slate-800 bg-tactical-panel/70 px-2.5 py-1.5 text-[11.5px] text-tactical-muted">
                      Tip: Aktifkan{" "}
                      <span className="font-semibold text-tactical-accent">
                        Cek GPS
                      </span>{" "}
                      atau{" "}
                      <span className="font-semibold text-tactical-ink">
                        Klik Peta
                      </span>{" "}
                      di bilah bawah agar analisis sesuai lokasi Anda.
                    </p>
                  )}

                  <div className="space-y-1.5">
                    {currentCategory.prompts.map((promptText) => (
                      <button
                        key={promptText}
                        type="button"
                        disabled={copilotLoading}
                        onClick={() => handleQuickPrompt(promptText)}
                        className="flex min-h-[40px] w-full items-center justify-between gap-2 rounded-lg border border-slate-800 bg-tactical-panel px-3 py-2 text-left text-[12.5px] font-medium text-tactical-secondary transition-all hover:border-tactical-accent/70 hover:bg-tactical-elevated hover:text-tactical-ink active:scale-[0.99] disabled:opacity-60"
                      >
                        <span className="leading-snug">{promptText}</span>
                        <Send
                          className="h-3.5 w-3.5 shrink-0 text-tactical-muted"
                          aria-hidden="true"
                        />
                      </button>
                    ))}
                  </div>
                </div>
              );
            })()}
        </div>

        <form
          onSubmit={handleAskCopilot}
          className="border-t border-slate-800/80 bg-tactical-panel p-3.5"
        >
          <label htmlFor="copilot-question-input" className="sr-only">
            Tulis pertanyaan tentang GEOCARE
          </label>
          <div className="flex gap-2">
            <input
              id="copilot-question-input"
              type="text"
              value={questionInput}
              onChange={(e) => setQuestionInput(e.target.value)}
              maxLength={280}
              placeholder="Tanya apa saja tentang GEOCARE..."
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
    </section>
  );
}
