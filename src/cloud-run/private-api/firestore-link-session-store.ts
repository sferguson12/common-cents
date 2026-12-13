import { Timestamp, type Firestore } from "@google-cloud/firestore";
import {
  toLinkSessionRecord,
  toStoredLinkSession,
  type LinkSessionDocument,
} from "../shared/link-session";
import type { NewPrivateApiLinkSession, PrivateApiLinkSessionStore } from "./link-session-service";

export function createFirestoreLinkSessionStore(firestore: Firestore): PrivateApiLinkSessionStore {
  const sessions = firestore.collection("linkSessions");

  return {
    create: async (session: NewPrivateApiLinkSession) => {
      const createdAt = Timestamp.fromMillis(session.createdAtMs);
      const document: LinkSessionDocument = {
        sessionRef: session.sessionRef,
        status: "waiting_for_link",
        createdAt,
        updatedAt: createdAt,
        plaidExpiresAt: Timestamp.fromMillis(session.plaidExpiresAtMs),
        expiresAt: Timestamp.fromMillis(session.expiresAtMs),
        plaidSessionId: null,
        firstSuccessAt: null,
        itemId: null,
        failureReason: null,
        cancellationSource: null,
      };
      await sessions.doc(session.sessionRef).create(document);
    },
    get: async (sessionRef) => {
      const snapshot = await sessions.doc(sessionRef).get();
      if (!snapshot.exists) return null;
      return toStoredLinkSession(toLinkSessionRecord(snapshot.data() as LinkSessionDocument));
    },
  };
}
