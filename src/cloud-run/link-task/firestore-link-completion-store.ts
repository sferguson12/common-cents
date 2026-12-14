import { Timestamp, type Firestore } from "@google-cloud/firestore";
import {
  toLinkSessionRecord,
  type LinkFailureReason,
  type LinkSessionDocument,
  type LinkTaskSession,
} from "../shared/link-session";
import type { LinkCompletionDependencies } from "./link-completion";
import type { PlaidAccountSnapshot } from "../shared/plaid-client";

type ItemDocument = {
  itemId: string;
  institutionId: string | null;
  institutionName: string | null;
  linkSessionId: string;
  secretResourceName: string;
  createdAt: Timestamp;
};

type AccountDocument = {
  accountId: string;
  name: string;
  officialName: string | null;
  mask: string | null;
  type: string;
  subtype: string | null;
  refreshedAt: Timestamp;
};

type FirestoreDependencies = Pick<
  LinkCompletionDependencies,
  | "getSession"
  | "getItemRecordSecretName"
  | "checkpointItemId"
  | "saveItemAndAccounts"
  | "completeSession"
  | "markFailure"
>;

export function createFirestoreLinkCompletionStore(
  firestore: Firestore,
  itemSecretResourceName: (itemId: string) => string,
): FirestoreDependencies {
  const sessions = firestore.collection("linkSessions");
  const items = firestore.collection("items");

  return {
    getSession: async (sessionRef) => {
      const snapshot = await sessions.doc(sessionRef).get();
      if (!snapshot.exists) return null;
      const record = toLinkSessionRecord(snapshot.data() as LinkSessionDocument);
      const session: LinkTaskSession = {
        status: record.status,
        plaidSessionId: record.plaidSessionId,
        itemId: record.itemId,
        expiresAtMs: record.expiresAtMs,
      };
      return session;
    },
    getItemRecordSecretName: async (itemId) => {
      const snapshot = await items.doc(itemId).get();
      return snapshot.exists ? (snapshot.data() as ItemDocument).secretResourceName : null;
    },
    checkpointItemId: async (sessionRef, itemId) => {
      await sessions.doc(sessionRef).update({ itemId, updatedAt: Timestamp.now() });
    },
    saveItemAndAccounts: async (snapshot: PlaidAccountSnapshot, linkSessionId: string) => {
      const { itemId } = snapshot;
      const secretResourceName = itemSecretResourceName(itemId);
      const itemReference = items.doc(itemId);
      return firestore.runTransaction(async (transaction) => {
        const itemSnapshot = await transaction.get(itemReference);
        if (
          itemSnapshot.exists &&
          (itemSnapshot.data() as ItemDocument).secretResourceName !== secretResourceName
        ) {
          throw new Error("Plaid Item has a different token reference.");
        }
        const now = Timestamp.now();
        const item: ItemDocument = {
          itemId,
          institutionId: snapshot.institutionId,
          institutionName: snapshot.institutionName,
          linkSessionId,
          secretResourceName,
          createdAt: itemSnapshot.exists ? (itemSnapshot.data() as ItemDocument).createdAt : now,
        };
        const existing = itemSnapshot.exists
          ? (itemSnapshot.data() as ItemDocument & {
              transactionsCursor?: string | null;
              transactionsHistoryStatus?: "loading" | "complete" | "unknown";
              transactionsSyncError?: "retryable" | "item_login_required" | null;
            })
          : null;
        transaction.set(
          itemReference,
          {
            ...item,
            transactionsCursor: existing?.transactionsCursor ?? null,
            transactionsHistoryStatus: existing?.transactionsHistoryStatus ?? "loading",
            transactionsSyncError: existing?.transactionsSyncError ?? null,
          },
          { merge: true },
        );
        for (const account of snapshot.accounts) {
          const accountDocument: AccountDocument = {
            ...account,
            refreshedAt: now,
          };
          transaction.set(
            itemReference.collection("accounts").doc(account.accountId),
            accountDocument,
          );
        }
      });
    },
    completeSession: async (sessionRef, itemId) => {
      const sessionReference = sessions.doc(sessionRef);
      const itemReference = items.doc(itemId);
      return firestore.runTransaction(async (transaction) => {
        const sessionSnapshot = await transaction.get(sessionReference);
        const itemSnapshot = await transaction.get(itemReference);
        if (!sessionSnapshot.exists || !itemSnapshot.exists) return "conflict";
        const session = toLinkSessionRecord(sessionSnapshot.data() as LinkSessionDocument);
        if (session.status === "succeeded") return "completed";
        if (session.status !== "processing" || session.itemId !== itemId) return "conflict";
        const item = itemSnapshot.data() as ItemDocument;
        if (item.linkSessionId !== session.plaidSessionId) return "conflict";
        transaction.update(sessionReference, { status: "succeeded", updatedAt: Timestamp.now() });
        return "completed";
      });
    },
    markFailure: async (sessionRef, reason: LinkFailureReason) => {
      const reference = sessions.doc(sessionRef);
      await firestore.runTransaction(async (transaction) => {
        const snapshot = await transaction.get(reference);
        if (!snapshot.exists) return;
        const session = toLinkSessionRecord(snapshot.data() as LinkSessionDocument);
        if (session.status !== "processing") return;
        transaction.update(reference, {
          status: "failed",
          failureReason: reason,
          updatedAt: Timestamp.now(),
        });
      });
    },
  };
}
