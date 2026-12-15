import { Timestamp, type Firestore } from "@google-cloud/firestore";

const dayMs = 24 * 60 * 60 * 1000;

export class BalanceAcknowledgmentIntegrityError extends Error {
  constructor() {
    super("A balance acknowledgment record is missing or invalid.");
    this.name = "BalanceAcknowledgmentIntegrityError";
  }
}

export function createFirestoreBalanceBatchStore(firestore: Firestore) {
  const collection = firestore.collection("balanceBatches");
  return {
    async listReady(): Promise<{
      batches: Array<{
        batchId: string;
        itemId: string;
        accountId: string;
        syncedAt: string;
        balance: number;
        isoCurrencyCode: string | null;
        unofficialCurrencyCode: string | null;
      }>;
    }> {
      const snapshot = await collection.where("status", "==", "ready").get();
      const now = Date.now();
      return {
        batches: snapshot.docs.flatMap((doc) => {
          const data = doc.data() as {
            itemId: string;
            accountId: string;
            status: string;
            currentBalance: number | null;
            syncedAt: Timestamp;
            expiresAt: Timestamp;
            isoCurrencyCode: string | null;
            unofficialCurrencyCode: string | null;
          };
          if (data.expiresAt.toMillis() <= now || data.currentBalance === null) return [];
          return [
            {
              batchId: doc.id,
              itemId: data.itemId,
              accountId: data.accountId,
              syncedAt: data.syncedAt.toDate().toISOString(),
              balance: data.currentBalance,
              isoCurrencyCode: data.isoCurrencyCode,
              unofficialCurrencyCode: data.unofficialCurrencyCode,
            },
          ];
        }),
      };
    },
    async acknowledge(batchIds: string[]): Promise<{ status: "imported" }> {
      const references = batchIds.map((id) => collection.doc(id));
      await firestore.runTransaction(async (transaction) => {
        const snapshots = await Promise.all(
          references.map((reference) => transaction.get(reference)),
        );
        const records = snapshots.map((snapshot) =>
          snapshot.exists
            ? (snapshot.data() as {
                status: string;
                currentBalance: number | null;
                importedAt: Timestamp | null;
              })
            : null,
        );
        if (
          records.some(
            (record) =>
              !record ||
              typeof record.currentBalance !== "number" ||
              !Number.isFinite(record.currentBalance) ||
              (record.status !== "ready" && record.status !== "imported"),
          )
        ) {
          throw new BalanceAcknowledgmentIntegrityError();
        }
        const importedAt = Timestamp.now();
        const expiresAt = Timestamp.fromMillis(importedAt.toMillis() + 3 * dayMs);
        records.forEach((record, index) => {
          if (record?.status === "ready")
            transaction.update(references[index], { status: "imported", importedAt, expiresAt });
        });
      });
      return { status: "imported" };
    },
  };
}
