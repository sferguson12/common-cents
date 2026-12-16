import { Timestamp, type Firestore } from "@google-cloud/firestore";
import { describe, expect, it } from "vitest";
import {
  BalanceAcknowledgmentIntegrityError,
  createFirestoreBalanceBatchStore,
} from "./balance-batches";

type RecordValue = Record<string, unknown>;
class Harness {
  documents = new Map<string, RecordValue>();
  collection(name: string) {
    return {
      doc: (id: string) => ({ path: `${name}/${id}` }),
      where: (_field: string, _operator: string, _value: unknown) => ({
        get: async () => ({
          docs: [...this.documents.entries()]
            .filter(([path]) => path.startsWith(`${name}/`))
            .map(([path, data]) => ({
              id: path.split("/").slice(-1)[0],
              exists: true,
              data: () => data,
            })),
        }),
      }),
    };
  }
  async runTransaction<T>(
    work: (transaction: {
      get: (ref: {
        path: string;
      }) => Promise<{ exists: boolean; data: () => RecordValue | undefined }>;
      update: (ref: { path: string }, value: RecordValue) => void;
    }) => Promise<T>,
  ): Promise<T> {
    const writes: Array<[string, RecordValue]> = [];
    const result = await work({
      get: async (ref) => ({
        exists: this.documents.has(ref.path),
        data: () => this.documents.get(ref.path),
      }),
      update: (ref, value) => writes.push([ref.path, value]),
    });
    writes.forEach(([path, value]) =>
      this.documents.set(path, { ...this.documents.get(path), ...value }),
    );
    return result;
  }
}

describe("Firestore balance batches", () => {
  it("lists current balances but retains available-only records in storage", async () => {
    const db = new Harness();
    const expiry = Timestamp.fromMillis(Date.now() + 86_400_000);
    db.documents.set("balanceBatches/current", {
      itemId: "i",
      accountId: "a",
      status: "ready",
      currentBalance: 4,
      availableBalance: 3,
      syncedAt: expiry,
      expiresAt: expiry,
      isoCurrencyCode: "USD",
      unofficialCurrencyCode: null,
    });
    db.documents.set("balanceBatches/available", {
      itemId: "i",
      accountId: "b",
      status: "ready",
      currentBalance: null,
      availableBalance: 8,
      syncedAt: expiry,
      expiresAt: expiry,
      isoCurrencyCode: "USD",
      unofficialCurrencyCode: null,
    });
    const result = await createFirestoreBalanceBatchStore(db as unknown as Firestore).listReady();
    expect(result.batches.map((batch) => batch.batchId)).toEqual(["current"]);
    expect(db.documents.get("balanceBatches/available")?.availableBalance).toBe(8);
  });

  it("aborts all acknowledgments when one referenced document is missing", async () => {
    const db = new Harness();
    db.documents.set("balanceBatches/ready", {
      status: "ready",
      currentBalance: 10,
      importedAt: null,
    });
    const store = createFirestoreBalanceBatchStore(db as unknown as Firestore);
    await expect(store.acknowledge(["ready", "missing"])).rejects.toBeInstanceOf(
      BalanceAcknowledgmentIntegrityError,
    );
    expect(db.documents.get("balanceBatches/ready")?.status).toBe("ready");
  });
});
