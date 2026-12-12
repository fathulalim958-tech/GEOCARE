export interface KnowledgeDocument {
  id: string;
  title: string;
  source: string;
  category:
    | "earthquake"
    | "volcano"
    | "tsunami"
    | "landslide"
    | "alert_levels"
    | "glossary"
    | "preparedness"
    | "platform";
  keywords: string[];
  content: string;
}

export const KNOWLEDGE_BASE: KnowledgeDocument[] = [
  {
    id: "pvmbg-volcano-levels",
    title: "Tingkat Aktivitas Gunung Api (PVMBG)",
    source: "PVMBG - Badan Geologi / MAGMA Indonesia",
    category: "alert_levels",
    keywords: [
      "level",
      "normal",
      "waspada",
      "siaga",
      "awas",
      "status",
      "perbedaan",
      "arti",
      "gunung",
      "pvmbg",
    ],
    content:
      "PVMBG menetapkan 4 tingkat aktivitas gunung api: Level I (Normal) berarti aktivitas berada di tingkat dasar tanpa gejala peningkatan. Level II (Waspada) berarti teramati peningkatan aktivitas seismik atau visual di atas normal; masyarakat diminta menjauhi radius berbahaya kawah. Level III (Siaga) berarti kecenderungan aktivitas mengarah ke erupsi; masyarakat di kawasan rawan wajib menyiapkan pengungsian dan mematuhi radius sektoral. Level IV (Awas) berarti potensi erupsi besar atau berbahaya sangat tinggi; kawasan terancam wajib segera dikosongkan sesuai arahan otoritas resmi.",
  },
  {
    id: "pvmbg-krb-zones",
    title: "Klasifikasi Kawasan Rawan Bencana (KRB) Gunung Api",
    source: "PVMBG - Badan Geologi",
    category: "volcano",
    keywords: ["krb", "krb i", "krb ii", "krb iii", "kawasan", "rawan", "zona", "peta", "poligon"],
    content:
      "KRB gunung api dibagi menjadi tiga: KRB I berpotensi terlanda lahar hujan, banjir bandang, dan perluasan awan panas/hujan abu. KRB II berpotensi terlanda awan panas, aliran lava, guguran batu pijar, dan hujan abu lebat. KRB III merupakan kawasan paling dekat puncak/kawah yang sering terlanda awan panas, aliran lava, gas beracun, serta lontaran batu pijar dan tidak direkomendasikan untuk permukiman permanen.",
  },
  {
    id: "bnpb-volcano-eruption-safety",
    title: "Panduan Keselamatan Saat Erupsi Gunung Api & Hujan Abu",
    source: "BNPB & PVMBG",
    category: "volcano",
    keywords: [
      "erupsi",
      "meletus",
      "abu",
      "hujan abu",
      "masker",
      "lahar",
      "awan panas",
      "keselamatan",
      "rekomendasi",
    ],
    content:
      "Sebelum erupsi: kenali jalur evakuasi, titik kumpul, dan siapkan masker serta kacamata pelindung. Saat erupsi dan hujan abu: patuhi radius larangan PVMBG, segera mengungsi jika diperintahkan BPBD, tetap di dalam ruangan dengan pintu/jendela tertutup, gunakan masker N95 atau kain berlapis saat harus keluar, dan jauhi alur sungai berhulu di puncak saat hujan deras karena bahaya banjir lahar. Setelah erupsi: bersihkan tumpukan abu tebal di atap dengan hati-hati, hindari kontak langsung abu dengan mata/kulit, dan pantau informasi resmi sebelum kembali.",
  },
  {
    id: "bmkg-earthquake-mitigation",
    title: "Mitigasi Gempa Bumi (Sebelum, Saat, Setelah)",
    source: "BMKG & BNPB",
    category: "earthquake",
    keywords: [
      "gempa",
      "guncangan",
      "sebelum",
      "saat",
      "setelah",
      "lindungi kepala",
      "evakuasi",
      "bangunan",
      "susulan",
    ],
    content:
      "Sebelum gempa: periksa kekuatan bangunan, amankan lemari tinggi ke dinding, dan tentukan jalur keluar. Saat gempa: terapkan Drop, Cover, Hold On (Merunduk, Lindungi kepala di bawah meja kokoh, dan Berpegangan). Jauhi kaca, rak, dan benda menggantung. Jangan gunakan lift. Jika di luar ruangan, menjauhlah dari gedung, pohon, dan tiang listrik. Setelah gempa: keluar dengan tertib lewat tangga darurat, periksa retakan struktur dan potensi kebocoran gas/listrik, jauhi bangunan rusak, dan pantau info gempa susulan resmi BMKG.",
  },
  {
    id: "bmkg-tsunami-preparedness",
    title: "Kesiapsiagaan & Evakuasi Tsunami",
    source: "BMKG & BNPB",
    category: "tsunami",
    keywords: [
      "tsunami",
      "laut",
      "surut",
      "gelombang",
      "evakuasi",
      "pesisir",
      "pantai",
      "20 detik",
      "peringatan",
    ],
    content:
      "Tanda alam bahaya tsunami di pesisir meliputi guncangan gempa bumi kuat atau terasa lama (lebih dari 20 detik), suara gemuruh dari arah laut, serta air laut yang surut secara tiba-tiba. Jika melihat tanda tersebut, segera lakukan evakuasi mandiri menuju tempat tinggi atau bukit/bangunan evakuasi vertikal tanpa menunggu peringatan resmi. Tetap di lokasi aman hingga otoritas resmi mencabut peringatan, karena gelombang tsunami dapat datang berulang kali.",
  },
  {
    id: "pvmbg-landslide-guide",
    title: "Panduan Menghadapi Gerakan Tanah / Longsor",
    source: "PVMBG & BNPB",
    category: "landslide",
    keywords: [
      "longsor",
      "gerakan tanah",
      "lereng",
      "retakan",
      "hujan",
      "tebing",
      "menyelamatkan",
      "tanda",
    ],
    content:
      "Tanda awal gerakan tanah meliputi munculnya retakan baru di tanah/lereng atau dinding rumah, pohon/tiang listrik yang mulai miring, serta air mata air atau sungai yang tiba-tiba keruh atau menyurut saat hujan deras. Saat terjadi longsor, segera menjauhi lereng menuju area datar dan terbuka yang stabil, jangan melintasi material longsoran, dan laporkan kondisi kepada BPBD setempat. Setelah longsor, waspadai longsor susulan dan hindari kembali sebelum dinyatakan aman oleh petugas.",
  },
  {
    id: "bnpb-gobag-72h",
    title: "Tas Siaga Bencana 72 Jam",
    source: "BNPB",
    category: "preparedness",
    keywords: [
      "tas siaga",
      "72 jam",
      "siapkan",
      "logistik",
      "p3k",
      "dokumen",
      "evakuasi",
      "keluarga",
    ],
    content:
      "Tas siaga bencana 72 jam sebaiknya berisi: air minum minimal 3 liter per orang, makanan siap santap tahan lama, kotak P3K dan obat-obatan pribadi rutin, masker N95/kain berlapis, senter beserta baterai cadangan, powerbank penuh, peluit darurat, jas hujan atau selimut ringan, uang tunai secukupnya, pakaian ganti, serta salinan dokumen penting (KTP, KK, surat tanah/asuransi) dalam kantong kedap air.",
  },
  {
    id: "bnpb-evacuation-warning",
    title: "Prosedur Jalur Evakuasi & Respons Peringatan Bencana",
    source: "BNPB & BPBD",
    category: "preparedness",
    keywords: [
      "jalur evakuasi",
      "titik kumpul",
      "peringatan",
      "darurat",
      "pos",
      "pengungsian",
      "bpbd",
      "aman",
    ],
    content:
      "Jalur evakuasi yang aman harus bebas hambatan, menjauhi area rawan (alur sungai lahar, lereng labil, pantai datar, atau bangunan rapuh), memiliki pencahayaan/rambu jelas, dan mengarah ke titik kumpul resmi. Saat menerima peringatan dini resmi dari PVMBG, BMKG, atau BPBD, tetap tenang, hentikan aktivitas di zona bahaya, ikuti instruksi petugas setempat, bantu kelompok rentan (lansia, anak-anak, penyandang disabilitas), dan bawa tas siaga bencana.",
  },
  {
    id: "glossary-geology-terms",
    title: "Istilah Geologi dan Kebencanaan Umum",
    source: "PVMBG & BMKG",
    category: "glossary",
    keywords: [
      "istilah",
      "kamus",
      "arti",
      "mmi",
      "skala",
      "tremor",
      "harmonik",
      "sesar",
      "subduksi",
      "awan panas",
      "lahar",
      "solfatara",
    ],
    content:
      "Awan Panas Guguran adalah aliran gas panas, abu, dan batuan bersuhu ratusan derajat Celsius yang meluncur cepat menuruni lembah gunung api. Tremor Harmonik adalah getaran menerus berfrekuensi seragam tanda pergerakan magma/gas. Banjir Lahar Hujan adalah aliran lumpur dan batu sisa letusan yang terbawa hujan deras melalui sungai berhulu puncak. Skala MMI mengukur kekuatan guncangan gempa berdasarkan dampak yang dirasakan warga dan bangunan. Sesar Aktif adalah patahan kerak bumi yang masih bergerak dan dapat memicu gempa darat.",
  },
  {
    id: "geocare-platform-guide",
    title: "Panduan Fitur Website GEoCARE",
    source: "Dokumentasi GEoCARE",
    category: "platform",
    keywords: [
      "geocare",
      "fitur",
      "peta",
      "navbar",
      "dropdown",
      "filter",
      "gps",
      "klik peta",
      "area bahaya",
      "legenda",
      "respons warga",
      "laporan",
      "3d",
      "2d",
    ],
    content:
      "GEoCARE menampilkan data pemantauan bahaya geologi Indonesia berbasis MAGMA Indonesia (PVMBG). Menu navbar menyediakan: Pantauan Bahaya (filter Semua, Gunung Api, Gempa Bumi, Gerakan Tanah, Laporan Warga), Peta & Data (Peta Dasar Topografi/Peta Jalan, Peta KRB Resmi PVMBG WMS, Data Geologi, Mode 2D/3D), AI Assistant, Panduan, dan Lokasi Saya (GPS). Di peta kiri bawah terdapat tombol Legenda dan toggle Area Bahaya. Di bilah bawah tersedia Cek GPS, Klik Peta, dan Uji Lokasi untuk analisis jarak Haversine. Tab Respons Warga memungkinkan relawan/warga terverifikasi mengirim laporan kondisi lapangan (auto-fill koordinat & nama desa/kecamatan).",
  },
];

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2);
}

export function retrieveKnowledge(
  query: string,
  topK = 3
): KnowledgeDocument[] {
  const queryTokens = tokenize(query);
  if (queryTokens.length === 0) {
    return KNOWLEDGE_BASE.slice(0, topK);
  }

  const qLower = query.toLowerCase();

  const scored = KNOWLEDGE_BASE.map((doc) => {
    let score = 0;
    const contentLower = doc.content.toLowerCase();
    const titleLower = doc.title.toLowerCase();

    for (const kw of doc.keywords) {
      if (qLower.includes(kw)) {
        score += 4;
      }
    }

    for (const tok of queryTokens) {
      if (titleLower.includes(tok)) score += 2.5;
      if (doc.keywords.some((kw) => kw.includes(tok))) score += 2;
      if (contentLower.includes(tok)) score += 0.8;
    }

    return { doc, score };
  })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);

  return scored.slice(0, topK).map((s) => s.doc);
}
