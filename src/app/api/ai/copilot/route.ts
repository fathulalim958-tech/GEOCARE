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
    "Aliran campuran gas panas, abu, dan bongkahan batu bersuhu ratusan derajat Celsius yang meluncur cepat menuruni lembah sungai gunung api (sering disebut wedhus gembel).",
  "Tremor Harmonik":
    "Getaran gempa gunung api yang terekam menerus dengan frekuensi seragam, menandakan pergerakan fluida magma atau gas di dalam saluran kawah.",
  "Gempa Fase Banyak (Hybrid)":
    "Gempa vulkanik dangkal yang mencerminkan pertumbuhan kubah lava atau dorongan magma baru mendekati permukaan kawah.",
  "Guguran Lava Pijar":
    "Runtuhan batuan lava panas membara dari ujung kubah atau lidah lava yang menggelinding mengikuti alur sungai hulu.",
  "Banjir Lahar Hujan":
    "Aliran lumpur pekat bercampur batu dan pasir sisa letusan gunung api yang terbawa air hujan deras melalui sungai berhulu di puncak.",
  "Radius Sektoral":
    "Batas jarak larangan beraktivitas pada arah mata angin tertentu yang lebih jauh dibanding radius melingkar karena bukaan kawah atau arah lembah sungai.",
  "Lontaran Batu Pijar":
    "Material batuan panas yang terlontar dari kawah saat terjadi letusan eksplosif dan berbahaya di sekitar puncak.",
  "Aliran Lahar":
    "Campuran rombakan material vulkanik dan air yang mengalir deras seperti adukan beton basah di sepanjang alur sungai.",
  "Gempa Hembusan":
    "Getaran kecil di kawah saat gunung api melepaskan tekanan uap air dan gas vulkanik ke udara.",
  "Gas Solfatara":
    "Hembusan gas belerang dari celah kawah yang berbau menyengat dan dapat mengganggu pernapasan bila terhirup pekat saat cuaca mendung.",
  "Gempa Vulkanik Dalam":
    "Getaran akibat retakan batuan di kedalaman bawah tubuh gunung api ketika tekanan magma meningkat.",
  "Gempa Kerak Dangkal":
    "Gempa bumi dengan pusat kedalaman kurang dari 30 km di darat, sehingga guncangannya terasa kuat di permukaan meski magnitudonya menengah.",
  "Skala MMI":
    "Ukuran kekuatan guncangan gempa berdasarkan apa yang dirasakan warga dan dampak pada bangunan (misal III-IV MMI terasa di dalam rumah seperti truk berat lewat).",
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
  "Batasan Kepatuhan PVMBG: Asisten Edukasi GEOCARE tidak memprediksi waktu letusan, tidak menaksir magnitudo gempa berikutnya, dan tidak mengubah status resmi MAGMA Indonesia (PVMBG).";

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

