import fs from "node:fs";
import path from "node:path";

interface PersistedMagmaToken {
  accessToken: string;
  obtainedAtMs: number;
  expiresAtMs: number;
  authHistoryMs: number[];
}

const ONE_HOUR_MS = 60 * 60 * 1000;
const TOKEN_SAFETY_BUFFER_MS = 60 * 1000;
const TOKEN_CACHE_FILE = path.join(process.cwd(), ".cache", "magma-token.json");

// Enforce MAGMA API rule: authentication endpoint may be called at most once per hour.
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
      const parsed = JSON.parse(raw) as PersistedMagmaToken;
      if (parsed.accessToken && parsed.expiresAtMs) {
        this.state = parsed;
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
      fs.writeFileSync(
        TOKEN_CACHE_FILE,
        JSON.stringify(nextState, null, 2),
        { mode: 0o600 }
      );
    } catch {
      // Serverless read-only filesystems fall back cleanly to in-memory singleton state.
    }
  }

  public getStatus(): {
    hasCachedToken: boolean;
    tokenExpiresAt: string | null;
    authCountLastHour: number;
  } {
    const now = Date.now();
    const history = (this.state?.authHistoryMs ?? []).filter(
      (ts) => now - ts < ONE_HOUR_MS
    );
    const valid =
      Boolean(this.state?.accessToken) &&
      (this.state?.expiresAtMs ?? 0) > now + TOKEN_SAFETY_BUFFER_MS;

    return {
      hasCachedToken: valid,
      tokenExpiresAt:
        valid && this.state
          ? new Date(this.state.expiresAtMs).toISOString()
          : null,
      authCountLastHour: history.length,
    };
  }

  public async getValidBearerToken(): Promise<string> {
    const now = Date.now();
    if (
      this.state &&
      this.state.accessToken &&
      this.state.expiresAtMs > now + TOKEN_SAFETY_BUFFER_MS
    ) {
      return this.state.accessToken;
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
    const now = Date.now();
    const recentAuths = (this.state?.authHistoryMs ?? []).filter(
      (ts) => now - ts < ONE_HOUR_MS
    );

    if (recentAuths.length >= 1) {
      const waitSec = Math.ceil(
        (ONE_HOUR_MS - (now - recentAuths[0])) / 1000
      );
      throw new Error(
        `MAGMA Auth Guard aktif: batas login maksimal 1x per jam. Coba kembali dalam ${waitSec} detik.`
      );
    }

    const baseUrl =
      process.env.MAGMA_BASE_URL || "https://magma.esdm.go.id/api/v1";
    const authPath = process.env.MAGMA_AUTH_ENDPOINT || "/auth/login";
    const appId = process.env.MAGMA_APP_ID;
    const secretKey = process.env.MAGMA_SECRET_KEY;

    if (!appId || !secretKey) {
      throw new Error(
        "MAGMA_APP_ID atau MAGMA_SECRET_KEY belum dikonfigurasi di server environment."
      );
    }

    const response = await fetch(`${baseUrl}${authPath}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        app_id: appId,
        secret_key: secretKey,
      }),
      cache: "no-store",
    });

    if (!response.ok) {
      throw new Error(
        `Autentikasi MAGMA API gagal dengan status HTTP ${response.status}.`
      );
    }

    const payload = (await response.json()) as {
      token?: string;
      access_token?: string;
      data?: { token?: string; expires_in?: number };
      expires_in?: number;
    };

    const accessToken =
      payload.access_token || payload.token || payload.data?.token;
    if (!accessToken) {
      throw new Error("Respons autentikasi MAGMA tidak memuat access token.");
    }

    const expiresInSec =
      payload.expires_in || payload.data?.expires_in || 3600;
    const nextState: PersistedMagmaToken = {
      accessToken,
      obtainedAtMs: now,
      expiresAtMs: now + expiresInSec * 1000,
      authHistoryMs: [...recentAuths, now],
    };

    this.state = nextState;
    this.saveToDisk(nextState);
    return accessToken;
  }
}

const globalForToken = globalThis as unknown as {
  __geocareMagmaTokenManager?: MagmaTokenManager;
};

export const magmaTokenManager =
  globalForToken.__geocareMagmaTokenManager ??
  (globalForToken.__geocareMagmaTokenManager = new MagmaTokenManager());
