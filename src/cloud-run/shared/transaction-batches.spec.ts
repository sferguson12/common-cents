import { Timestamp, type Firestore } from "@google-cloud/firestore";
import { describe, expect, it } from "vitest";
import {
  createFirestoreTransactionBatchStore,
  type AccountChangeGroup,
} from "./transaction-batches";

type StoredDocument = Record<string, unknown>;
type DocumentSnapshot = {
  id: string;
  exists: boolean;
  data: () => StoredDocument | undefined;
};
type DocumentReference = {
  id: string;
  path: string;
  get: () => Promise<DocumentSnapshot>;
  collection: (name: string) => CollectionReference;
};
type CollectionReference = {
  doc: (id: string) => DocumentReference;
  where: (field: string, operator: string, value: unknown) => CollectionReference;
  orderBy: (field: string) => CollectionReference;
  get: () => Promise<{ docs: DocumentSnapshot[] }>;
};

class FirestoreHarness {
  private generatedId = 0;
  readonly documents = new Map<string, StoredDocument>();
  readonly reads: string[] = [];
  readonly transactionWrites: string[] = [];

  collection(name: string): CollectionReference {
    return this.collectionReference(name, []);
  }

  async runTransaction<T>(
    operation: (transaction: {
      get: (reference: DocumentReference) => Promise<DocumentSnapshot>;
      set: (
        reference: DocumentReference,
        data: StoredDocument,
        options?: { merge: boolean },
      ) => void;
      update: (reference: DocumentReference, data: StoredDocument) => void;
      create: (reference: DocumentReference, data: StoredDocument) => void;
    }) => Promise<T>,
  ): Promise<T> {
    return operation({
      get: (reference) => this.read(reference.path),
      set: (reference, data, options) => {
        this.transactionWrites.push(reference.path);
        this.documents.set(
          reference.path,
          options?.merge ? { ...this.documents.get(reference.path), ...data } : data,
        );
      },
      update: (reference, data) => {
        this.transactionWrites.push(reference.path);
        this.documents.set(reference.path, { ...this.documents.get(reference.path), ...data });
      },
      create: (reference, data) => {
        this.transactionWrites.push(reference.path);
        this.documents.set(reference.path, data);
      },
    });
  }

  private collectionReference(
    path: string,
    filters: Array<{ field: string; value: unknown }>,
  ): CollectionReference {
    return {
      doc: (id) => this.documentReference(`${path}/${id ?? `generated-${this.generatedId++}`}`),
      where: (field, _operator, value) =>
        this.collectionReference(path, [...filters, { field, value }]),
      orderBy: () => this.collectionReference(path, filters),
      get: async () => {
        this.reads.push(path);
        const docs = [...this.documents.entries()]
          .filter(([documentPath]) => {
            const parent = documentPath.slice(0, documentPath.lastIndexOf("/"));
            return parent === path;
          })
          .map(([documentPath, data]) => this.snapshot(documentPath, data))
          .filter((document) =>
            filters.every(({ field, value }) => (document.data()?.[field] as unknown) === value),
          );
        return { docs };
      },
    };
  }

  private documentReference(path: string): DocumentReference {
    const id = path.slice(path.lastIndexOf("/") + 1);
    return {
      id,
      path,
      get: () => this.read(path),
      collection: (name) => this.collectionReference(`${path}/${name}`, []),
    };
  }

  private async read(path: string): Promise<DocumentSnapshot> {
    this.reads.push(path);
    return this.snapshot(path, this.documents.get(path));
  }

  private snapshot(path: string, data: StoredDocument | undefined): DocumentSnapshot {
    return {
      id: path.slice(path.lastIndexOf("/") + 1),
      exists: data !== undefined,
      data: () => data,
    };
  }
}

const postedChanges: AccountChangeGroup[] = [
  {
    accountId: "account-1",
    changes: [
      {
        kind: "added",
        transaction: {
          accountId: "account-1",
          pending: false,
          transactionId: "transaction-1",
          postedDate: "2026-12-01",
          amount: 12,
          isoCurrencyCode: "USD",
          unofficialCurrencyCode: null,
          name: "Market",
          merchantName: null,
          originalDescription: null,
          checkNumber: null,
        },
      },
    ],
  },
];

function storeFor(harness: FirestoreHarness) {
  return createFirestoreTransactionBatchStore(harness as unknown as Firestore);
}

