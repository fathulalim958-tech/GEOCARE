import type {
  EarthquakeHazard,
  LandslideHazard,
  TsunamiAdvisory,
  VolcanoHazard,
} from "@/types/geology";

export function buildMockGeologicalDataset(referenceTimeIso: string): {
  volcanoes: VolcanoHazard[];
  earthquakes: EarthquakeHazard[];
  tsunamis: TsunamiAdvisory[];
  landslides: LandslideHazard[];
} {
  const refMs = new Date(referenceTimeIso).getTime();
  const minutesAgo = (mins: number) =>
    new Date(refMs - mins * 60_000).toISOString();

  const volcanoes: VolcanoHazard[] = [
    {
      id: "volc-lewotobi-lakilaki",
      kind: "volcano",
      name: "Gunung Lewotobi Laki-laki",
      province: "Nusa Tenggara Timur",
      coordinates: { latitude: -8.5389, longitude: 122.775 },
      elevationMeters: 1584,
      level: 4,
      statusLabel: "Level IV (Awas)",
      exclusionRadiusKm: 7,
      sectoralWarning: "Sektoral Barat Daya - Timur Laut sejauh 8 km dari pusat kawah aktif",
      visualObservation:
        "Teramati kolom abu kelabu tebal setinggi 1.200 meter di atas puncak condong ke arah Barat Daya.",
      seismicSummary:
        "Tercatat gempa erupsi, tremor harmonik menerus, dan guguran lava pijar pada lereng Barat.",
      officialRecommendations: [
        "Masyarakat dan wisatawan dilarang beraktivitas dalam radius 7 km dari pusat erupsi dan sektoral 8 km arah Barat Daya hingga Timur Laut.",
        "Waspadai potensi banjir lahar hujan pada sungai-sungai yang berhulu di puncak Lewotobi Laki-laki jika terjadi hujan lebat.",
        "Gunakan masker pelindung pernapasan (N95 atau kain basah berlapis) dan pelindung mata saat terjadi hujan abu vulkanik.",
      ],
      technicalTerms: [
        "Tremor Harmonik",
        "Banjir Lahar Hujan",
        "Radius Sektoral",
      ],
      observerPost: "Pos Pengamatan Gunung Api Lewotobi, Flores Timur",
      updatedAt: minutesAgo(14),
      isSimulated: true,
    },
    {
      id: "volc-merapi",
      kind: "volcano",
      name: "Gunung Merapi",
      province: "DI Yogyakarta & Jawa Tengah",
      coordinates: { latitude: -7.5407, longitude: 110.4457 },
      elevationMeters: 2968,
      level: 3,
      statusLabel: "Level III (Siaga)",
      exclusionRadiusKm: 5,
      sectoralWarning:
        "Sektor Selatan-Barat Daya meliputi Sungai Boyong (maks 5 km), Bedog, Krasak, dan Bebeng (maks 7 km)",
      visualObservation:
        "Asap kawah bertekanan lemah berwarna putih tipis setinggi 75 meter; teramati guguran lava pijar ke hulu Kali Bebeng sejauh 1.600 meter.",
      seismicSummary:
        "Kegempaan didominasi gempa guguran dan gempa fase banyak (hybrid) yang menandakan suplai magma permukaan masih berlangsung.",
      officialRecommendations: [
        "Potensi bahaya saat ini berupa guguran lava dan awan panas guguran pada sektor Selatan-Barat Daya sejauh maksimal 7 km di alur Kali Bebeng dan Krasak.",
        "Pelaku kegiatan wisata dan penambangan galian C dilarang masuk ke zona potensi bahaya yang ditetapkan.",
        "Antisipasi gangguan abu vulkanik serta bahaya lahar di alur sungai yang berhulu di Gunung Merapi saat hujan turun.",
      ],
      technicalTerms: [
        "Awan Panas Guguran",
        "Gempa Fase Banyak (Hybrid)",
        "Guguran Lava Pijar",
      ],
      observerPost: "BPPTKG / Pos Pengamatan Kaliurang & Babadan",
      updatedAt: minutesAgo(22),
      isSimulated: true,
    },
    {
      id: "volc-semeru",
      kind: "volcano",
      name: "Gunung Semeru",
      province: "Jawa Timur",
      coordinates: { latitude: -8.108, longitude: 112.922 },
      elevationMeters: 3676,
      level: 2,
      statusLabel: "Level II (Waspada)",
      exclusionRadiusKm: 3,
      sectoralWarning:
        "Sektor Tenggara sepanjang Besuk Kobokan sejauh 8 km dari puncak kawah Jonggring Saloko",
      visualObservation:
        "Teramati letusan asap putih-kelabu setinggi 500 meter di atas puncak bergerak ke arah Utara.",
      seismicSummary:
        "Terekam gempa letusan berkala, gempa hembusan, dan getaran banjir lahar skala kecil di hilir Besuk Kobokan.",
      officialRecommendations: [
        "Tidak melakukan aktivitas apa pun di sektor Tenggara sepanjang Besuk Kobokan sejauh 8 km dari puncak.",
        "Di luar jarak tersebut, masyarakat tidak beraktivitas pada jarak 500 meter dari tepi sungai sepanjang Besuk Kobokan karena potensi perluasan awan panas dan aliran lahar.",
        "Tidak beraktivitas dalam radius 3 km dari kawah puncak Gunung Semeru karena rawan lontaran batu pijar.",
      ],
      technicalTerms: [
        "Lontaran Batu Pijar",
        "Aliran Lahar",
        "Gempa Hembusan",
      ],
      observerPost: "Pos Pengamatan Gunung Api Semeru, Gunung Sawur, Lumajang",
      updatedAt: minutesAgo(35),
      isSimulated: true,
    },
    {
      id: "volc-gede",
      kind: "volcano",
      name: "Gunung Gede",
      province: "Jawa Barat",
      coordinates: { latitude: -6.789, longitude: 106.985 },
      elevationMeters: 2958,
      level: 1,
      statusLabel: "Level I (Normal)",
      exclusionRadiusKm: 1,
      visualObservation:
        "Cuaca cerah hingga berawan, asap kawah Kawah Ratu putih tipis setinggi 30 meter dari dasar kawah.",
      seismicSummary:
        "Terekam gempa tektonik jauh; tidak tampak peningkatan gempa vulkanik dalam.",
      officialRecommendations: [
        "Pendaki dan pengunjung tidak menuruni dasar Kawah Ratu dan tidak mendekati lubang hembusan gas solfatara dalam radius 600 meter hingga 1 km saat cuaca mendung.",
      ],
      technicalTerms: ["Gas Solfatara", "Gempa Vulkanik Dalam"],
      observerPost: "Pos Pengamatan Gunung Api Gede, Ciloto, Cianjur",
      updatedAt: minutesAgo(48),
      isSimulated: true,
    },
  ];

  const earthquakes: EarthquakeHazard[] = [
    {
      id: "eq-cianjur-2026",
      kind: "earthquake",
      title: "Gempa Bumi Darat Cianjur Barat",
      region: "9 km Barat Laut Kabupaten Cianjur, Jawa Barat",
      coordinates: { latitude: -6.795, longitude: 107.078 },
      magnitude: 4.7,
      depthKm: 10,
      tsunamiPotential: "TIDAK_BERPOTENSI",
      feltScaleMMI: "III-IV MMI di Cianjur, Cipanas, Cugenang; II-III MMI di Sukabumi",
      impactRadiusKm: 15,
      tectonicMechanism:
        "Gempa kerak dangkal akibat aktivitas sesar aktif darat sistem Sesar Cugenang.",
      officialRecommendations: [
        "Periksa kondisi struktur tiang, balok, dan dinding rumah sebelum kembali masuk ke dalam bangunan.",
        "Jauhi tebing curam di jalur Puncak-Cugenang yang berpotensi mengalami longsoran ikutan pascaguncangan.",
        "Matikan aliran gas LPG dan listrik jika tercium bau gas atau terlihat kabel terkelupas.",
      ],
      technicalTerms: ["Gempa Kerak Dangkal", "Skala MMI", "Sesar Aktif"],
      updatedAt: minutesAgo(19),
      isSimulated: true,
    },
    {
      id: "eq-banten-selatsunda",
      kind: "earthquake",
      title: "Gempa Bumi Perairan Selat Sunda - Banten",
      region: "44 km Barat Daya Sumur, Pandeglang, Banten",
      coordinates: { latitude: -6.862, longitude: 105.248 },
      magnitude: 5.3,
      depthKm: 32,
      tsunamiPotential: "TIDAK_BERPOTENSI",
      feltScaleMMI: "III-IV MMI di Sumur & Panimbang; II-III MMI di Labuan & Serang",
      impactRadiusKm: 28,
      tectonicMechanism:
        "Deformasi batuan pada zona subduksi Lempeng Indo-Australia di bawah Lempeng Eurasia.",
      officialRecommendations: [
        "Hasil pemodelan menunjukkan gempa ini tidak berpotensi tsunami; warga pesisir diminta tetap tenang.",
        "Waspadai kemungkinan gempa susulan dengan magnitudo lebih kecil.",
        "Pastikan jalur evakuasi pesisir tetap bebas hambatan kendaraan.",
      ],
      technicalTerms: ["Zona Subduksi", "Gempa Susulan", "Skala MMI"],
      updatedAt: minutesAgo(41),
      isSimulated: true,
    },
  ];

  const tsunamis: TsunamiAdvisory[] = [
    {
      id: "tsu-pantauan-selatsunda",
      kind: "tsunami",
      title: "Pemantauan Pasang Pesisir Selat Sunda",
      sourceEarthquakeId: "eq-banten-selatsunda",
      coastalZones: ["Pesisir Sumur", "Tanjung Lesung", "Panimbang"],
      coordinates: { latitude: -6.658, longitude: 105.622 },
      advisoryLevel: "TIDAK_ADA",
      impactRadiusKm: 12,
      officialRecommendations: [
        "Tidak terdapat peringatan tsunami aktif dari kejadian gempa M 5.3 Selat Sunda.",
        "Kenali rambu jalur evakuasi tsunami dan titik kumpul bukit terdekat minimal ketinggian 15 meter di atas permukaan laut.",
      ],
      technicalTerms: ["Zona Subduksi", "Titik Kumpul Vertikal"],
      updatedAt: minutesAgo(40),
      isSimulated: true,
    },
  ];

  const landslides: LandslideHazard[] = [
    {
      id: "ls-bogor-puncak",
      kind: "landslide",
      title: "Zona Kerentanan Gerakan Tanah Cisarua - Megamendung",
      region: "Kecamatan Cisarua & Megamendung, Kabupaten Bogor",
      province: "Jawa Barat",
      coordinates: { latitude: -6.689, longitude: 106.952 },
      susceptibilityLevel: "TINGGI",
      rainfallTrigger: "Curah hujan > 70 mm/jam selama lebih dari 2 jam berturut-turut",
      impactRadiusKm: 6,
      geologicalCondition:
        "Pelapukan breksi dan tuf vulkanik tebal di atas lapisan kedap air pada kemiringan lereng > 30 derajat.",
      officialRecommendations: [
        "Segera evakuasi sementara bila muncul retakan tapal kuda di tanah atas lereng, pohon miring mendadak, atau mata air berubah keruh berlumpur.",
        "Jangan memotong tebing secara tegak lurus dan pastikan saluran drainase permukaan tidak meresap langsung ke badan lereng.",
        "Pengendara jalur Puncak diimbau tidak berhenti di bawah tebing curam saat hujan deras.",
      ],
      technicalTerms: [
        "Gerakan Tanah",
        "Retakan Tapal Kuda",
        "Pelapukan Tuf Vulkanik",
      ],
      updatedAt: minutesAgo(29),
      isSimulated: true,
    },
  ];

  return { volcanoes, earthquakes, tsunamis, landslides };
}
