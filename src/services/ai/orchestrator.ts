import { retrieveKnowledge } from "@/services/ai/knowledgeBase";
import {
  AI_TOOL_DEFINITIONS,
  createToolContext,
  executeAiTool,
  findVolcanoByName,
  type ToolExecutionContext,
} from "@/services/ai/tools";
import type {
  Coordinates,
  CopilotGuidanceResponse,
  CopilotIntent,
  GeologyApiResponse,
} from "@/types/geology";

export interface ConversationTurn {
  role: "user" | "assistant";
  text: string;
}

const GUARDRAIL_NOTE =
  "Aplikasi ini bukan kanal peringatan resmi PVMBG. Asisten AI GEoCARE tidak memprediksi waktu erupsi, gempa berikutnya, atau mengubah status resmi.";

type ResolvedProvider = "groq" | "openai" | "gemini" | "none";

function resolveAiProvider(): {
  provider: ResolvedProvider;
  apiKey: string;
  baseUrl: string;
  model: string;
  badgeLabel: CopilotGuidanceResponse["engineBadgeLabel"];
} {
  const apiKey = process.env.AI_API_KEY?.trim() || "";
  if (!apiKey) {
    return {
      provider: "none",
      apiKey: "",
      baseUrl: "",
      model: "",
      badgeLabel: "Mode Panduan Terstruktur",
    };
  }

  const rawProvider = (process.env.AI_PROVIDER || "").toLowerCase();
  const rawModel = process.env.AI_MODEL?.trim() || "";
  const rawBase = process.env.AI_BASE_URL?.trim() || "";

  if (
    rawProvider.includes("groq") ||
    rawProvider.includes("grok") ||
    apiKey.startsWith("gsk_")
  ) {
    const model =
      !rawModel || rawModel === "gpt-4o" ? "openai/gpt-oss-120b" : rawModel;
    const baseUrl =
      rawBase && rawBase.includes("groq.com")
        ? rawBase
        : "https://api.groq.com/openai/v1";
    return {
      provider: "groq",
      apiKey,
      baseUrl,
      model,
      badgeLabel: "Groq AI Aktif",
    };
  }

  if (rawProvider === "openai" || apiKey.startsWith("sk-")) {
    return {
      provider: "openai",
      apiKey,
      baseUrl: rawBase || "https://api.openai.com/v1",
      model: rawModel || "gpt-4o-mini",
      badgeLabel: "OpenAI Aktif",
    };
  }

  return {
    provider: "gemini",
    apiKey,
    baseUrl: rawBase || "https://generativelanguage.googleapis.com/v1beta",
    model: rawModel || "gemini-2.5-flash",
    badgeLabel: "Gemini AI Aktif",
  };
}

function classifyIntent(
  question: string,
  history: ConversationTurn[],
  ctx: ToolExecutionContext
): CopilotIntent {
  const q = question.toLowerCase();

  if (
    /\b(fokuskan|tampilkan|sembunyikan|reset|kembalikan|arahkan|buka detail|mode 3d|mode 2d|layer)\b/.test(
      q
    ) &&
    /\b(peta|marker|gunung|gempa|longsor|gerakan tanah|siaga|awas|waspada|normal|area bahaya|krb|indonesia|3d|2d)\b/.test(
      q
    )
  ) {
    return "map_interaction";
  }

  if (/\b(bandingkan|perbandingan|perbedaan antara|vs)\b/.test(q)) {
    return "comparative_analysis";
  }

  if (
    /\b(sekitar saya|lokasi saya|wilayah saya|posisi saya|koordinat ini|dekat saya)\b/.test(
      q
    )
  ) {
    return "location_risk_analysis";
  }

  if (/\b(gempa)\b/.test(q) && /\b(analisis|penyebab|dampak|bahaya)\b/.test(q)) {
    return "earthquake_analysis";
  }
  if (/\b(gempa)\b/.test(q)) {
    return "earthquake_latest";
  }

  if (/\b(tsunami)\b/.test(q)) {
    return "tsunami_information";
  }

  if (/\b(longsor|gerakan tanah)\b/.test(q)) {
    return "landslide_information";
  }

  if (findVolcanoByName(ctx.geology.volcanoes, q)) {
    return "volcano_detail";
  }

  if (
    /\b(gunung|vulkanik|erupsi|siaga|awas|waspada)\b/.test(q) &&
    /\b(mana|status|aktif|daftar|berapa|siaga|awas|perhatian|pantauan)\b/.test(q)
  ) {
    return "volcano_status";
  }

  if (
    /\b(arti|perbedaan|istilah|krb|level i|level ii|level iii|level iv|sesar|tremor|lahar|mmi)\b/.test(
      q
    )
  ) {
    return "geology_education";
  }

  if (
    /\b(tas siaga|evakuasi|keselamatan|menyelamatkan|mitigasi|peringatan bencana|langkah|pos|pengungsian|barak)\b/.test(
      q
    )
  ) {
    return "disaster_mitigation";
  }

  // Follow-up context: check if previous user turn asked about a volcano
  if (
    history.length > 0 &&
    /\b(sekitar|masyarakat|warga|evakuasi|pos|rekomendasi|status|radius|bagaimana|apa lagi)\b/.test(
      q
    )
  ) {
    const prevText = [...history]
      .reverse()
      .map((t) => t.text)
      .join(" ");
    if (findVolcanoByName(ctx.geology.volcanoes, prevText)) {
      return "volcano_detail";
    }
  }

  return "general_question";
}

