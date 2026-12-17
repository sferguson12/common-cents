import { describe, expect, it, vi } from "vitest";
import {
  handleVerifiedLinkEvent,
  transitionLinkSession,
  type LinkSessionRecord,
  type PlaidLinkEventDependencies,
} from "./plaid-event-handler";

const session: LinkSessionRecord = {
  sessionRef: "a".repeat(64),
  status: "waiting_for_link",
  plaidExpiresAtMs: 10_000,
  expiresAtMs: 20_000,
  plaidSessionId: null,
  firstSuccessAtMs: null,
  itemId: null,
  failureReason: null,
  cancellationSource: null,
};

function makeDependencies(
  overrides: Partial<PlaidLinkEventDependencies> = {},
): PlaidLinkEventDependencies {
  return {
    transition: vi.fn(async () => ({ kind: "done" as const })),
    dispatch: vi.fn(async () => "projects/p/locations/r/queues/q/tasks/t"),
    now: () => 1_000,
    ...overrides,
  };
}

describe("verified Plaid Link events", () => {
  it("moves a valid successful completion to processing and dispatches its token", async () => {
    const event = {
      kind: "session_finished" as const,
      linkToken: "link-token-value",
      linkSessionId: "session-123",
      status: "success" as const,
      publicTokens: ["public-token-value"] as [string],
    };
    const result = transitionLinkSession(session, event, 1_000);

    expect(result.session).toMatchObject({
      status: "processing",
      plaidSessionId: "session-123",
      firstSuccessAtMs: 1_000,
    });
    expect(result.dispatch).toEqual({
      plaidSessionId: "session-123",
      publicToken: "public-token-value",
    });
  });

  it("records invalid completion when the verified success does not contain one token", () => {
    const result = transitionLinkSession(
      session,
      {
        kind: "session_finished",
        linkToken: "link-token-value",
        linkSessionId: "session-123",
        status: "success",
        publicTokens: null,
      },
      1_000,
    );

    expect(result.session.status).toBe("failed");
    expect(result.session.failureReason).toBe("invalid_completion");
    expect(result.dispatch).toBeNull();
  });

  it("allows a verified success to replace cancellation inferred from activity", () => {
    const cancelled = {
      ...session,
      status: "cancelled" as const,
      cancellationSource: "activity" as const,
    };

    const result = transitionLinkSession(
      cancelled,
      {
        kind: "session_finished",
        linkToken: "link-token-value",
        linkSessionId: "session-123",
        status: "success",
        publicTokens: ["public-token-value"],
      },
      1_000,
    );

    expect(result.session.status).toBe("processing");
    expect(result.session.cancellationSource).toBeNull();
    expect(result.dispatch?.publicToken).toBe("public-token-value");
  });

  it("allows a later EXIT error to replace SESSION_FINISHED cancellation", () => {
    const cancelled = transitionLinkSession(
      session,
      {
        kind: "session_finished",
        linkToken: "link-token-value",
        linkSessionId: "session-123",
        status: "exited",
        publicTokens: null,
      },
      1_000,
    ).session;
    const result = transitionLinkSession(
      cancelled,
      {
        kind: "events",
        linkToken: "link-token-value",
        linkSessionId: "session-123",
        events: [{ name: "EXIT", timestampMs: 900, errorCode: "INVALID_CREDENTIALS" }],
      },
      1_100,
    );

    expect(result.session.status).toBe("failed");
    expect(result.session.failureReason).toBe("link_error");
    expect(result.dispatch).toBeNull();
  });

  it.each(["processing", "succeeded"] as const)(
    "does not change a %s session when a later EXIT error arrives",
    (status) => {
      const terminal = {
        ...session,
        status,
        plaidSessionId: "session-123",
        firstSuccessAtMs: 1_000,
      } as LinkSessionRecord;
      const result = transitionLinkSession(
        terminal,
        {
          kind: "events",
          linkToken: "link-token-value",
          linkSessionId: "session-123",
          events: [{ name: "EXIT", timestampMs: 900, errorCode: "INVALID_CREDENTIALS" }],
        },
        1_100,
      );

      expect(result.session).toEqual(terminal);
      expect(result.dispatch).toBeNull();
    },
  );

  it("uses the newest EXIT or HANDOFF timestamp even when event array order differs", () => {
    const result = transitionLinkSession(
      session,
      {
        kind: "events",
        linkToken: "link-token-value",
        linkSessionId: "session-123",
        events: [
          { name: "EXIT", timestampMs: 300, errorCode: "INVALID_CREDENTIALS" },
          { name: "HANDOFF", timestampMs: 200, errorCode: null },
        ],
      },
      1_000,
    );

    expect(result.session.status).toBe("failed");
    expect(result.session.failureReason).toBe("link_error");
  });

  it("does not act on an event with a different Plaid session id", () => {
    const bound = { ...session, plaidSessionId: "expected-session" };
    const result = transitionLinkSession(
      bound,
      {
        kind: "session_finished",
        linkToken: "link-token-value",
        linkSessionId: "other-session",
        status: "success",
        publicTokens: ["public-token-value"],
      },
      1_000,
    );

    expect(result.session).toEqual(bound);
    expect(result.dispatch).toBeNull();
  });

  it("hashes the Link token to find its session before dispatching", async () => {
    const dispatch = vi.fn(async () => "projects/p/locations/r/queues/q/tasks/t");
    const dependencies = makeDependencies({
      transition: vi.fn(async () => ({
        kind: "dispatch" as const,
        plaidSessionId: "session-123",
        publicToken: "public-token-value",
      })),
      dispatch,
    });

    const taskName = await handleVerifiedLinkEvent(
      {
        kind: "session_finished",
        linkToken: "link-token-value",
        linkSessionId: "session-123",
        status: "success",
        publicTokens: ["public-token-value"],
      },
      dependencies,
    );

    expect(dependencies.transition).toHaveBeenCalledWith(
      expect.stringMatching(/^[0-9a-f]{64}$/),
      expect.objectContaining({ linkToken: "link-token-value" }),
      1_000,
    );
    expect(dispatch).toHaveBeenCalledWith(
      "2c93d988fb7609e90b7623c2cd39cfc0be552ece4b20077e2d123f61c8e7434d",
      "session-123",
      "public-token-value",
    );
    expect(taskName).toBe("projects/p/locations/r/queues/q/tasks/t");
  });
});
