import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  assessNearestHazard,
  calculateHaversineKm,
  getHazardRadiusKm,
  getHazardStatusBadgeText,
  getHazardTitle,
} from "@/lib/geo";
import { magmaService } from "@/services/magma/client";
import type {
  CopilotGuidanceResponse,
  GeologicalHazard,
  GlossaryEntry,
} from "@/types/geology";

const CopilotRequestSchema = z.object({
  hazardId: z.string().max(80).nullable().optional(),
  userCoordinates: z
    .object({
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
    })
    .nullable()
    .optional(),
  customQuestion: z.string().trim().max(280).optional(),
});

const GEOLOGY_GLOSSARY: Record<string, string> = {
  "Awan Panas Guguran":
    "Aliran campuran gas panas, abu, dan bongkahan batu bersuhu ratusan derajat Celsius yang meluncur cepat menuruni lembah sungai gunung api.",
  "Tremor Harmonik":
    "Getaran gempa gunung api yang terekam menerus dengan frekuensi seragam, menandakan pergerakan fluida magma atau gas di dalam saluran kawah.",
  "Gempa Fase Banyak (Hybrid)":
    "Gempa vulkanik dangkal yang mencerminkan pertumbuhan kubah lava atau dorongan magma baru mendekati permukaan kawah.",
  "Guguran Lava Pijar":
    "Runtuhan batuan lava panas membara dari ujung kubah lava yang menggelinding mengikuti alur sungai hulu.",
  "Banjir Lahar Hujan":
    "Aliran lumpur pekat bercampur batu dan pasir sisa letusan gunung api yang terbawa air hujan deras melalui sungai berhulu di puncak.",
  "Radius Sektoral":
    "Batas jarak larangan beraktivitas pada arah mata angin tertentu yang lebih jauh dibanding radius melingkar karena bukaan kawah atau arah lembah sungai.",
  "Lontaran Batu Pijar":
    "Material batuan panas yang terlontar dari kawah saat terjadi letusan eksplosif dan berbahaya di sekitar puncak.",
  "Aliran Lahar":
    "Campuran rombakan material vulkanik dan air yang mengalir deras di sepanjang alur sungai.",
  "Gempa Hembusan":
    "Getaran kecil di kawah saat gunung api melepaskan tekanan uap air dan gas vulkanik ke udara.",
  "Gas Solfatara":
    "Hembusan gas belerang dari celah kawah yang berbau menyengat dan dapat mengganggu pernapasan bila terhirup pekat saat cuaca mendung.",
  "Gempa Vulkanik Dalam":
    "Getaran akibat retakan batuan di kedalaman bawah tubuh gunung api ketika tekanan magma meningkat.",
  "Gempa Kerak Dangkal":
    "Gempa bumi dengan pusat kedalaman kurang dari 30 km di darat sehingga guncangannya terasa kuat di permukaan meski magnitudonya menengah.",
  "Skala MMI":
    "Ukuran kekuatan guncangan gempa berdasarkan apa yang dirasakan warga dan dampaknya pada bangunan.",
  "Sesar Aktif":
    "Patahan batuan di kerak bumi yang masih bergerak dan dapat memicu gempa darat.",
  "Zona Subduksi":
    "Pertemuan dua lempeng tektonik di dasar laut tempat satu lempeng menunjam ke bawah lempeng lainnya.",
  "Gempa Susulan":
    "Rangkaian gempa bermagnitudo lebih kecil setelah gempa utama ketika batuan kerak bumi mencari keseimbangan baru.",
  "Titik Kumpul Vertikal":
    "Bangunan bertingkat kokoh atau bukit tinggi yang dipakai sebagai tempat evakuasi cepat terhadap bahaya tsunami.",
  "Gerakan Tanah":
    "Perpindahan massa tanah atau batuan menuruni lereng yang dikenal masyarakat sebagai tanah longsor.",
  "Retakan Tapal Kuda":
    "Rekahan tanah melengkung di bagian atas lereng yang menjadi tanda awal tanah mulai bergerak sebelum longsor terjadi.",
  "Pelapukan Tuf Vulkanik":
    "Lapisan tanah gembur hasil pelapukan abu gunung api purba yang mudah jenuh air saat hujan lebat.",
};

const GUARDRAIL_NOTE =
  "Asisten Edukasi GEOCARE tidak memprediksi waktu letusan, tidak menaksir magnitudo gempa berikutnya, dan tidak mengubah status resmi MAGMA Indonesia (PVMBG).";

function buildGlossaryForHazard(hazard: GeologicalHazard): GlossaryEntry[] {
  return hazard.technicalTerms.map((term) => ({
    term,
    plainExplanation:
      GEOLOGY_GLOSSARY[term] ||
      "Istilah pemantauan resmi PVMBG untuk menjelaskan kondisi fisik bahaya geologi di sekitar titik pengamatan.",
  }));
}

