import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  isOfficerSession,
  SESSION_COOKIE_NAME,
  verifyVolunteerJwt,
} from "@/lib/auth";
import { communityReportStore } from "@/services/reports/store";

const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const ALLOWED_IMAGE_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

const REPORT_CATEGORIES = [
  "GUNUNG_API",
  "GEMPA_BUMI",
  "GERAKAN_TANAH",
  "TSUNAMI",
  "LAINNYA",
  "HUJAN_ABU",
  "GUNCANGAN_GEMPA",
  "RETAKAN_TANAH",
  "JALUR_EVAKUASI",
  "VISUAL_KAWAH",
] as const;

const REPORT_STATUSES = [
  "DRAFT",
  "MENUNGGU_VERIFIKASI",
  "TERVERIFIKASI",
  "DIPUBLIKASIKAN",
  "DITOLAK",
] as const;

const ListQuerySchema = z.object({
  category: z.enum(["ALL", ...REPORT_CATEGORIES]).optional().default("ALL"),
});

const CreateReportSchema = z.object({
  category: z.enum(REPORT_CATEGORIES),
  status: z.enum(REPORT_STATUSES).optional().default("DRAFT"),
  title: z
    .string()
    .trim()
    .min(5, "Judul laporan minimal 5 karakter.")
    .max(90, "Judul laporan maksimal 90 karakter."),
  description: z
    .string()
    .trim()
    .min(12, "Deskripsi kondisi lapangan minimal 12 karakter.")
    .max(800, "Deskripsi maksimal 800 karakter."),
  locationName: z
    .string()
    .trim()
    .min(3, "Nama lokasi minimal 3 karakter.")
    .max(100, "Nama lokasi maksimal 100 karakter."),
  latitude: z.coerce
    .number()
    .min(-12, "Lintang harus berada di wilayah Indonesia (-12 s/d 7).")
    .max(7, "Lintang harus berada di wilayah Indonesia (-12 s/d 7)."),
  longitude: z.coerce
    .number()
    .min(94, "Bujur harus berada di wilayah Indonesia (94 s/d 142).")
    .max(142, "Bujur harus berada di wilayah Indonesia (94 s/d 142)."),
  occurredAt: z.string().trim().max(64).optional(),
  relatedHazardId: z.string().trim().max(80).optional(),
});

function matchesImageMagicBytes(bytes: Uint8Array, mime: string): boolean {
  if (bytes.length < 12) return false;
  if (mime === "image/jpeg") {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (mime === "image/png") {
    return (
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47
    );
  }
  if (mime === "image/webp") {
    const riff =
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46;
    const webp =
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50;
    return riff && webp;
  }
  return false;
}

function getSessionFromRequest(request: NextRequest) {
  const cookieToken = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const headerAuth = request.headers.get("authorization");
  const bearerToken = headerAuth?.startsWith("Bearer ")
    ? headerAuth.slice(7).trim()
    : null;
  return verifyVolunteerJwt(cookieToken || bearerToken);
}

export async function GET(request: NextRequest) {
  const rawCategory = request.nextUrl.searchParams.get("category") ?? undefined;
  const parsed = ListQuerySchema.safeParse({ category: rawCategory });

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Filter kategori laporan tidak valid." },
      { status: 400 }
    );
  }

  const session = getSessionFromRequest(request);
  const includeUnpublished = isOfficerSession(session);

  const allReports = communityReportStore.list({ includeUnpublished });
  const filtered =
    parsed.data.category === "ALL"
      ? allReports
      : allReports.filter((item) => item.category === parsed.data.category);

  return NextResponse.json({ reports: filtered }, { status: 200 });
}

export async function POST(request: NextRequest) {
  const session = getSessionFromRequest(request);
  if (!session) {
    return NextResponse.json(
      {
        error:
          "Akses ditolak: silakan login sebagai Petugas terlebih dahulu untuk membuat laporan.",
      },
      { status: 401 }
    );
  }

  if (!isOfficerSession(session)) {
    return NextResponse.json(
      {
        error:
          "Akses ditolak: hanya akun dengan hak akses Petugas yang dapat membuat laporan kejadian.",
      },
      { status: 403 }
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "Format pengiriman laporan wajib berupa FormData." },
      { status: 400 }
    );
  }

  const rawFields = {
    category: formData.get("category"),
    status: formData.get("status") || "DRAFT",
    title: formData.get("title"),
    description: formData.get("description"),
    locationName: formData.get("locationName"),
    latitude: formData.get("latitude"),
    longitude: formData.get("longitude"),
    occurredAt: formData.get("occurredAt") || undefined,
    relatedHazardId: formData.get("relatedHazardId") || undefined,
  };

  const parsed = CreateReportSchema.safeParse(rawFields);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Validasi kolom laporan gagal. Periksa kembali isian Anda.",
        issues: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  let photoDataUrl: string | undefined;
  let photoMimeType: string | undefined;

  const maybePhoto = formData.get("photo");
  if (maybePhoto instanceof File && maybePhoto.size > 0) {
    if (maybePhoto.size > MAX_IMAGE_BYTES) {
      return NextResponse.json(
        { error: "Ukuran foto dokumentasi maksimal 2 MB." },
        { status: 400 }
      );
    }

    if (!ALLOWED_IMAGE_MIMES.has(maybePhoto.type)) {
      return NextResponse.json(
        { error: "Format foto wajib berupa JPEG, PNG, atau WebP." },
        { status: 400 }
      );
    }

    const arrayBuffer = await maybePhoto.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);
    if (!matchesImageMagicBytes(bytes, maybePhoto.type)) {
      return NextResponse.json(
        {
          error:
            "Isi file foto tidak sesuai dengan format gambar yang diizinkan.",
        },
        { status: 400 }
      );
    }

    const base64 = Buffer.from(bytes).toString("base64");
    photoDataUrl = `data:${maybePhoto.type};base64,${base64}`;
    photoMimeType = maybePhoto.type;
  }

  const created = communityReportStore.create({
    reporterUnit: session.unitName,
    reporterRole: "PETUGAS",
    category: parsed.data.category,
    status: parsed.data.status,
    title: parsed.data.title,
    description: parsed.data.description,
    locationName: parsed.data.locationName,
    coordinates: {
      latitude: Number(parsed.data.latitude.toFixed(4)),
      longitude: Number(parsed.data.longitude.toFixed(4)),
    },
    occurredAt: parsed.data.occurredAt || new Date().toISOString(),
    relatedHazardId: parsed.data.relatedHazardId,
    photoDataUrl,
    photoMimeType,
    createdBy: session.unitName,
    updatedBy: session.unitName,
    verifiedSession: true,
    isSimulatedExample: false,
  });

  return NextResponse.json({ report: created }, { status: 201 });
}
