import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  isOfficerSession,
  SESSION_COOKIE_NAME,
  verifyVolunteerJwt,
} from "@/lib/auth";
import { communityReportStore } from "@/services/reports/store";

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

const UpdateReportSchema = z.object({
  category: z.enum(REPORT_CATEGORIES).optional(),
  status: z.enum(REPORT_STATUSES).optional(),
  title: z.string().trim().min(5).max(90).optional(),
  description: z.string().trim().min(12).max(800).optional(),
  locationName: z.string().trim().min(3).max(100).optional(),
  latitude: z.coerce.number().min(-12).max(7).optional(),
  longitude: z.coerce.number().min(94).max(142).optional(),
  occurredAt: z.string().trim().max(64).optional(),
});

function getOfficerSession(request: NextRequest) {
  const cookieToken = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const headerAuth = request.headers.get("authorization");
  const bearerToken = headerAuth?.startsWith("Bearer ")
    ? headerAuth.slice(7).trim()
    : null;
  const session = verifyVolunteerJwt(cookieToken || bearerToken);
  if (!session) return { status: 401 as const, session: null };
  if (!isOfficerSession(session)) return { status: 403 as const, session: null };
  return { status: 200 as const, session };
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = getOfficerSession(request);
  if (auth.status === 401) {
    return NextResponse.json(
      { error: "Akses ditolak: silakan login sebagai Petugas." },
      { status: 401 }
    );
  }
  if (auth.status === 403 || !auth.session) {
    return NextResponse.json(
      { error: "Akses ditolak: hanya Petugas yang dapat mengubah laporan." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const existing = communityReportStore.getById(id);
  if (!existing) {
    return NextResponse.json(
      { error: "Laporan tidak ditemukan." },
      { status: 404 }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Payload JSON tidak valid." },
      { status: 400 }
    );
  }

  const parsed = UpdateReportSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Validasi pembaruan laporan gagal.",
        issues: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const updated = communityReportStore.update(id, {
    ...(data.category !== undefined ? { category: data.category } : {}),
    ...(data.status !== undefined ? { status: data.status } : {}),
    ...(data.title !== undefined ? { title: data.title } : {}),
    ...(data.description !== undefined ? { description: data.description } : {}),
    ...(data.locationName !== undefined
      ? { locationName: data.locationName }
      : {}),
    ...(data.occurredAt !== undefined ? { occurredAt: data.occurredAt } : {}),
    ...(data.latitude !== undefined || data.longitude !== undefined
      ? {
          coordinates: {
            latitude: Number(
              (data.latitude ?? existing.coordinates.latitude).toFixed(4)
            ),
            longitude: Number(
              (data.longitude ?? existing.coordinates.longitude).toFixed(4)
            ),
          },
        }
      : {}),
    updatedBy: auth.session.unitName,
  });

  if (!updated) {
    return NextResponse.json(
      { error: "Gagal memperbarui laporan." },
      { status: 500 }
    );
  }

  return NextResponse.json({ report: updated }, { status: 200 });
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = getOfficerSession(request);
  if (auth.status === 401) {
    return NextResponse.json(
      { error: "Akses ditolak: silakan login sebagai Petugas." },
      { status: 401 }
    );
  }
  if (auth.status === 403) {
    return NextResponse.json(
      { error: "Akses ditolak: hanya Petugas yang dapat menghapus laporan." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const deleted = communityReportStore.delete(id);
  if (!deleted) {
    return NextResponse.json(
      { error: "Laporan tidak ditemukan." },
      { status: 404 }
    );
  }

  return NextResponse.json({ deleted: true, id }, { status: 200 });
}
