import { Timestamp, type Firestore } from "@google-cloud/firestore";
import type {
  PrivateApiItem,
  PrivateApiItemAccount,
  PrivateApiItemStore,
} from "./link-session-service";
import { createFirestoreTransactionBatchStore } from "../shared/transaction-batches";
import { createFirestoreBalanceBatchStore } from "../shared/balance-batches";

type ItemDocument = {
  itemId: string;
  institutionName: string | null;
  createdAt: Timestamp;
};

type AccountDocument = {
  accountId: string;
  name: string;
  officialName: string | null;
  mask: string | null;
  type: string;
  subtype: string | null;
};

export function createFirestorePlaidItemStore(firestore: Firestore): PrivateApiItemStore {
  const items = firestore.collection("items");
  const transactionBatches = createFirestoreTransactionBatchStore(firestore);
  const balanceBatches = createFirestoreBalanceBatchStore(firestore);

  return {
    listItems: async (): Promise<PrivateApiItem[]> => {
      const snapshot = await items.get();
      return snapshot.docs.map((document) => {
        const item = document.data() as ItemDocument;
        return {
          itemId: item.itemId,
          institutionName: item.institutionName,
        };
      });
    },
    getItemAccounts: async (itemId): Promise<PrivateApiItemAccount[] | null> => {
      const itemReference = items.doc(itemId);
      const item = await itemReference.get();
      if (!item.exists) return null;
      const snapshot = await itemReference.collection("accounts").get();
      return snapshot.docs.map((document) => {
        const account = document.data() as AccountDocument;
        const result: PrivateApiItemAccount = {
          accountId: account.accountId,
          name: account.name,
          officialName: account.officialName,
          mask: account.mask,
          type: account.type,
          subtype: account.subtype,
        };
        return result;
      });
    },
    listTransactionBatches: (itemId) => transactionBatches.listReady(itemId),
    getStagedTransactionBatch: (itemId, batchId) => transactionBatches.getReady(itemId, batchId),
    acknowledgeTransactionBatch: (itemId, batchId) =>
      transactionBatches.acknowledge(itemId, batchId),
    listBalanceBatches: () => balanceBatches.listReady(),
    acknowledgeBalanceBatches: (batchIds) => balanceBatches.acknowledge(batchIds),
  };
}