function buildChecklistForHazard(hazard: GeologicalHazard) {
  const common = [
    {
      id: "doc-id",
      label: "Salinan KTP, KK, dan dokumen penting dalam plastik kedap air",
      reason: "Memudahkan pendataan keluarga dan layanan darurat di pos pengungsian.",
    },
    {
      id: "water-food",
      label: "Air minum kemasan & makanan siap santap untuk 72 jam",
      reason: "Menjaga kecukupan energi selama masa transisi evakuasi awal.",
    },
    {
      id: "power-light",
      label: "Senter kepala, baterai cadangan, peluit darurat, dan powerbank penuh",
      reason: "Listrik jaringan sering padam saat bencana geologi terjadi pada malam hari.",
    },
    {
      id: "first-aid",
      label: "Kotak P3K dan obat rutin pribadi minimal kebutuhan 7 hari",
      reason: "Pasokan obat khusus belum tentu langsung tersedia di posko hari pertama.",
    },
  ];

  if (hazard.kind === "volcano") {
    return [
      {
        id: "mask-goggles",
        label: "Masker N95 / kain berlapis & kacamata pelindung tertutup",
        reason: "Partikel abu vulkanik bersifat tajam (silika halus) dan mengiritasi paru-paru serta kornea mata.",
      },
      ...common,
    ];
  }

  if (hazard.kind === "earthquake" || hazard.kind === "tsunami") {
    return [
      {
        id: "footwear-whistle",
        label: "Alas kaki beralas tebal & sarung tangan kerja",
        reason: "Melindungi kaki dan tangan dari pecahan kaca serta puing bangunan pascaguncangan.",
      },
      ...common,
    ];
  }

  return [
    {
      id: "raincoat-boots",
      label: "Jas hujan terang & sepatu anti-selip",
      reason: "Evakuasi gerakan tanah umumnya berlangsung di tengah hujan deras pada jalur licin.",
    },
    ...common,
  ];
}

function composeSpecificReply(
  targetHazard: GeologicalHazard,
  plainDigest: string,
  distanceKm: number | null,
  customQuestion?: string
): string {
  if (!customQuestion) {
    return plainDigest;
  }

  const title = getHazardTitle(targetHazard);
  const radiusKm = getHazardRadiusKm(targetHazard);
  const qLower = customQuestion.toLowerCase();

  if (
    qLower.includes("kapan meletus") ||
    qLower.includes("prediksi") ||
    qLower.includes("naik level") ||
    qLower.includes("turun level") ||
    qLower.includes("gempa berikutnya")
  ) {
    return `Sesuai aturan keselamatan resmi PVMBG, GEOCARE tidak dapat memprediksi kapan letusan, perubahan level, atau gempa berikutnya akan terjadi. Penetapan status resmi ${title} sepenuhnya merupakan kewenangan PVMBG - Badan Geologi. Saat ini ikuti batas aman radius ${radiusKm} km yang berlaku.`;
  }

  if (qLower.includes("evakuasi") || qLower.includes("langkah")) {
    const distanceNote =
      distanceKm !== null
        ? `Posisi Anda tercatat ${distanceKm} km dari pusat ${title} (radius bahaya resmi ${radiusKm} km). `
        : "";
    return `${distanceNote}Langkah prioritas untuk ${title}: ${targetHazard.officialRecommendations.join(" ")} Ikuti rambu jalur evakuasi desa menuju titik kumpul BPBD terdekat.`;
  }

  if (qLower.includes("tas siaga") || qLower.includes("72 jam")) {
    const items = buildChecklistForHazard(targetHazard)
      .map((item) => item.label)
      .join("; ");
    return `Untuk menghadapi potensi dampak ${title}, siapkan Tas Siaga 72 Jam berisi: ${items}. Anda juga dapat mencentang daftar perlengkapan interaktif pada laci "Checklist Tas Siaga 72 Jam" di bawah percakapan ini.`;
  }

  if (qLower.includes("arti status") || qLower.includes("level")) {
    if (targetHazard.kind === "volcano") {
      const levelMeanings: Record<number, string> = {
        4: "Level IV (Awas) adalah tingkat tertinggi pada skala gunung api Indonesia: erupsi utama sedang berlangsung atau berpotensi mengancam permukiman sekitar sehingga radius larangan wajib dikosongkan penuh.",
        3: "Level III (Siaga) menandakan peningkatan aktivitas vulkanik yang nyata (guguran lava atau awan panas) sehingga warga dilarang masuk ke radius maupun sektor sungai yang ditetapkan PVMBG.",
        2: "Level II (Waspada) berarti aktivitas kawah dan kegempaan berada di atas kondisi normal; masyarakat tetap dapat beraktivitas di luar batas radius kawah sambil mewaspadai alur sungai berhulu di puncak.",
        1: "Level I (Normal) menandakan aktivitas dasar gunung api stabil tanpa tanda peningkatan magma permukaan, namun pengunjung tetap dilarang mendekati bibir kawah beracun.",
      };
      return `${targetHazard.name} berstatus resmi ${targetHazard.statusLabel}. ${levelMeanings[targetHazard.level]} Pos pemantau rujukan: ${targetHazard.observerPost}.`;
    }
    return plainDigest;
  }

  if (qLower.includes("abu") || qLower.includes("masker") || qLower.includes("lahar") || qLower.includes("sungai")) {
    return `Panduan perlindungan abu vulkanik dan lahar di sekitar ${title}: gunakan masker N95 atau kain lembap berlapis serta kacamata pelindung tertutup saat berada di luar rumah, tutup ventilasi rumah maupun sumur terbuka, dan jauhi bantaran sungai yang berhulu di puncak minimal 500 meter ketika puncak terlihat mendung atau hujan.`;
  }

  return `${plainDigest} Rekomendasi utama PVMBG saat ini: ${targetHazard.officialRecommendations[0]}`;
}

