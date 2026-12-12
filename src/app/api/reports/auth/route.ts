import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  SESSION_COOKIE_NAME,
  signVolunteerJwt,
  verifyVolunteerJwt,
} from "@/lib/auth";

const VolunteerLoginSchema = z.object({
  unitName: z
    .string()
    .trim()
    .min(3, "Nama unit/pos minimal 3 karakter.")
    .max(60, "Nama unit/pos maksimal 60 karakter."),
  role: z.enum(["PETUGAS", "RELAWAN_TERVERIFIKASI", "WARGA_TERDAFTAR"]),
  passcode: z
    .string()
    .trim()
    .min(4, "Kode akses minimal 4 karakter.")
    .max(32),
});

export async function GET(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = verifyVolunteerJwt(token);

  if (!session) {
    return NextResponse.json({ authenticated: false, session: null });
  }

  return NextResponse.json({
    authenticated: true,
    session: {
      unitName: session.unitName,
      role: session.role,
      expiresAt: new Date(session.exp * 1000).toISOString(),
    },
  });
}

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Format JSON login tidak valid." },
      { status: 400 }
    );
  }

  const parsed = VolunteerLoginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Validasi identitas sesi relawan gagal.",
        issues: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  // Officer & demo verification codes; rejects arbitrary empty/wrong codes.
  const validCodes = new Set(["PETUGAS2026", "SIAGA2026", "RELAWAN2026", "GEOCARE26"]);
  if (!validCodes.has(parsed.data.passcode.toUpperCase())) {
    return NextResponse.json(
      {
        error:
          "Kode akses petugas tidak valid. Gunakan kode petugas resmi: PETUGAS2026 atau SIAGA2026.",
      },
      { status: 401 }
    );
  }

  const { token, payload } = signVolunteerJwt(
    parsed.data.unitName,
    parsed.data.role
  );

  const response = NextResponse.json({
    authenticated: true,
    session: {
      unitName: payload.unitName,
      role: payload.role,
      expiresAt: new Date(payload.exp * 1000).toISOString(),
    },
  });

  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 4,
  });

  return response;
}

export async function DELETE() {
  const response = NextResponse.json({ authenticated: false, session: null });
  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return response;
}