function buildFollowUps(
  intent: CopilotIntent,
  ctx: ToolExecutionContext,
  question: string
): string[] {
  const volcano = findVolcanoByName(ctx.geology.volcanoes, question);

  switch (intent) {
    case "volcano_detail":
      return [
        volcano
          ? `Apa rekomendasi keselamatan di sekitar ${volcano.name}?`
          : "Apa rekomendasi keselamatan saat terjadi erupsi?",
        "Tampilkan gunung api berstatus Siaga di peta",
        "Apa perbedaan status Waspada, Siaga, dan Awas?",
      ];
    case "volcano_status":
      return [
        "Tampilkan gunung api berstatus Siaga di peta",
        "Apa perbedaan status Normal, Waspada, Siaga, dan Awas?",
        "Apa yang harus disiapkan dalam tas siaga 72 jam?",
      ];
    case "earthquake_latest":
    case "earthquake_analysis":
      return [
        "Tampilkan hanya gempa bumi di peta",
        "Apa yang harus dilakukan saat terjadi gempa?",
        "Bagaimana cara mengetahui potensi tsunami?",
      ];
    case "location_risk_analysis":
      return [
        "Gunung api mana yang sedang berstatus Siaga atau Awas?",
        "Apa saja gempa terbaru di Indonesia?",
        "Apa isi tas siaga bencana 72 jam?",
      ];
    case "landslide_information":
      return [
        "Tampilkan zona gerakan tanah di peta",
        "Bagaimana cara menyelamatkan diri ketika terjadi longsor?",
        "Bagaimana tanda awal retakan lereng?",
      ];
    case "tsunami_information":
      return [
        "Kapan masyarakat harus melakukan evakuasi tsunami?",
        "Apa saja gempa terbaru di Indonesia?",
        "Apa potensi bahaya geologi di sekitar saya?",
      ];
    case "map_interaction":
      return [
        "Kembalikan peta ke tampilan seluruh Indonesia",
        "Tampilkan gunung api berstatus Siaga di peta",
        "Bagaimana perkembangan aktivitas geologi hari ini?",
      ];
    default:
      return [
        "Gunung api mana yang sedang berstatus Siaga atau Awas?",
        "Apa saja gempa terbaru di Indonesia?",
        "Apa potensi bahaya geologi di sekitar saya?",
      ];
  }
}

function getTitleForIntent(intent: CopilotIntent): string {
  switch (intent) {
    case "earthquake_latest":
      return "Gempa Bumi Terbaru";
    case "earthquake_analysis":
      return "Analisis Aktivitas Gempa";
    case "volcano_status":
      return "Status Gunung Api Indonesia";
    case "volcano_detail":
      return "Laporan Detail Gunung Api";
    case "landslide_information":
      return "Informasi Gerakan Tanah";
    case "tsunami_information":
      return "Pemantauan Tsunami";
    case "location_risk_analysis":
      return "Analisis Risiko Lokasi";
    case "comparative_analysis":
      return "Perbandingan Data Geologi";
    case "geology_education":
      return "Edukasi Kebencanaan & Geologi";
    case "disaster_mitigation":
      return "Panduan Mitigasi & Keselamatan";
    case "map_interaction":
      return "Perintah Peta Interaktif";
    default:
      return "GEoCARE AI Assistant";
  }
}

