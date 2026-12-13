import fs from "node:fs";
import path from "node:path";
import type { SimulationHistoryRecord } from "@/services/simulator/types";

const MAX_HISTORY_ITEMS = 30;
const CACHE_FILE = path.join(process.cwd(), ".cache", "simulation-history.json");

class SimulationHistoryStore {
  private items: SimulationHistoryRecord[] = [];
  private loadedFromDisk = false;

  private ensureLoaded(): void {
    if (this.loadedFromDisk) return;
    this.loadedFromDisk = true;
    try {
      if (fs.existsSync(CACHE_FILE)) {
        const raw = fs.readFileSync(CACHE_FILE, "utf-8");
        const parsed = JSON.parse(raw) as SimulationHistoryRecord[];
        if (Array.isArray(parsed)) {
          this.items = parsed.slice(0, MAX_HISTORY_ITEMS);
        }
      }
    } catch {
      // Gracefully continue with in-memory store (e.g. serverless read-only FS)
    }
  }

  private persistToDisk(): void {
    try {
      const dir = path.dirname(CACHE_FILE);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(CACHE_FILE, JSON.stringify(this.items, null, 2), "utf-8");
    } catch {
      // Ignore write failures on read-only serverless file systems
    }
  }

  list(): SimulationHistoryRecord[] {
    this.ensureLoaded();
    return [...this.items];
  }

  getById(id: string): SimulationHistoryRecord | null {
    this.ensureLoaded();
    return this.items.find((item) => item.id === id) ?? null;
  }

  save(record: SimulationHistoryRecord): SimulationHistoryRecord {
    this.ensureLoaded();
    this.items = [record, ...this.items.filter((i) => i.id !== record.id)].slice(
      0,
      MAX_HISTORY_ITEMS
    );
    this.persistToDisk();
    return record;
  }

  delete(id: string): boolean {
    this.ensureLoaded();
    const before = this.items.length;
    this.items = this.items.filter((item) => item.id !== id);
    if (this.items.length !== before) {
      this.persistToDisk();
      return true;
    }
    return false;
  }
}

const globalForHistory = globalThis as unknown as {
  __geocareSimulationHistoryStore?: SimulationHistoryStore;
};

export const simulationHistoryStore =
  globalForHistory.__geocareSimulationHistoryStore ??
  (globalForHistory.__geocareSimulationHistoryStore =
    new SimulationHistoryStore());