describe("Firestore transaction batch store", () => {
  it("stages current and available balances in the cursor-advance commit", async () => {
    const harness = new FirestoreHarness();
    harness.documents.set("items/item-1", { transactionsCursor: null });
    await storeFor(harness).stageAndAdvance(
      "item-1",
      null,
      "cursor-1",
      "complete",
      [],
      [
        {
          accountId: "account-1",
          currentBalance: 30,
          availableBalance: 25,
          isoCurrencyCode: "USD",
          unofficialCurrencyCode: null,
        },
      ],
    );
    const [path, value] = [...harness.documents.entries()].find(([key]) =>
      key.startsWith("balanceBatches/"),
    )!;
    expect(path).toMatch(/^balanceBatches\//);
    expect(value).toMatchObject({
      itemId: "item-1",
      accountId: "account-1",
      currentBalance: 30,
      availableBalance: 25,
      status: "ready",
    });
    expect(
      (value.expiresAt as Timestamp).toMillis() - (value.syncedAt as Timestamp).toMillis(),
    ).toBe(90 * 24 * 60 * 60 * 1000);
    expect(
      (harness.documents.get("items/item-1") as { transactionsCursor: string }).transactionsCursor,
    ).toBe("cursor-1");
  });

  it("stages each batch in the top-level collection with its Item ID and Item-scoped ID", async () => {
    const harness = new FirestoreHarness();
    harness.documents.set("items/item-1", { transactionsCursor: null });
    harness.documents.set("items/item-2", { transactionsCursor: null });
    const store = storeFor(harness);

    await store.stageAndAdvance("item-1", null, "cursor-1", "complete", postedChanges);
    await store.stageAndAdvance("item-2", null, "cursor-1", "complete", postedChanges);

    const batches = [...harness.documents.entries()].filter(([path]) =>
      /^batches\/[^/]+$/.test(path),
    );
    expect(batches).toHaveLength(2);
    expect(batches.map(([, data]) => data.itemId).sort()).toEqual(["item-1", "item-2"]);
    expect(batches[0][0]).not.toBe(batches[1][0]);
    expect(
      [...harness.documents.keys()].some((path) => path.includes("/transactionBatches/")),
    ).toBe(false);
    expect(
      [...harness.documents.keys()].some((path) =>
        /^batches\/[^/]+\/transactionBatchPages\/0$/.test(path),
      ),
    ).toBe(true);
  });

  it("lists only ready, unexpired batches belonging to the requested Item", async () => {
    const harness = new FirestoreHarness();
    harness.documents.set("items/item-1", { transactionsHistoryStatus: "complete" });
    const future = Timestamp.fromMillis(Date.now() + 60_000);
    const past = Timestamp.fromMillis(Date.now() - 60_000);
    harness.documents.set("batches/ready-item-1", {
      itemId: "item-1",
      accountId: "account-1",
      status: "ready",
      syncedAt: future,
      expiresAt: future,
    });
    harness.documents.set("batches/ready-item-2", {
      itemId: "item-2",
      accountId: "account-2",
      status: "ready",
      syncedAt: future,
      expiresAt: future,
    });
    harness.documents.set("batches/imported-item-1", {
      itemId: "item-1",
      accountId: "account-3",
      status: "imported",
      syncedAt: future,
      expiresAt: future,
    });
    harness.documents.set("batches/expired-item-1", {
      itemId: "item-1",
      accountId: "account-4",
      status: "ready",
      syncedAt: past,
      expiresAt: past,
    });

    const result = await storeFor(harness).listReady("item-1");

    expect(result?.batches.map(({ batchId }) => batchId)).toEqual(["ready-item-1"]);
    expect(harness.reads).toContain("batches");
  });

  it("does not read payload pages when a staged batch belongs to another Item", async () => {
    const harness = new FirestoreHarness();
    harness.documents.set("batches/batch-1", {
      itemId: "item-2",
      accountId: "account-1",
      status: "ready",
      pageCount: 1,
      expiresAt: Timestamp.fromMillis(Date.now() + 60_000),
    });

    const result = await storeFor(harness).getReady("item-1", "batch-1");

    expect(result).toBeNull();
    expect(harness.reads).toContain("batches/batch-1");
    expect(harness.reads.some((path) => path.includes("transactionBatchPages"))).toBe(false);
  });

  it("does not return an old acknowledgment or update pages when the Item does not match", async () => {
    const harness = new FirestoreHarness();
    harness.documents.set("batches/batch-1", {
      itemId: "item-2",
      accountId: "account-1",
      status: "imported",
      importedAt: Timestamp.fromMillis(Date.now() - 30_000),
      pageCount: 1,
      expiresAt: Timestamp.fromMillis(Date.now() + 60_000),
    });

    const result = await storeFor(harness).acknowledge("item-1", "batch-1");

    expect(result).toBeNull();
    expect(harness.reads).toContain("batches/batch-1");
    expect(harness.transactionWrites).toEqual([]);
  });
});
