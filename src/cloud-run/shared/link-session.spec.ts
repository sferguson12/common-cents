import { Timestamp } from "@google-cloud/firestore";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  toLinkSessionFirestoreUpdate,
  toLinkSessionRecord,
  toStoredLinkSession,
  type LinkSessionDocument,
  type LinkSessionRecord,
} from "./link-session";

const sessionRef = "a".repeat(64);
const firstSuccessAt = 1_700_000_010_000;
const now = 1_700_000_020_000;

function makeDocument(overrides: Partial<LinkSessionDocument> = {}): LinkSessionDocument {
  return {
    sessionRef,
    status: "waiting_for_link",
    createdAt: Timestamp.fromMillis(now - 10_000),
    updatedAt: Timestamp.fromMillis(now),
    plaidExpiresAt: Timestamp.fromMillis(now + 60_000),
    expiresAt: Timestamp.fromMillis(now + 24 * 60 * 60 * 1000),
    plaidSessionId: null,
    firstSuccessAt: null,
    itemId: null,
    failureReason: null,
    cancellationSource: null,
    ...overrides,
  };
}

function makeRecord(overrides: Partial<LinkSessionRecord> = {}): LinkSessionRecord {
  return {
    sessionRef,
    status: "waiting_for_link",
    plaidExpiresAtMs: now + 60_000,
    expiresAtMs: now + 24 * 60 * 60 * 1000,
    plaidSessionId: null,
    firstSuccessAtMs: null,
    itemId: null,
    failureReason: null,
    cancellationSource: null,
    ...overrides,
  };
}

afterEach(() => vi.restoreAllMocks());

describe("toLinkSessionRecord", () => {
  it("converts Firestore timestamps to millisecond values and preserves session fields", () => {
    const document = makeDocument({
      status: "processing",
      plaidExpiresAt: Timestamp.fromMillis(now + 1_000),
      expiresAt: Timestamp.fromMillis(now + 2_000),
      plaidSessionId: "plaid-session",
      firstSuccessAt: Timestamp.fromMillis(firstSuccessAt),
      itemId: "item-123",
    });

    expect(toLinkSessionRecord(document)).toEqual({
      sessionRef,
      status: "processing",
      plaidExpiresAtMs: now + 1_000,
      expiresAtMs: now + 2_000,
      plaidSessionId: "plaid-session",
      firstSuccessAtMs: firstSuccessAt,
      itemId: "item-123",
      failureReason: null,
      cancellationSource: null,
    });
  });

  it("preserves null optional timestamps and values", () => {
    expect(toLinkSessionRecord(makeDocument())).toMatchObject({
      firstSuccessAtMs: null,
      plaidSessionId: null,
      itemId: null,
      failureReason: null,
      cancellationSource: null,
    });
  });
});

describe("toStoredLinkSession", () => {
  it.each([
    ["waiting_for_link", null, null],
    ["processing", firstSuccessAt, null],
    ["succeeded", firstSuccessAt, null],
    ["cancelled", null, null],
    ["failed", firstSuccessAt, "exchange_failed"],
  ] as const)(
    "serializes %s with its valid success and failure fields",
    (status, successAt, reason) => {
      const stored = toStoredLinkSession(
        makeRecord({
          status,
          firstSuccessAtMs: successAt,
          failureReason: reason,
        }),
      );

      expect(stored).toEqual({
        status,
        plaidExpiresAtMs: now + 60_000,
        expiresAtMs: now + 24 * 60 * 60 * 1000,
        firstSuccessAtMs: successAt,
        failureReason: reason,
      });
    },
  );

  it("uses the current time when a processing or succeeded record lacks its success timestamp", () => {
    vi.spyOn(Date, "now").mockReturnValue(now);

    expect(toStoredLinkSession(makeRecord({ status: "processing" }))).toMatchObject({
      status: "processing",
      firstSuccessAtMs: now,
    });
    expect(toStoredLinkSession(makeRecord({ status: "succeeded" }))).toMatchObject({
      status: "succeeded",
      firstSuccessAtMs: now,
    });
  });

  it("preserves zero as an existing success timestamp", () => {
    expect(
      toStoredLinkSession(makeRecord({ status: "succeeded", firstSuccessAtMs: 0 })),
    ).toMatchObject({
      status: "succeeded",
      firstSuccessAtMs: 0,
    });
  });
});

describe("toLinkSessionFirestoreUpdate", () => {
  it("writes status, mapped timestamps, and all related session fields", () => {
    const update = toLinkSessionFirestoreUpdate(
      makeRecord({
        status: "failed",
        plaidSessionId: "plaid-session",
        firstSuccessAtMs: firstSuccessAt,
        itemId: "item-123",
        failureReason: "processing_failed",
        cancellationSource: null,
      }),
      now,
    );

    expect(update).toEqual({
      status: "failed",
      updatedAt: Timestamp.fromMillis(now),
      plaidSessionId: "plaid-session",
      firstSuccessAt: Timestamp.fromMillis(firstSuccessAt),
      itemId: "item-123",
      failureReason: "processing_failed",
      cancellationSource: null,
    });
  });

  it("stores a null first-success timestamp when no success has occurred", () => {
    const update = toLinkSessionFirestoreUpdate(makeRecord(), now);

    expect(update).toMatchObject({
      status: "waiting_for_link",
      updatedAt: Timestamp.fromMillis(now),
      firstSuccessAt: null,
    });
  });
});
