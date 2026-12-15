import { createHash } from "node:crypto";
import { Timestamp, type Firestore } from "@google-cloud/firestore";
export type SyncedBalance = {
  accountId: string;
  currentBalance: number | null;
  availableBalance: number | null;
  isoCurrencyCode: string | null;
  unofficialCurrencyCode: string | null;
};

export type HistoryStatus = "loading" | "complete" | "unknown";
export type SyncError = "retryable" | "item_login_required" | null;
export type StagedChange = {
  kind: "added" | "modified";
  changeId: string;
  transactionId: string;
  postedDate: string;
  plaidAmount: number;
  isoCurrencyCode: string | null;
  unofficialCurrencyCode: string | null;
  name: string;
  merchantName: string | null;
  originalDescription: string | null;
  checkNumber: string | null;
};
export type AccountChangeGroup = {
  accountId: string;
  changes: Array<{
    kind: "added" | "modified";
    transaction: {
      accountId: string;
      pending: boolean;
      transactionId: string;
      postedDate: string;
      amount: number;
      isoCurrencyCode: string | null;
      unofficialCurrencyCode: string | null;
      name: string;
      merchantName: string | null;
      originalDescription: string | null;
      checkNumber: string | null;
    };
  }>;
};

const pageSize = 100;
const dayMs = 24 * 60 * 60 * 1000;

