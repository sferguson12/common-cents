import type { Firestore } from "@google-cloud/firestore";
import {
  toLinkSessionRecord,
  toLinkSessionFirestoreUpdate,
  type LinkSessionDocument,
} from "../shared/link-session";
import { transitionLinkSession } from "./plaid-event-handler";
import type { PlaidLinkEvent } from "./webhook";

export type FirestoreLinkEventStore = {
  transition: (
    sessionRef: string,
    event: PlaidLinkEvent,
    now: number,
  ) => Promise<
    { kind: "done" } | { kind: "dispatch"; plaidSessionId: string; publicToken: string }
  >;
};

export function createFirestoreLinkEventStore(firestore: Firestore): FirestoreLinkEventStore {
  const sessions = firestore.collection("linkSessions");

  return {
    transition: (sessionRef, event, now) =>
      firestore.runTransaction(async (transaction) => {
        const reference = sessions.doc(sessionRef);
        const snapshot = await transaction.get(reference);
        if (!snapshot.exists) return { kind: "done" as const };
        const previous = toLinkSessionRecord(snapshot.data() as LinkSessionDocument);
        const next = transitionLinkSession(previous, event, now);
        if (next.session !== previous) {
          transaction.update(reference, toLinkSessionFirestoreUpdate(next.session, now));
        }
        return next.dispatch === null
          ? { kind: "done" as const }
          : {
              kind: "dispatch" as const,
              plaidSessionId: next.dispatch.plaidSessionId,
              publicToken: next.dispatch.publicToken,
            };
      }),
  };
}
