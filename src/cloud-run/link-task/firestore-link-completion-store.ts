import { Timestamp, type Firestore } from "@google-cloud/firestore";
import {
  toLinkSessionRecord,
  type LinkFailureReason,
  type LinkSessionDocument,
  type LinkTaskSession,
} from "../shared/link-session";
import type { LinkCompletionDependencies } from "./link-completion";

type ItemDocument = {
  itemId: string;
  environment: "sandbox";
  secretName: string;
  createdAt: Timestamp;
};

type FirestoreDependencies = Pick<
  LinkCompletionDependencies,
  "getSession" | "getItemRecordSecretName" | "checkpointItemId" | "completeSession" | "markFailure"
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
      return snapshot.exists ? (snapshot.data() as ItemDocument).secretName : null;
    },
    checkpointItemId: async (sessionRef, itemId) => {
      await sessions.doc(sessionRef).update({ itemId, updatedAt: Timestamp.now() });
    },
    completeSession: async (sessionRef, itemId) => {
      const secretName = itemSecretResourceName(itemId);
      const sessionReference = sessions.doc(sessionRef);
      const itemReference = items.doc(itemId);
      return firestore.runTransaction(async (transaction) => {
        const sessionSnapshot = await transaction.get(sessionReference);
        const itemSnapshot = await transaction.get(itemReference);
        if (!sessionSnapshot.exists) return "conflict";
        const session = toLinkSessionRecord(sessionSnapshot.data() as LinkSessionDocument);
        if (session.status === "succeeded") return "completed";
        if (session.status !== "processing") return "conflict";
        if (
          itemSnapshot.exists &&
          (itemSnapshot.data() as ItemDocument).secretName !== secretName
        ) {
          return "conflict";
        }
        const now = Timestamp.now();
        if (!itemSnapshot.exists) {
          const item: ItemDocument = {
            itemId,
            environment: "sandbox",
            secretName,
            createdAt: now,
          };
          transaction.create(itemReference, item);
        }
        transaction.update(sessionReference, { status: "succeeded", updatedAt: now, itemId });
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
