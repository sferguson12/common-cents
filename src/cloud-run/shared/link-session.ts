import { Timestamp } from "@google-cloud/firestore";

export type LinkFailureReason =
  | "link_error"
  | "invalid_completion"
  | "exchange_failed"
  | "processing_failed";

export type LinkSessionStatus =
  | "waiting_for_link"
  | "processing"
  | "succeeded"
  | "cancelled"
  | "failed";

export type LinkSessionRecord = {
  sessionRef: string;
  status: LinkSessionStatus;
  plaidExpiresAtMs: number;
  expiresAtMs: number;
  plaidSessionId: string | null;
  firstSuccessAtMs: number | null;
  itemId: string | null;
  failureReason: LinkFailureReason | null;
  cancellationSource: "activity" | "session_finished" | null;
};

export type StoredLinkSession =
  | (SessionTimes & { status: "waiting_for_link"; firstSuccessAtMs: null; failureReason: null })
  | (SessionTimes & { status: "processing"; firstSuccessAtMs: number; failureReason: null })
  | (SessionTimes & { status: "succeeded"; firstSuccessAtMs: number; failureReason: null })
  | (SessionTimes & { status: "cancelled"; firstSuccessAtMs: null; failureReason: null })
  | (SessionTimes & {
      status: "failed";
      firstSuccessAtMs: null | number;
      failureReason: LinkFailureReason;
    });

export type LinkTaskSession = {
  status: LinkSessionStatus;
  plaidSessionId: string | null;
  itemId: string | null;
  expiresAtMs: number;
};

export type LinkSessionDocument = {
  sessionRef: string;
  status: LinkSessionStatus;
  createdAt: Timestamp;
  updatedAt: Timestamp;
  plaidExpiresAt: Timestamp;
  expiresAt: Timestamp;
  plaidSessionId: string | null;
  firstSuccessAt: Timestamp | null;
  itemId: string | null;
  failureReason: LinkFailureReason | null;
  cancellationSource: "activity" | "session_finished" | null;
};

type SessionTimes = { plaidExpiresAtMs: number; expiresAtMs: number };

export function toLinkSessionRecord(document: LinkSessionDocument): LinkSessionRecord {
  return {
    sessionRef: document.sessionRef,
    status: document.status,
    plaidExpiresAtMs: document.plaidExpiresAt.toMillis(),
    expiresAtMs: document.expiresAt.toMillis(),
    plaidSessionId: document.plaidSessionId,
    firstSuccessAtMs: document.firstSuccessAt?.toMillis() ?? null,
    itemId: document.itemId,
    failureReason: document.failureReason,
    cancellationSource: document.cancellationSource,
  };
}

export function toStoredLinkSession(record: LinkSessionRecord): StoredLinkSession {
  const common = {
    plaidExpiresAtMs: record.plaidExpiresAtMs,
    expiresAtMs: record.expiresAtMs,
  };
  switch (record.status) {
    case "waiting_for_link":
      return { ...common, status: "waiting_for_link", firstSuccessAtMs: null, failureReason: null };
    case "processing":
      return {
        ...common,
        status: "processing",
        firstSuccessAtMs: record.firstSuccessAtMs ?? Date.now(),
        failureReason: null,
      };
    case "succeeded":
      return {
        ...common,
        status: "succeeded",
        firstSuccessAtMs: record.firstSuccessAtMs ?? Date.now(),
        failureReason: null,
      };
    case "cancelled":
      return { ...common, status: "cancelled", firstSuccessAtMs: null, failureReason: null };
    case "failed":
      return {
        ...common,
        status: "failed",
        firstSuccessAtMs: record.firstSuccessAtMs,
        failureReason: record.failureReason ?? "processing_failed",
      };
  }
}

export function toLinkSessionFirestoreUpdate(
  record: LinkSessionRecord,
  now: number,
): Partial<LinkSessionDocument> {
  return {
    status: record.status,
    updatedAt: Timestamp.fromMillis(now),
    plaidSessionId: record.plaidSessionId,
    firstSuccessAt:
      record.firstSuccessAtMs === null ? null : Timestamp.fromMillis(record.firstSuccessAtMs),
    itemId: record.itemId,
    failureReason: record.failureReason,
    cancellationSource: record.cancellationSource,
  };
}
