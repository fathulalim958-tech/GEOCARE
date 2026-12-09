import crypto from "node:crypto";
import type { CommunityReport } from "@/types/geology";

class CommunityReportStore {
  private reports: CommunityReport[];

  constructor() {
    const now = Date.now();
    // Seed entries explicitly carry isSimulatedExample=true so example reports are never disguised as live citizen testimony.
    this.reports = [
      {
        id: "rep-sim-klatakan",
        kind: "report",
        reporterUnit: "Pos Relawan Desa Klatakan [CONTOH SIMULASI]",
        reporterRole: "RELAWAN_TERVERIFIKASI",
        category: "HUJAN_ABU",
        title: "Hujan abu tipis di jalur lintas Wulanggitang",
        description:
          "Abu vulkanik halus turun tipis terbawa angin Barat Daya. Pembagian masker kain berlapis di balai desa sudah berjalan dan jarak pandang jalan raya masih aman (sekitar 300 meter).",
        locationName: "Kec. Wulanggitang, Flores Timur, NTT",
        coordinates: { latitude: -8.562, longitude: 122.731 },
        relatedHazardId: "volc-lewotobi-lakilaki",
        createdAt: new Date(now - 26 * 60_000).toISOString(),
        verifiedSession: true,
        isSimulatedExample: true,
      },
      {
        id: "rep-sim-kaliurang",
        kind: "report",
        reporterUnit: "Unit Siaga Desa Umbulharjo [CONTOH SIMULASI]",
        reporterRole: "RELAWAN_TERVERIFIKASI",
        category: "JALUR_EVAKUASI",
        title: "Jalur evakuasi barak Umbulharjo bebas hambatan",
        description:
          "Pengecekan rutin rambu jalur evakuasi dan lampu penerangan darurat selesai. Tidak ada truk material di koridor evakuasi radius 7 km.",
        locationName: "Umbulharjo, Cangkringan, Sleman, DIY",
        coordinates: { latitude: -7.602, longitude: 110.436 },
        relatedHazardId: "volc-merapi",
        createdAt: new Date(now - 52 * 60_000).toISOString(),
        verifiedSession: true,
        isSimulatedExample: true,
      },
      {
        id: "rep-sim-cisarua",
        kind: "report",
        reporterUnit: "Pos Pantau Warga Tugu Selatan [CONTOH SIMULASI]",
        reporterRole: "WARGA_TERDAFTAR",
        category: "RETAKAN_TANAH",
        title: "Rembesan air keruh pada drainase tebing kebun teh",
        description:
          "Terpantau air selokan berubah keruh kecokelatan setelah hujan 90 menit. Ketua RT sudah memasang pembatas bambu agar warga tidak melintas di tepi lereng.",
        locationName: "Tugu Selatan, Cisarua, Kab. Bogor",
        coordinates: { latitude: -6.698, longitude: 106.961 },
        relatedHazardId: "ls-bogor-puncak",
        createdAt: new Date(now - 68 * 60_000).toISOString(),
        verifiedSession: true,
        isSimulatedExample: true,
      },
    ];
  }

  public list(): CommunityReport[] {
    return [...this.reports].sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  public create(
    input: Omit<CommunityReport, "id" | "kind" | "createdAt">
  ): CommunityReport {
    const created: CommunityReport = {
      ...input,
      id: `rep-${crypto.randomUUID().slice(0, 8)}`,
      kind: "report",
      createdAt: new Date().toISOString(),
    };
    this.reports.unshift(created);
    if (this.reports.length > 100) {
      this.reports = this.reports.slice(0, 100);
    }
    return created;
  }
}

const globalForReports = globalThis as unknown as {
  __geocareCommunityReportStore?: CommunityReportStore;
};

export const communityReportStore =
  globalForReports.__geocareCommunityReportStore ??
  (globalForReports.__geocareCommunityReportStore = new CommunityReportStore());