async function runOpenAiCompatibleAgent(
  providerCfg: ReturnType<typeof resolveAiProvider>,
  question: string,
  history: ConversationTurn[],
  ctx: ToolExecutionContext,
  intent: CopilotIntent
): Promise<string | null> {
  const systemPrompt = [
    "Anda adalah GEoCARE AI, Hybrid AI Disaster Assistant untuk platform pemantauan bahaya geologi Indonesia (MAGMA Indonesia / PVMBG).",
    "Kemampuan Anda: memanggil tools untuk mengambil data aktual MAGMA, menganalisis lokasi pengguna, mencari pedoman mitigasi resmi (RAG), dan mengirim perintah aman untuk mengontrol peta MapLibre (filter marker, fokus lokasi, toggle layer, reset peta).",
    "Aturan wajib:",
    "1. Selalu panggil tool yang relevan sebelum menjawab pertanyaan tentang kondisi terkini, gunung api, gempa, gerakan tanah, tsunami, lokasi pengguna, atau laporan warga. Hanya panggil control_map jika pengguna secara eksplisit meminta mengubah tampilan/filter peta.",
    "2. DILARANG memprediksi waktu letusan/gempa/tsunami atau mengubah level status resmi PVMBG.",
    "3. DILARANG mengarang angka, nama pos evakuasi, atau koordinat. Jika data tidak tersedia, katakan dengan jujur.",
    "4. Jika Anda memanggil control_map dan hasilnya ok=true, sampaikan konfirmasi singkat dan natural tanpa tanda kurung kaku.",
    "5. GAYA PENULISAN (sangat penting): tulis seperti analis kebencanaan profesional yang ringkas dan nyaman dibaca. Gunakan 1 kalimat ringkasan pembuka, lalu pisahkan poin-poin penting dengan baris kosong dan bullet (`- Label: ringkasan singkat`). Hindari paragraf panjang/dinding teks, hindari penekanan berlebihan (**...** cukup pada label penting), hindari karakter em-dash.",
    `Status sumber data saat ini: ${ctx.geology.meta.dataSourceMode === "LIVE_MAGMA_API" ? "MAGMA API Live" : "Simulasi"}, cache=${ctx.geology.meta.cacheHit}, fetchedAt=${ctx.geology.meta.fetchedAt}.`,
    ctx.userCoordinates
      ? `Koordinat GPS/peta pengguna aktif: lat=${ctx.userCoordinates.latitude}, lng=${ctx.userCoordinates.longitude}.`
      : "Koordinat GPS/peta pengguna belum aktif.",
  ].join("\n");

  const messages: Record<string, unknown>[] = [
    { role: "system", content: systemPrompt },
    ...history.slice(-6).map((t) => ({ role: t.role, content: t.text })),
    { role: "user", content: question || "Berikan ringkasan pantauan geologi hari ini." },
  ];

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 16_000);

  try {
    for (let round = 0; round < 3; round += 1) {
      const res = await fetch(`${providerCfg.baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${providerCfg.apiKey}`,
        },
        body: JSON.stringify({
          model: providerCfg.model,
          temperature: 0.25,
          max_tokens: 520,
          messages,
          tools: AI_TOOL_DEFINITIONS,
          tool_choice: round === 0 ? "auto" : "auto",
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        return null;
      }

      const json = (await res.json()) as {
        choices?: {
          message?: {
            role?: string;
            content?: string | null;
            tool_calls?: {
              id: string;
              type: string;
              function: { name: string; arguments: string };
            }[];
          };
        }[];
      };

      const assistantMsg = json.choices?.[0]?.message;
      if (!assistantMsg) return null;

      if (assistantMsg.tool_calls && assistantMsg.tool_calls.length > 0) {
        messages.push(assistantMsg);
        for (const call of assistantMsg.tool_calls) {
          let parsedArgs: unknown = {};
          try {
            parsedArgs = call.function.arguments
              ? JSON.parse(call.function.arguments)
              : {};
          } catch {
            parsedArgs = {};
          }
          const result = await executeAiTool(call.function.name, parsedArgs, ctx);
          messages.push({
            role: "tool",
            tool_call_id: call.id,
            content: JSON.stringify(result),
          });
        }
        continue;
      }

      const text = assistantMsg.content?.trim();
      if (text) {
        return text.replace(/\u2014/g, ",");
      }
      return null;
    }

    // Final synthesis pass if all rounds used tool calls
    const finalRes = await fetch(`${providerCfg.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${providerCfg.apiKey}`,
      },
      body: JSON.stringify({
        model: providerCfg.model,
        temperature: 0.25,
        max_tokens: 500,
        messages,
      }),
      signal: controller.signal,
    });
    if (!finalRes.ok) return null;
    const finalJson = (await finalRes.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const finalText = finalJson.choices?.[0]?.message?.content?.trim();
    return finalText ? finalText.replace(/\u2014/g, ",") : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function runStructuredFallback(
  question: string,
  intent: CopilotIntent,
  ctx: ToolExecutionContext
): Promise<string> {
  const q = question.toLowerCase();

  if (intent === "map_interaction") {
    if (/\b(reset|kembalikan|seluruh indonesia)\b/.test(q)) {
      await executeAiTool("control_map", { action: "RESET_MAP_FILTER" }, ctx);
      return "Baik, filter peta sudah direset dan tampilan dikembalikan ke seluruh Indonesia.";
    }
    if (/\b(siaga)\b/.test(q) && /\b(gunung)\b/.test(q)) {
      await executeAiTool(
        "control_map",
        { action: "FILTER_MARKERS", category: "VOLCANO", status: "SIAGA" },
        ctx
      );
      await executeAiTool(
        "get_volcano_status",
        { status: "SIAGA", includeChart: true },
        ctx
      );
      return "Baik, peta sekarang memfilter kategori Gunung Api dengan sorotan status Siaga (Level III).";
    }
    if (/\b(area bahaya|krb)\b/.test(q)) {
      const enabled = !/\b(sembunyikan|matikan|nonaktifkan)\b/.test(q);
      await executeAiTool(
        "control_map",
        { action: "TOGGLE_MAP_LAYER", layer: "hazard_zones", enabled },
        ctx
      );
      return enabled
        ? "Baik, layer visualisasi Area Bahaya diaktifkan pada peta."
        : "Baik, layer visualisasi Area Bahaya disembunyikan dari peta.";
    }
    if (/\b(gerakan tanah|longsor)\b/.test(q)) {
      const hide = /\b(sembunyikan)\b/.test(q);
      await executeAiTool(
        "control_map",
        { action: "FILTER_MARKERS", category: hide ? "ALL" : "LANDSLIDE" },
        ctx
      );
      return hide
        ? "Kategori gerakan tanah tidak lagi difilter tunggal; peta menampilkan kategori gabungan."
        : "Baik, peta sekarang memfilter zona Gerakan Tanah.";
    }
    if (/\b(gempa)\b/.test(q)) {
      await executeAiTool(
        "control_map",
        { action: "FILTER_MARKERS", category: "EARTHQUAKE" },
        ctx
      );
      await executeAiTool("get_latest_earthquakes", { limit: 6 }, ctx);
      return "Baik, peta sekarang memfilter kejadian Gempa Bumi terbaru.";
    }
    const target = findVolcanoByName(ctx.geology.volcanoes, q);
    if (target) {
      await executeAiTool(
        "control_map",
        { action: "FOCUS_LOCATION", targetName: target.name },
        ctx
      );
      return `Baik, peta sekarang difokuskan ke ${target.name} (${target.statusLabel}).`;
    }
  }

  if (intent === "volcano_status") {
    const status = q.includes("awas")
      ? "AWAS"
      : q.includes("siaga")
        ? "SIAGA"
        : q.includes("waspada")
          ? "WASPADA"
          : undefined;
    await executeAiTool(
      "get_volcano_status",
      { status, includeChart: true },
      ctx
    );
    const awas = ctx.geology.volcanoes.filter((v) => v.level === 4);
    const siaga = ctx.geology.volcanoes.filter((v) => v.level === 3);
    const updated = new Date(ctx.geology.meta.fetchedAt).toLocaleString("id-ID");
    return `Berdasarkan data MAGMA Indonesia (${updated}): terdapat ${awas.length} gunung api Level IV (Awas) dan ${siaga.length} gunung api Level III (Siaga) dari total ${ctx.geology.volcanoes.length} gunung api yang dipantau. Patuhi radius larangan PVMBG di sekitar kawah aktif.`;
  }

  if (intent === "volcano_detail") {
    const vol = findVolcanoByName(ctx.geology.volcanoes, question);
    if (vol) {
      await executeAiTool("get_volcano_detail", { name: vol.name }, ctx);
      if (/\b(pos|pengungsian|barak|shelter|evakuasi)\b/.test(q)) {
        return `Data MAGMA Indonesia tidak mencantumkan alamat pos/barak pengungsian spesifik untuk ${vol.name} (${vol.province}). Untuk lokasi pos evakuasi resmi, silakan hubungi BPBD setempat atau ${vol.observerPost}, dan cek tab Respons Warga untuk laporan relawan.`;
      }
      return `${vol.name} (${vol.province}) berstatus resmi ${vol.statusLabel} dengan radius bahaya ${vol.exclusionRadiusKm} km berdasarkan ${vol.observerPost}. Pengamatan: ${vol.visualObservation} Rekomendasi utama: ${vol.officialRecommendations[0]}`;
    }
  }

  if (intent === "earthquake_latest" || intent === "earthquake_analysis") {
    await executeAiTool("get_latest_earthquakes", { limit: 6 }, ctx);
    const total = ctx.geology.earthquakes.length;
    const top = ctx.geology.earthquakes[0];
    return top
      ? `Tercatat ${total} kejadian gempa bumi aktif pada data terbaru. Kejadian teratas: ${top.title} (M${top.magnitude.toFixed(1)}, kedalaman ${top.depthKm} km, tsunami: ${top.tsunamiPotential === "WASPADA_TSUNAMI" ? "Waspada" : "Tidak berpotensi"}).`
      : "Belum ada kejadian gempa bumi signifikan pada data aktif saat ini.";
  }

  if (intent === "landslide_information") {
    await executeAiTool("get_landslide_info", {}, ctx);
    const high = ctx.geology.landslides.filter(
      (l) => l.susceptibilityLevel === "TINGGI"
    ).length;
    return `Tercatat ${ctx.geology.landslides.length} zona pemantauan gerakan tanah (${high} berkerentanan TINGGI). Waspadai retakan tanah dan rembesan air keruh di lereng saat hujan deras.`;
  }

  if (intent === "tsunami_information") {
    await executeAiTool("get_tsunami_info", {}, ctx);
    const docs = retrieveKnowledge("tsunami evakuasi", 1);
    const guide = docs[0]?.content ?? "";
    const statusText =
      ctx.geology.tsunamis.length > 0
        ? `Terdapat ${ctx.geology.tsunamis.length} pemantauan tsunami aktif pada data saat ini.`
        : "Tidak ada peringatan tsunami aktif pada data pemantauan saat ini.";
    return `${statusText} ${guide}`;
  }

  if (intent === "location_risk_analysis") {
    const res = (await executeAiTool("analyze_location_risk", {}, ctx)) as {
      available?: boolean;
      region?: string | null;
      nearestHazard?: {
        title: string;
        status: string;
        distanceKm: number;
        radiusKm: number;
      } | null;
    };
    if (!res.available) {
      return "Lokasi Anda belum diaktifkan. Silakan tekan tombol Cek GPS atau Klik Peta di bilah bawah agar GEoCARE dapat menganalisis potensi bahaya di sekitar posisi Anda.";
    }
    const regionLabel = res.region ? ` (${res.region})` : "";
    return res.nearestHazard
      ? `Analisis koordinat Anda${regionLabel}: titik bahaya terdekat adalah ${res.nearestHazard.title} (${res.nearestHazard.status}) pada jarak ${res.nearestHazard.distanceKm} km (radius referensi ${res.nearestHazard.radiusKm} km). Jarak bukan jaminan aman mutlak, jadi tetap pantau informasi resmi PVMBG/BMKG.`
      : `Analisis koordinat Anda${regionLabel} selesai, namun tidak ada titik bahaya terdekat yang terukur saat ini.`;
  }

  if (intent === "geology_education" || intent === "disaster_mitigation") {
    const docs = retrieveKnowledge(question, 2);
    for (const d of docs) ctx.collectedSources.add(d.source);
    if (docs.length > 0) {
      return `${docs[0].content} (Sumber: ${docs[0].source})`;
    }
  }

  await executeAiTool("get_site_overview", {}, ctx);
  const awas = ctx.geology.volcanoes.filter((v) => v.level === 4).length;
  const siaga = ctx.geology.volcanoes.filter((v) => v.level === 3).length;
  return `Ringkasan data aktif GEoCARE: ${ctx.geology.volcanoes.length} gunung api (${awas} Awas, ${siaga} Siaga), ${ctx.geology.earthquakes.length} gempa bumi, ${ctx.geology.landslides.length} zona gerakan tanah, dan ${ctx.reports.length} laporan warga. Anda bisa menanyakan detail gunung tertentu, gempa terbaru, analisis lokasi, atau meminta saya mengontrol peta.`;
}

export async function runHybridDisasterAssistant(params: {
  geology: GeologyApiResponse;
  question: string;
  history: ConversationTurn[];
  userCoordinates?: Coordinates | null;
  hazardId?: string | null;
}): Promise<CopilotGuidanceResponse> {
  const { geology, question, history, userCoordinates } = params;
  const ctx = createToolContext(geology, userCoordinates);
  const intent = classifyIntent(question, history, ctx);
  const providerCfg = resolveAiProvider();

  let reply: string | null = null;
  let usedAiProvider = false;

  if (providerCfg.provider === "groq" || providerCfg.provider === "openai") {
    reply = await runOpenAiCompatibleAgent(
      providerCfg,
      question,
      history,
      ctx,
      intent
    );
    if (reply) usedAiProvider = true;
  }

  if (!reply) {
    reply = await runStructuredFallback(question, intent, ctx);
  }

  if (ctx.collectedSources.size === 0) {
    ctx.collectedSources.add("MAGMA Indonesia (PVMBG)");
  }

  const dataStatusLabel =
    geology.meta.dataSourceMode === "LIVE_MAGMA_API"
      ? geology.meta.cacheHit
        ? `Data Cache (${geology.meta.cacheAgeSeconds}s)`
        : "Data Aktual (MAGMA Live)"
      : "Simulasi Data";

  const uniqueTables = ctx.collectedTables.filter(
    (t, idx, arr) => arr.findIndex((x) => x.title === t.title) === idx
  );
  const uniqueCharts = ctx.collectedCharts.filter(
    (c, idx, arr) => arr.findIndex((x) => x.title === c.title) === idx
  );

  return {
    hazardId: null,
    officialStatusSummary: getTitleForIntent(intent),
    distanceContext: null,
    plainLanguageDigest: reply,
    assistantReply: reply,
    glossary: [],
    evacuationSteps: [],
    goBagChecklist: [],
    guardrailNote: GUARDRAIL_NOTE,
    aiConfigured: providerCfg.provider !== "none" && usedAiProvider,
    engineMode: usedAiProvider ? "AI_PROVIDER" : "RULE_BASED_FALLBACK",
    engineBadgeLabel: usedAiProvider
      ? providerCfg.badgeLabel
      : "Mode Panduan Terstruktur",
    generatedAt: new Date().toISOString(),
    intent,
    title: getTitleForIntent(intent),
    dataStatusLabel,
    sources: Array.from(ctx.collectedSources),
    tables: uniqueTables.length > 0 ? uniqueTables : undefined,
    charts: uniqueCharts.length > 0 ? uniqueCharts : undefined,
    mapActions:
      ctx.collectedMapActions.length > 0 ? ctx.collectedMapActions : undefined,
    followUpQuestions: buildFollowUps(intent, ctx, question),
  };
}