export function createFirestoreTransactionBatchStore(firestore: Firestore) {
  const items = firestore.collection("items");
  const batchCollection = firestore.collection("batches");
  const balanceCollection = firestore.collection("balanceBatches");

  return {
    async loadItem(
      itemId: string,
    ): Promise<{ accessTokenSecret: string; cursor: string | null; available: boolean } | null> {
      const snapshot = await items.doc(itemId).get();
      if (!snapshot.exists) return null;
      const item = snapshot.data() as {
        secretResourceName: string;
        transactionsCursor?: string | null;
        available?: boolean;
      };
      return {
        accessTokenSecret: item.secretResourceName,
        cursor: item.transactionsCursor ?? null,
        available: item.available !== false,
      };
    },

    async recordSyncError(itemId: string, syncError: SyncError): Promise<void> {
      await items.doc(itemId).update({ transactionsSyncError: syncError });
    },

    async stageAndAdvance(
      itemId: string,
      fromCursor: string | null,
      nextCursor: string,
      historyStatus: HistoryStatus,
      accountGroups: AccountChangeGroup[],
      balances: SyncedBalance[] = [],
      balanceSyncTime = new Date(),
    ): Promise<void> {
      const itemRef = items.doc(itemId);
      const startingItem = await itemRef.get();
      if (!startingItem.exists) throw new Error("Item is unavailable.");
      const startingCursor =
        (startingItem.data() as { transactionsCursor?: string | null }).transactionsCursor ?? null;
      if (startingCursor !== fromCursor) {
        if (startingCursor === nextCursor) return;
        throw new Error("Transaction cursor changed during sync.");
      }
      const syncTime = Timestamp.now();
      const batches = accountGroups.map((group) => {
        const batchId = createHash("sha256")
          .update(
            `${itemId}\n${fromCursor ?? ""}\n${nextCursor}\n${group.accountId}\n${JSON.stringify(group.changes)}`,
          )
          .digest("hex");
        const batchRef = batchCollection.doc(batchId);
        const changes: StagedChange[] = group.changes.map(({ kind, transaction }, index) => ({
          kind,
          changeId: `${index}-${createHash("sha256").update(`${kind}:${transaction.transactionId}:${index}`).digest("hex").slice(0, 16)}`,
          transactionId: transaction.transactionId,
          postedDate: transaction.postedDate,
          plaidAmount: transaction.amount,
          isoCurrencyCode: transaction.isoCurrencyCode,
          unofficialCurrencyCode: transaction.unofficialCurrencyCode,
          name: transaction.name,
          merchantName: transaction.merchantName,
          originalDescription: transaction.originalDescription,
          checkNumber: transaction.checkNumber,
        }));
        const pages = Array.from(
          { length: Math.ceil(changes.length / pageSize) },
          (_, pageIndex) => ({
            pageIndex,
            changes: changes.slice(pageIndex * pageSize, (pageIndex + 1) * pageSize),
          }),
        );
        return { batchRef, batchId, accountId: group.accountId, pages };
      });

      for (const batch of batches) {
        const pageCount = await firestore.runTransaction(async (transaction) => {
          const [itemSnapshot, batchSnapshot] = await Promise.all([
            transaction.get(itemRef),
            transaction.get(batch.batchRef),
          ]);
          if (!itemSnapshot.exists) throw new Error("Item is unavailable.");
          const currentCursor =
            (itemSnapshot.data() as { transactionsCursor?: string | null }).transactionsCursor ??
            null;
          if (currentCursor !== fromCursor) {
            if (currentCursor === nextCursor) return null;
            throw new Error("Transaction cursor changed during sync.");
          }
          const existingData = batchSnapshot.exists
            ? (batchSnapshot.data() as { syncedAt?: Timestamp; pageCount?: number; status: string })
            : null;
          if (existingData && existingData.status !== "draft") return null;
          const syncedAt = existingData?.syncedAt ?? syncTime;
          const expiresAt = Timestamp.fromMillis(syncedAt.toMillis() + 90 * dayMs);
          const count = Math.max(existingData?.pageCount ?? 0, batch.pages.length);
          transaction.set(
            batch.batchRef,
            {
              itemId,
              accountId: batch.accountId,
              fromCursor,
              syncedAt,
              status: "draft",
              pageCount: count,
              importedAt: null,
              expiresAt,
            },
            { merge: true },
          );
          return count;
        });
        if (pageCount === null) continue;
        const batchSnapshot = await batch.batchRef.get();
        const syncedAt = (batchSnapshot.data() as { syncedAt: Timestamp }).syncedAt;
        const expiresAt = Timestamp.fromMillis(syncedAt.toMillis() + 90 * dayMs);
        for (let pageIndex = 0; pageIndex < pageCount; pageIndex += 1) {
          const page = batch.pages[pageIndex];
          const pageRef = batch.batchRef.collection("transactionBatchPages").doc(String(pageIndex));
          await firestore.runTransaction(async (transaction) => {
            const [itemSnapshot, batchState] = await Promise.all([
              transaction.get(itemRef),
              transaction.get(batch.batchRef),
            ]);
            if (!itemSnapshot.exists) throw new Error("Item is unavailable.");
            const currentCursor =
              (itemSnapshot.data() as { transactionsCursor?: string | null }).transactionsCursor ??
              null;
            if (currentCursor !== fromCursor) {
              if (currentCursor === nextCursor) return;
              throw new Error("Transaction cursor changed during sync.");
            }
            if (!batchState.exists || (batchState.data() as { status: string }).status !== "draft")
              return;
            transaction.set(
              pageRef,
              page ? { ...page, expiresAt } : { pageIndex, changes: [], expiresAt },
            );
          });
        }
      }

      const syncedAt = Timestamp.fromDate(balanceSyncTime);
      const balanceSnapshots = balances.map((balance) => ({
        reference: balanceCollection.doc(),
        balance,
      }));
      const balanceExpiresAt = Timestamp.fromMillis(syncedAt.toMillis() + 90 * dayMs);
      await firestore.runTransaction(async (transaction) => {
        const itemSnapshot = await transaction.get(itemRef);
        if (!itemSnapshot.exists) throw new Error("Item is unavailable.");
        const current =
          (itemSnapshot.data() as { transactionsCursor?: string | null }).transactionsCursor ??
          null;
        if (current !== fromCursor) {
          if (current === nextCursor) return;
          throw new Error("Transaction cursor changed during sync.");
        }
        const batchSnapshots = await Promise.all(
          batches.map((batch) => transaction.get(batch.batchRef)),
        );
        batchSnapshots.forEach((snapshot, index) => {
          if (snapshot.exists && (snapshot.data() as { status: string }).status === "draft") {
            transaction.update(batches[index].batchRef, { status: "ready" });
          }
        });
        for (const { reference, balance } of balanceSnapshots) {
          transaction.create(reference, {
            itemId,
            accountId: balance.accountId,
            currentBalance: balance.currentBalance,
            availableBalance: balance.availableBalance,
            isoCurrencyCode: balance.isoCurrencyCode,
            unofficialCurrencyCode: balance.unofficialCurrencyCode,
            syncedAt,
            status: "ready",
            importedAt: null,
            expiresAt: balanceExpiresAt,
          });
        }
        transaction.update(itemRef, {
          transactionsCursor: nextCursor || current,
          transactionsHistoryStatus: historyStatus,
          transactionsSyncError: null,
        });
      });
    },

    async listReady(itemId: string): Promise<{
      historyStatus: HistoryStatus;
      syncError: SyncError;
      batches: Array<{ batchId: string; accountId: string; syncedAt: string; expiresAt: string }>;
    } | null> {
      const item = await items.doc(itemId).get();
      if (!item.exists) return null;
      const data = item.data() as {
        transactionsHistoryStatus?: HistoryStatus;
        transactionsSyncError?: SyncError;
      };
      const snapshot = await batchCollection
        .where("itemId", "==", itemId)
        .where("status", "==", "ready")
        .get();
      return {
        historyStatus: data.transactionsHistoryStatus ?? "unknown",
        syncError: data.transactionsSyncError ?? null,
        batches: snapshot.docs
          .filter((doc) => {
            const expiration = (doc.data() as { expiresAt: Timestamp }).expiresAt;
            return expiration.toMillis() > Date.now();
          })
          .map((doc) => {
            const batch = doc.data() as {
              accountId: string;
              syncedAt: Timestamp;
              expiresAt: Timestamp;
            };
            return {
              batchId: doc.id,
              accountId: batch.accountId,
              syncedAt: batch.syncedAt.toDate().toISOString(),
              expiresAt: batch.expiresAt.toDate().toISOString(),
            };
          }),
      };
    },

    async getReady(
      itemId: string,
      batchId: string,
    ): Promise<{ batchId: string; accountId: string; changes: StagedChange[] } | null> {
      const batchRef = batchCollection.doc(batchId);
      const batch = await batchRef.get();
      if (!batch.exists) return null;
      const data = batch.data() as {
        status: string;
        itemId: string;
        expiresAt: Timestamp;
        pageCount: number;
        accountId: string;
      };
      if (
        data.itemId !== itemId ||
        data.status !== "ready" ||
        data.expiresAt.toMillis() <= Date.now()
      )
        return null;
      const pages = await batchRef.collection("transactionBatchPages").orderBy("pageIndex").get();
      return {
        batchId,
        accountId: data.accountId,
        changes: pages.docs.flatMap((page) => (page.data() as { changes: StagedChange[] }).changes),
      };
    },

    async acknowledge(
      itemId: string,
      batchId: string,
    ): Promise<{ status: "imported"; importedAt: string; expiresAt: string } | null> {
      const batchRef = batchCollection.doc(batchId);
      return firestore.runTransaction(async (transaction) => {
        const batch = await transaction.get(batchRef);
        if (!batch.exists) return null;
        const data = batch.data() as {
          itemId: string;
          status: string;
          importedAt: Timestamp | null;
          expiresAt: Timestamp;
          pageCount: number;
        };
        if (data.itemId !== itemId) return null;
        if (data.status === "imported" && data.importedAt)
          return {
            status: "imported",
            importedAt: data.importedAt.toDate().toISOString(),
            expiresAt: data.expiresAt.toDate().toISOString(),
          };
        if (data.status !== "ready") return null;
        const importedAt = Timestamp.now();
        const expiresAt = Timestamp.fromMillis(importedAt.toMillis() + 3 * dayMs);
        transaction.update(batchRef, { status: "imported", importedAt, expiresAt });
        for (let index = 0; index < data.pageCount; index++)
          transaction.update(batchRef.collection("transactionBatchPages").doc(String(index)), {
            expiresAt,
          });
        return {
          status: "imported",
          importedAt: importedAt.toDate().toISOString(),
          expiresAt: expiresAt.toDate().toISOString(),
        };
      });
    },
  };
}