function buildRuleBasedGuidance(
  targetHazard: GeologicalHazard,
  distanceKm: number | null,
  customQuestion?: string
): Omit<
  CopilotGuidanceResponse,
  "aiConfigured" | "engineMode" | "engineBadgeLabel" | "generatedAt"
> {
  const title = getHazardTitle(targetHazard);
  const badge = getHazardStatusBadgeText(targetHazard);
  const radiusKm = getHazardRadiusKm(targetHazard);

  let distanceContext: string | null = null;
  if (distanceKm !== null) {
    if (distanceKm <= radiusKm) {
      distanceContext = `Posisi Anda ${distanceKm} km dari ${title} (di dalam radius bahaya ${radiusKm} km).`;
    } else if (distanceKm <= radiusKm * 2) {
      distanceContext = `Posisi Anda ${distanceKm} km dari ${title} (zona penyangga di luar radius inti ${radiusKm} km).`;
    } else {
      distanceContext = `Posisi Anda ${distanceKm} km dari ${title} (aman di luar radius bahaya ${radiusKm} km).`;
    }
  }

  let plainDigest = "";
  if (targetHazard.kind === "volcano") {
    plainDigest = `${targetHazard.name} berstatus resmi ${targetHazard.statusLabel} berdasarkan pantauan ${targetHazard.observerPost}. Area dalam radius ${targetHazard.exclusionRadiusKm} km${targetHazard.sectoralWarning ? ` serta ${targetHazard.sectoralWarning}` : ""} wajib bebas dari aktivitas warga maupun wisata.`;
  } else if (targetHazard.kind === "earthquake") {
    plainDigest = `${targetHazard.title} tercatat bermagnitudo M ${targetHazard.magnitude.toFixed(1)} pada kedalaman ${targetHazard.depthKm} km (${targetHazard.feltScaleMMI}). Status tsunami resmi: ${targetHazard.tsunamiPotential === "TIDAK_BERPOTENSI" ? "Tidak berpotensi tsunami" : "Waspada tsunami"}. Periksa keutuhan struktur bangunan sebelum masuk kembali.`;
  } else if (targetHazard.kind === "landslide") {
    plainDigest = `${targetHazard.title} berada pada tingkat kerentanan gerakan tanah ${targetHazard.susceptibilityLevel}, dipicu oleh ${targetHazard.rainfallTrigger.toLowerCase()}. Pantau tanda retakan tanah atau rembesan air keruh di lereng.`;
  } else {
    plainDigest = `${targetHazard.title} berstatus ${targetHazard.advisoryLevel} untuk pesisir ${targetHazard.coastalZones.join(", ")}. Kenali jalur evakuasi menuju titik tinggi terdekat.`;
  }

  const assistantReply = composeSpecificReply(
    targetHazard,
    plainDigest,
    distanceKm,
    customQuestion
  );

  return {
    hazardId: targetHazard.id,
    officialStatusSummary: `${title} (${badge})`,
    distanceContext,
    plainLanguageDigest: plainDigest,
    assistantReply,
    glossary: buildGlossaryForHazard(targetHazard),
    evacuationSteps: [
      ...targetHazard.officialRecommendations,
      "Simpan kontak darurat BPBD setempat dan ikuti arahan petugas resmi di lapangan.",
    ],
    goBagChecklist: buildChecklistForHazard(targetHazard),
    guardrailNote: GUARDRAIL_NOTE,
  };
}

