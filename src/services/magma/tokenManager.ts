import fs from "node:fs";
import path from "node:path";
import type { MagmaLoginResponse } from "@/types/magma";
import { magmaRequestJson } from "./http";

interface PersistedMagmaToken {
  token: string;
  type: string;
  expired_at: string;
  fetched_at: string;
  expires_at_ms: number;
  fetched_at_ms: number;
  last_login_attempt_ms: number;
  auth_history_ms: number[];
  invalidated?: boolean;
}

const ONE_HOUR_MS = 60 * 60 * 1000;
const LOGIN_COOLDOWN_MS = 65 * 60 * 1000;
const TOKEN_SAFETY_BUFFER_MS = 5 * 60 * 1000;
const DEFAULT_BASE_URL = "https://vsi.esdm.go.id/data";
const TOKEN_CACHE_FILE = path.join(process.cwd(), ".cache", "magma-token.json");

function stripEnvQuotes(value: string | undefined): string {
  return (value ?? "").trim().replace(/^["']|["']$/g, "").trim();
}

export function getMagmaApiBaseUrl(): string {
  const configured =
    stripEnvQuotes(process.env.MAGMA_API_BASE_URL) ||
    stripEnvQuotes(process.env.MAGMA_BASE_URL) ||
    DEFAULT_BASE_URL;
  return configured.replace(/\/+$/, "");
}

function parseExpiredAtMs(
  expiredAtStr: string | undefined,
  daysRemaining: number | undefined,
  nowMs: number
): number {
  if (expiredAtStr) {
    const trimmed = expiredAtStr.trim();
    const dateOnlyMatch = /^(\d{4}-\d{2}-\d{2})(?:\s+(\d{2}:\d{2}:\d{2}))?$/.exec(
      trimmed
    );
    if (dateOnlyMatch) {
      const datePart = dateOnlyMatch[1];
      const timePart = dateOnlyMatch[2] || "00:00:00";
      const parsedUtc = Date.parse(`${datePart}T${timePart}Z`);
      if (Number.isFinite(parsedUtc)) {
        // MAGMA docs: date-based expired_at expires at the end of that day (00:00 UTC the next day).
        return timePart === "00:00:00"
          ? parsedUtc + 24 * 60 * 60 * 1000
          : parsedUtc;
      }
    }
    const isoParsed = Date.parse(trimmed);
    if (Number.isFinite(isoParsed)) {
      return isoParsed;
    }
  }

  const safeDays =
    typeof daysRemaining === "number" && daysRemaining > 0 ? daysRemaining : 1;
  return nowMs + safeDays * 24 * 60 * 60 * 1000;
}

// Enforce MAGMA Open API v2 auth rule: reuse Bearer token until expired_at, max 1 login/hour with 65-min lock.
class MagmaTokenManager {
  private state: PersistedMagmaToken | null = null;
  private inflightPromise: Promise<string> | null = null;

  constructor() {
    this.loadFromDisk();
  }

  private loadFromDisk(): void {
    try {
      if (!fs.existsSync(TOKEN_CACHE_FILE)) {
        return;
      }
      const raw = fs.readFileSync(TOKEN_CACHE_FILE, "utf8");
      const parsed = JSON.parse(raw) as Partial<PersistedMagmaToken>;
      if (parsed && typeof parsed.last_login_attempt_ms === "number") {
        this.state = {
          token: typeof parsed.token === "string" ? parsed.token : "",
          type: typeof parsed.type === "string" ? parsed.type : "Bearer",
          expired_at:
            typeof parsed.expired_at === "string" ? parsed.expired_at : "",
          fetched_at:
            typeof parsed.fetched_at === "string" ? parsed.fetched_at : "",
          expires_at_ms:
            typeof parsed.expires_at_ms === "number" ? parsed.expires_at_ms : 0,
          fetched_at_ms:
            typeof parsed.fetched_at_ms === "number" ? parsed.fetched_at_ms : 0,
          last_login_attempt_ms: parsed.last_login_attempt_ms,
          auth_history_ms: Array.isArray(parsed.auth_history_ms)
            ? parsed.auth_history_ms
            : [],
          invalidated: Boolean(parsed.invalidated),
        };
      }
    } catch {
      this.state = null;
    }
  }

  private saveToDisk(nextState: PersistedMagmaToken): void {
    try {
      const dir = path.dirname(TOKEN_CACHE_FILE);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(TOKEN_CACHE_FILE, JSON.stringify(nextState, null, 2), {
        mode: 0o600,
      });
    } catch {
      // Serverless read-only filesystems fall back cleanly to in-memory singleton state.
    }
  }

  private hasUsableToken(nowMs: number): boolean {
    if (!this.state || !this.state.token || this.state.invalidated) {
      return false;
    }
    return this.state.expires_at_ms > nowMs + TOKEN_SAFETY_BUFFER_MS;
  }

  public invalidateTokenOnUnauthorized(): void {
    if (!this.state) {
      return;
    }
    this.state = {
      ...this.state,
      invalidated: true,
    };
    this.saveToDisk(this.state);
  }

  public getStatus(): {
    hasCachedToken: boolean;
    tokenExpiresAt: string | null;
    authCountLastHour: number;
  } {
    const envToken = stripEnvQuotes(process.env.MAGMA_BEARER_TOKEN);
    if (envToken) {
      return {
        hasCachedToken: true,
        tokenExpiresAt: null,
        authCountLastHour: 0,
      };
    }

    const now = Date.now();
    const history = (this.state?.auth_history_ms ?? []).filter(
      (ts) => now - ts < ONE_HOUR_MS
    );
    const valid = this.hasUsableToken(now);

    return {
      hasCachedToken: valid,
      tokenExpiresAt:
        valid && this.state
          ? new Date(this.state.expires_at_ms).toISOString()
          : null,
      authCountLastHour: history.length,
    };
  }

  public async getValidBearerToken(): Promise<string> {
    const envToken = stripEnvQuotes(process.env.MAGMA_BEARER_TOKEN);
    if (envToken) {
      return envToken;
    }

    const now = Date.now();
    if (this.hasUsableToken(now) && this.state) {
      return this.state.token;
    }

    if (this.inflightPromise) {
      return this.inflightPromise;
    }

    this.inflightPromise = this.requestNewToken().finally(() => {
      this.inflightPromise = null;
    });
    return this.inflightPromise;
  }

  private async requestNewToken(): Promise<string> {
    this.loadFromDisk();
    const now = Date.now();

    if (this.hasUsableToken(now) && this.state) {
      return this.state.token;
    }

    const lastAttempt = this.state?.last_login_attempt_ms ?? 0;
    const elapsedSinceAttempt = now - lastAttempt;
    if (lastAttempt > 0 && elapsedSinceAttempt < LOGIN_COOLDOWN_MS) {
      const waitMinutes = Math.ceil(
        (LOGIN_COOLDOWN_MS - elapsedSinceAttempt) / 60_000
      );
      throw new Error(
        `MAGMA Auth Cooldown aktif (65 menit): mencegah pelanggaran batas login 1x/jam. Coba lagi dalam ${waitMinutes} menit.`
      );
    }

    const appId = stripEnvQuotes(process.env.MAGMA_APP_ID);
    const secretKey = stripEnvQuotes(process.env.MAGMA_SECRET_KEY);

    if (!appId || !secretKey) {
      throw new Error(
        "MAGMA_APP_ID atau MAGMA_SECRET_KEY belum dikonfigurasi di server environment."
      );
    }

    const previousState = this.state;
    const recentAuths = (this.state?.auth_history_ms ?? []).filter(
      (ts) => now - ts < ONE_HOUR_MS
    );

    const baseUrl = getMagmaApiBaseUrl();
    const query = new URLSearchParams({
      app_id: appId,
      secret_key: secretKey,
    });

    let result;
    try {
      result = await magmaRequestJson<Partial<MagmaLoginResponse>>(
        `${baseUrl}/api/login/stakeholder?${query.toString()}`,
        { method: "POST", timeoutMs: 12_000 }
      );
    } catch (networkErr) {
      // Do not consume the 65-minute login cooldown if DNS/network failed before reaching MAGMA.
      this.state = previousState;
      throw networkErr;
    }

    // Upstream responded (200, 401, 403, 429): persist 65-minute attempt lock immediately.
    const lockState: PersistedMagmaToken = {
      token: previousState?.token ?? "",
      type: previousState?.type ?? "Bearer",
      expired_at: previousState?.expired_at ?? "",
      fetched_at: previousState?.fetched_at ?? "",
      expires_at_ms: previousState?.expires_at_ms ?? 0,
      fetched_at_ms: previousState?.fetched_at_ms ?? 0,
      last_login_attempt_ms: now,
      auth_history_ms: [...recentAuths, now],
      invalidated: true,
    };

    if (!result.ok || !result.data?.token) {
      this.state = lockState;
      this.saveToDisk(lockState);
      throw new Error(
        `Autentikasi MAGMA API gagal dengan status HTTP ${result.status}.`
      );
    }

    const expiresAtMs = parseExpiredAtMs(
      result.data.expired_at,
      result.data.days_remaining,
      now
    );
    const nextState: PersistedMagmaToken = {
      token: result.data.token,
      type: result.data.type || "Bearer",
      expired_at:
        result.data.expired_at ||
        new Date(expiresAtMs).toISOString().slice(0, 10),
      fetched_at: new Date(now).toISOString(),
      expires_at_ms: expiresAtMs,
      fetched_at_ms: now,
      last_login_attempt_ms: now,
      auth_history_ms: [...recentAuths, now],
      invalidated: false,
    };

    this.state = nextState;
    this.saveToDisk(nextState);
    return nextState.token;
  }
}

const globalForToken = globalThis as unknown as {
  __geocareMagmaTokenManager?: MagmaTokenManager;
};

export const magmaTokenManager =
  globalForToken.__geocareMagmaTokenManager ??
  (globalForToken.__geocareMagmaTokenManager = new MagmaTokenManager());
