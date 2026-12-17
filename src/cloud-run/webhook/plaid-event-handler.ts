import { createHash } from "node:crypto";
import type { LinkSessionRecord } from "../shared/link-session";
import type { PlaidLinkEvent } from "./webhook";
export type { LinkSessionRecord } from "../shared/link-session";

export type LinkEventTransition = {
  session: LinkSessionRecord;
  dispatch: { plaidSessionId: string; publicToken: string } | null;
};

export type PlaidLinkEventDependencies = {
  transition: (
    sessionRef: string,
    event: PlaidLinkEvent,
    now: number,
  ) => Promise<
    { kind: "done" } | { kind: "dispatch"; plaidSessionId: string; publicToken: string }
  >;
  dispatch: (sessionRef: string, plaidSessionId: string, publicToken: string) => Promise<string>;
  now: () => number;
};

export function transitionLinkSession(
  original: LinkSessionRecord,
  event: PlaidLinkEvent,
  now: number,
): LinkEventTransition {
  if (now >= original.expiresAtMs) return { session: original, dispatch: null };
  if (original.plaidSessionId !== null && original.plaidSessionId !== event.linkSessionId) {
    return { session: original, dispatch: null };
  }

  const session =
    original.plaidSessionId === null
      ? { ...original, plaidSessionId: event.linkSessionId }
      : original;

  if (event.kind === "session_finished") {
    if (event.status === "success") return onSuccessfulCompletion(session, event, now);
    return onSessionExit(session);
  }
  return onActivityEvents(session, event);
}

export async function handleVerifiedLinkEvent(
  event: PlaidLinkEvent,
  dependencies: PlaidLinkEventDependencies,
): Promise<string | null> {
  const sessionRef = createHash("sha256").update(event.linkToken).digest("hex");
  const transition = await dependencies.transition(sessionRef, event, dependencies.now());
  let taskName: string | null = null;
  if (transition.kind === "dispatch") {
    taskName = await dependencies.dispatch(
      sessionRef,
      transition.plaidSessionId,
      transition.publicToken,
    );
  }
  return taskName;
}

function onSuccessfulCompletion(
  session: LinkSessionRecord,
  event: Extract<PlaidLinkEvent, { kind: "session_finished" }>,
  now: number,
): LinkEventTransition {
  const canStart =
    session.status === "waiting_for_link" ||
    (session.status === "cancelled" && session.cancellationSource === "activity");
  if (canStart) {
    if (event.publicTokens === null) {
      return {
        session: {
          ...session,
          status: "failed",
          firstSuccessAtMs: null,
          failureReason: "invalid_completion",
          cancellationSource: null,
        },
        dispatch: null,
      };
    }
    return {
      session: {
        ...session,
        status: "processing",
        firstSuccessAtMs: now,
        failureReason: null,
        cancellationSource: null,
      },
      dispatch: { plaidSessionId: event.linkSessionId, publicToken: event.publicTokens[0] },
    };
  }

  if (
    session.status === "processing" &&
    event.publicTokens !== null &&
    session.plaidSessionId === event.linkSessionId
  ) {
    return {
      session,
      dispatch: { plaidSessionId: event.linkSessionId, publicToken: event.publicTokens[0] },
    };
  }
  return { session, dispatch: null };
}

function onSessionExit(session: LinkSessionRecord): LinkEventTransition {
  if (session.status === "waiting_for_link") {
    return {
      session: {
        ...session,
        status: "cancelled",
        cancellationSource: "session_finished",
      },
      dispatch: null,
    };
  }
  if (session.status === "cancelled" && session.cancellationSource === "activity") {
    return {
      session: { ...session, cancellationSource: "session_finished" },
      dispatch: null,
    };
  }
  return { session, dispatch: null };
}

function onActivityEvents(
  session: LinkSessionRecord,
  event: Extract<PlaidLinkEvent, { kind: "events" }>,
): LinkEventTransition {
  const sessionFinishedCancellation =
    session.status === "cancelled" && session.cancellationSource === "session_finished";
  if (
    session.status !== "waiting_for_link" &&
    !(session.status === "cancelled" && session.cancellationSource === "activity") &&
    !sessionFinishedCancellation
  ) {
    return { session, dispatch: null };
  }

  const latest = event.events.reduce<(typeof event.events)[number] | null>((current, item) => {
    if (item.timestampMs === null) return current;
    if (
      current === null ||
      current.timestampMs === null ||
      item.timestampMs > current.timestampMs
    ) {
      return item;
    }
    return current;
  }, null);
  if (!latest) return { session, dispatch: null };
  if (sessionFinishedCancellation && (latest.name !== "EXIT" || latest.errorCode === null)) {
    return { session, dispatch: null };
  }
  if (latest.name === "HANDOFF") {
    return {
      session:
        session.status === "cancelled"
          ? { ...session, status: "waiting_for_link", cancellationSource: null }
          : session,
      dispatch: null,
    };
  }
  if (latest.errorCode !== null) {
    return {
      session: {
        ...session,
        status: "failed",
        firstSuccessAtMs: null,
        failureReason: "link_error",
        cancellationSource: null,
      },
      dispatch: null,
    };
  }
  return {
    session: { ...session, status: "cancelled", cancellationSource: "activity" },
    dispatch: null,
  };
}