async function enrichReplyWithAiProvider(
  baseReply: string,
  officialStatusSummary: string,
  recommendations: string[],
  customQuestion?: string
): Promise<string | null> {
  const apiKey = process.env.AI_API_KEY?.trim();
  if (!apiKey) {
    return null;
  }

  const provider = (process.env.AI_PROVIDER || "gemini").toLowerCase();
  const model = process.env.AI_MODEL || "gemini-2.5-flash";

  const systemInstruction = [
    "Anda adalah Asisten Edukasi Mitigasi GEOCARE untuk data resmi MAGMA Indonesia (PVMBG).",
    "ATURAN MUTLAK ANTI-DISKUALIFIKASI:",
    "1. DILARANG memprediksi waktu letusan, gempa berikutnya, atau mengubah/menafsirkan ulang level status gunung api.",
    "2. Gunakan hanya status resmi dan rekomendasi resmi yang diberikan.",
    "3. Jawab dalam Bahasa Indonesia yang jernih, tenang, singkat (maksimal 3 kalimat), tanpa karakter em-dash dan tanpa klaim berlebihan.",
  ].join("\n");

  const userPrompt = [
    `Status Resmi: ${officialStatusSummary}`,
    `Konteks Dasar: ${baseReply}`,
    `Rekomendasi Resmi PVMBG: ${recommendations.join(" | ")}`,
    customQuestion
      ? `Pertanyaan Warga: ${customQuestion}`
      : "Sampaikan ringkasan edukasi mitigasi singkat yang nyaman dibaca warga awam.",
  ].join("\n");

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6_000);

  try {
    if (provider === "openai") {
      const baseUrl = process.env.AI_BASE_URL || "https://api.openai.com/v1";
      const res = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          temperature: 0.2,
          max_tokens: 240,
          messages: [
            { role: "system", content: systemInstruction },
            { role: "user", content: userPrompt },
          ],
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        return null;
      }
      const json = (await res.json()) as {
        choices?: { message?: { content?: string } }[];
      };
      const text = json.choices?.[0]?.message?.content?.trim();
      return text ? text.replace(/\u2014/g, ",") : null;
    }

    const geminiBase =
      process.env.AI_BASE_URL ||
      "https://generativelanguage.googleapis.com/v1beta";
    const res = await fetch(
      `${geminiBase}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemInstruction }] },
          contents: [{ role: "user", parts: [{ text: userPrompt }] }],
          generationConfig: { temperature: 0.2, maxOutputTokens: 240 },
        }),
        signal: controller.signal,
      }
    );

    if (!res.ok) {
      return null;
    }
    const json = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const text = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    return text ? text.replace(/\u2014/g, ",") : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function POST(request: NextRequest) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Payload JSON tidak valid." },
      { status: 400 }
    );
  }

  const parsed = CopilotRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Validasi parameter AI Copilot gagal.",
        issues: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  try {
    const geology = await magmaService.getCombinedGeology();
    const allHazards: GeologicalHazard[] = [
      ...geology.volcanoes,
      ...geology.earthquakes,
      ...geology.landslides,
      ...geology.tsunamis,
    ];

    if (allHazards.length === 0) {
      return NextResponse.json(
        { error: "Belum ada data geologi aktif untuk dianalisis." },
        { status: 404 }
      );
    }

    const { hazardId, userCoordinates, customQuestion } = parsed.data;
    let targetHazard: GeologicalHazard | undefined = hazardId
      ? allHazards.find((item) => item.id === hazardId)
      : undefined;

    if (!targetHazard && userCoordinates) {
      const nearest = assessNearestHazard(userCoordinates, allHazards);
      targetHazard = nearest?.hazard;
    }

    if (!targetHazard) {
      targetHazard = allHazards[0];
    }

    const distanceKm = userCoordinates
      ? calculateHaversineKm(userCoordinates, targetHazard.coordinates)
      : null;

    const baseGuidance = buildRuleBasedGuidance(
      targetHazard,
      distanceKm,
      customQuestion
    );

    const hasApiKey = Boolean(process.env.AI_API_KEY?.trim());
    const provider = (process.env.AI_PROVIDER || "gemini").toLowerCase();

    const aiText = await enrichReplyWithAiProvider(
      baseGuidance.assistantReply,
      baseGuidance.officialStatusSummary,
      targetHazard.officialRecommendations,
      customQuestion
    );

    const engineBadgeLabel = aiText
      ? provider === "openai"
        ? "OpenAI Aktif"
        : "Gemini AI Aktif"
      : "Mode Panduan Terstruktur";

    const responsePayload: CopilotGuidanceResponse = {
      ...baseGuidance,
      assistantReply: aiText || baseGuidance.assistantReply,
      aiConfigured: hasApiKey && Boolean(aiText),
      engineMode: aiText ? "AI_PROVIDER" : "RULE_BASED_FALLBACK",
      engineBadgeLabel,
      generatedAt: new Date().toISOString(),
    };

    return NextResponse.json(responsePayload, { status: 200 });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Gagal menyusun panduan mitigasi kontekstual.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