function buildRuleBasedGuidance(
  targetHazard: GeologicalHazard,
  distanceKm: number | null,
  customQuestion?: string
): Omit<CopilotGuidanceResponse, "engineMode" | "generatedAt"> {
  const title = getHazardTitle(targetHazard);
  const badge = getHazardStatusBadgeText(targetHazard);
  const radiusKm = getHazardRadiusKm(targetHazard);

  let distanceContext: string | null = null;
  if (distanceKm !== null) {
    if (distanceKm <= radiusKm) {
      distanceContext = `Lokasi terpilih berjarak ${distanceKm} km dari pusat ${title}, berada DI DALAM radius bahaya resmi (${radiusKm} km). Prioritaskan keluar dari zona larangan sesuai arahan pos pengamatan.`;
    } else if (distanceKm <= radiusKm * 2) {
      distanceContext = `Lokasi terpilih berjarak ${distanceKm} km dari pusat ${title}, berada di zona penyangga di luar radius inti (${radiusKm} km). Siapkan tas siaga dan pantau jalur sungai maupun arah angin.`;
    } else {
      distanceContext = `Lokasi terpilih berjarak ${distanceKm} km dari pusat ${title}, berada di luar radius bahaya resmi (${radiusKm} km).`;
    }
  }

  let plainDigest = "";
  if (targetHazard.kind === "volcano") {
    plainDigest = `${targetHazard.name} saat ini berstatus resmi ${targetHazard.statusLabel} berdasarkan pemantauan ${targetHazard.observerPost}. Artinya bagi warga: aktivitas kawah dan kegempaan masih aktif sehingga area dalam radius ${targetHazard.exclusionRadiusKm} km${targetHazard.sectoralWarning ? ` serta ${targetHazard.sectoralWarning}` : ""} wajib dikosongkan dari aktivitas warga maupun wisata.`;
  } else if (targetHazard.kind === "earthquake") {
    plainDigest = `Telah tercatat ${targetHazard.title} bermagnitudo M ${targetHazard.magnitude.toFixed(1)} pada kedalaman ${targetHazard.depthKm} km (${targetHazard.feltScaleMMI}). Status potensi tsunami resmi: ${targetHazard.tsunamiPotential === "TIDAK_BERPOTENSI" ? "Tidak berpotensi tsunami" : "Waspada tsunami"}. Fokus utama warga adalah memeriksa keretakan struktur bangunan dan mewaspadai gempa susulan.`;
  } else if (targetHazard.kind === "landslide") {
    plainDigest = `${targetHazard.title} memiliki tingkat kerentanan gerakan tanah ${targetHazard.susceptibilityLevel}. Tanah pelapukan vulkanik pada lereng curam mudah jenuh saat ${targetHazard.rainfallTrigger.toLowerCase()}, sehingga warga di bawah maupun di bibir tebing wajib mengamati munculnya retakan tanah atau rembesan air keruh.`;
  } else {
    plainDigest = `${targetHazard.title} berada pada status ${targetHazard.advisoryLevel} untuk kawasan ${targetHazard.coastalZones.join(", ")}. Pastikan keluarga mengenali rute evakuasi menuju tempat tinggi terdekat.`;
  }

  if (customQuestion) {
    const qLower = customQuestion.toLowerCase();
    if (
      qLower.includes("kapan meletus") ||
      qLower.includes("prediksi") ||
      qLower.includes("naik level") ||
      qLower.includes("turun level")
    ) {
      plainDigest +=
        " Catatan atas pertanyaan Anda: sistem ini tidak dapat memprediksi kapan letusan atau perubahan level terjadi. Penetapan perubahan status hanya diterbitkan secara resmi oleh PVMBG - Badan Geologi.";
    } else if (qLower.includes("abu") || qLower.includes("masker")) {
      plainDigest +=
        " Untuk perlindungan hujan abu: tutup ventilasi rumah dengan kain lembap, gunakan masker N95 serta kacamata tertutup saat keluar ruangan, dan bersihkan atap secara bertahap agar tidak runtuh karena beban abu basah.";
    } else if (qLower.includes("lahar") || qLower.includes("sungai")) {
      plainDigest +=
        " Untuk kewaspadaan lahar hujan: jauhi bantaran sungai yang berhulu di gunung api minimal 500 meter saat mendung atau hujan di area puncak, meskipun di hilir cuaca terlihat cerah.";
    }
  }

  const evacuationSteps = [
    ...targetHazard.officialRecommendations,
    "Simpan nomor darurat BPBD setempat serta ikuti arahan petugas resmi di lapangan.",
  ];

  return {
    hazardId: targetHazard.id,
    officialStatusSummary: `${title} - ${badge}`,
    distanceContext,
    plainLanguageDigest: plainDigest,
    glossary: buildGlossaryForHazard(targetHazard),
    evacuationSteps,
    goBagChecklist: buildChecklistForHazard(targetHazard),
    guardrailNote: GUARDRAIL_NOTE,
  };
}

// Optional live LLM enrichment constrained strictly to plain-language education without changing official status.
async function enrichDigestWithAiProvider(
  baseDigest: string,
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
    "3. Jelaskan dalam Bahasa Indonesia yang jernih, tenang, singkat (maksimal 3 kalimat), tanpa tanda em-dash dan tanpa klaim berlebihan.",
  ].join("\n");

  const userPrompt = [
    `Status Resmi: ${officialStatusSummary}`,
    `Konteks Dasar: ${baseDigest}`,
    `Rekomendasi Resmi PVMBG: ${recommendations.join(" | ")}`,
    customQuestion
      ? `Pertanyaan Warga: ${customQuestion}`
      : "Buat ringkasan edukasi mitigasi singkat yang mudah dipahami warga awam.",
  ].join("\n");

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6_000);

  try {
    if (provider === "openai") {
      const baseUrl =
        process.env.AI_BASE_URL || "https://api.openai.com/v1";
      const res = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          temperature: 0.2,
          max_tokens: 220,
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
          generationConfig: { temperature: 0.2, maxOutputTokens: 220 },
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

    const aiText = await enrichDigestWithAiProvider(
      baseGuidance.plainLanguageDigest,
      baseGuidance.officialStatusSummary,
      targetHazard.officialRecommendations,
      customQuestion
    );

    const responsePayload: CopilotGuidanceResponse = {
      ...baseGuidance,
      plainLanguageDigest: aiText || baseGuidance.plainLanguageDigest,
      engineMode: aiText ? "AI_PROVIDER" : "RULE_BASED_FALLBACK",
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
