import crypto from "node:crypto";

export type SessionRole =
  | "PETUGAS"
  | "RELAWAN_TERVERIFIKASI"
  | "WARGA_TERDAFTAR";

export interface VolunteerSessionPayload {
  sub: string;
  unitName: string;
  role: SessionRole;
  iat: number;
  exp: number;
}

export function isOfficerSession(
  session: VolunteerSessionPayload | null | undefined
): boolean {
  return Boolean(session && session.role === "PETUGAS");
}

export const SESSION_COOKIE_NAME = "geocare_volunteer_token";

function getJwtSecret(): string {
  return (
    process.env.REPORT_JWT_SECRET ||
    "geocare-fallback-dev-secret-change-in-production-2026"
  );
}

function base64UrlEncode(input: Buffer | string): string {
  const buf = typeof input === "string" ? Buffer.from(input, "utf8") : input;
  return buf
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function base64UrlDecode(input: string): Buffer {
  const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
  const padLength = (4 - (normalized.length % 4)) % 4;
  return Buffer.from(normalized + "=".repeat(padLength), "base64");
}

// Sign a compact HS256 JWT without exposing secrets to client code.
export function signVolunteerJwt(
  unitName: string,
  role: SessionRole
): { token: string; payload: VolunteerSessionPayload } {
  const nowSec = Math.floor(Date.now() / 1000);
  const payload: VolunteerSessionPayload = {
    sub: crypto.randomUUID(),
    unitName,
    role,
    iat: nowSec,
    exp: nowSec + 60 * 60 * 4,
  };

  const headerSegment = base64UrlEncode(
    JSON.stringify({ alg: "HS256", typ: "JWT" })
  );
  const payloadSegment = base64UrlEncode(JSON.stringify(payload));
  const signingInput = `${headerSegment}.${payloadSegment}`;
  const signature = crypto
    .createHmac("sha256", getJwtSecret())
    .update(signingInput)
    .digest();

  return {
    token: `${signingInput}.${base64UrlEncode(signature)}`,
    payload,
  };
}

export function verifyVolunteerJwt(
  token: string | undefined | null
): VolunteerSessionPayload | null {
  if (!token) {
    return null;
  }

  const parts = token.split(".");
  if (parts.length !== 3) {
    return null;
  }

  const [headerSegment, payloadSegment, signatureSegment] = parts;
  const signingInput = `${headerSegment}.${payloadSegment}`;
  const expectedSig = crypto
    .createHmac("sha256", getJwtSecret())
    .update(signingInput)
    .digest();

  let actualSig: Buffer;
  try {
    actualSig = base64UrlDecode(signatureSegment);
  } catch {
    return null;
  }

  if (
    actualSig.length !== expectedSig.length ||
    !crypto.timingSafeEqual(actualSig, expectedSig)
  ) {
    return null;
  }

  try {
    const decoded = JSON.parse(
      base64UrlDecode(payloadSegment).toString("utf8")
    ) as VolunteerSessionPayload;
    const nowSec = Math.floor(Date.now() / 1000);
    if (!decoded.exp || decoded.exp <= nowSec || !decoded.unitName) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}
