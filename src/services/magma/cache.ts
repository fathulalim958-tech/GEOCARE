export interface CacheEntry<T> {
  data: T;
  fetchedAtMs: number;
  expiresAtMs: number;
}

class GeologyResponseCache {
  private store = new Map<string, CacheEntry<unknown>>();
  private lastRequestByClient = new Map<string, number>();

  public getTtlMs(): number {
    const parsed = Number(process.env.MAGMA_CACHE_TTL_MS);
    return Number.isFinite(parsed) && parsed >= 60_000 ? parsed : 180_000;
  }

  public getLocationTtlMs(): number {
    const parsed = Number(process.env.MAGMA_LOCATION_CACHE_TTL_MS);
    return Number.isFinite(parsed) && parsed >= 60_000 ? parsed : 60_000;
  }

  public getMinPollIntervalMs(): number {
    const parsed = Number(process.env.MAGMA_MIN_POLL_INTERVAL_MS);
    return Number.isFinite(parsed) && parsed >= 1_000 ? parsed : 3_000;
  }

  // Reject client polling faster than 3 seconds unless serving a safe snapshot notice.
  public checkClientPollAllowed(clientKey: string): {
    allowed: boolean;
    retryAfterMs: number;
  } {
    const now = Date.now();
    const minInterval = this.getMinPollIntervalMs();
    const last = this.lastRequestByClient.get(clientKey);

    if (last !== undefined && now - last < minInterval) {
      return {
        allowed: false,
        retryAfterMs: minInterval - (now - last),
      };
    }

    this.lastRequestByClient.set(clientKey, now);
    if (this.lastRequestByClient.size > 2_000) {
      const cutoff = now - minInterval * 4;
      for (const [key, timestamp] of this.lastRequestByClient.entries()) {
        if (timestamp < cutoff) {
          this.lastRequestByClient.delete(key);
        }
      }
    }

    return { allowed: true, retryAfterMs: 0 };
  }

  public get<T>(key: string): CacheEntry<T> | null {
    const entry = this.store.get(key);
    if (!entry) {
      return null;
    }
    if (Date.now() >= entry.expiresAtMs) {
      return null;
    }
    return entry as CacheEntry<T>;
  }

  // Returns previously cached data even after TTL expiration so upstream timeouts degrade gracefully.
  public getStale<T>(key: string): CacheEntry<T> | null {
    const entry = this.store.get(key);
    if (!entry) {
      return null;
    }
    return entry as CacheEntry<T>;
  }

  public set<T>(key: string, data: T, customTtlMs?: number): CacheEntry<T> {
    const now = Date.now();
    const ttl = customTtlMs ?? this.getTtlMs();
    const entry: CacheEntry<T> = {
      data,
      fetchedAtMs: now,
      expiresAtMs: now + ttl,
    };
    this.store.set(key, entry);

    if (this.store.size > 500) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey) {
        this.store.delete(oldestKey);
      }
    }

    return entry;
  }
}

const globalForCache = globalThis as unknown as {
  __geocareGeologyCache?: GeologyResponseCache;
};

export const geologyCache =
  globalForCache.__geocareGeologyCache ??
  (globalForCache.__geocareGeologyCache = new GeologyResponseCache());
