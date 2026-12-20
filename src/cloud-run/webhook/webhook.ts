import { Timestamp } from "@google-cloud/firestore";
import { HttpStatus } from "../shared/http-status.js";

export type PlaidLinkEvent =
  | {
      kind: "session_finished";
      linkToken: string;
      linkSessionId: string;
      status: "success" | "exited";
      publicTokens: [string] | null;
    }
  | {
      kind: "events";
      linkToken: string;
      linkSessionId: string;
      events: Array<{ name: string; timestampMs: number | null; errorCode: string | null }>;
    };

export type PlaidTransactionSyncEvent = {
  itemId: string;
};

export type WebhookDependencies = {
  verifyRequest: (rawBody: Uint8Array, verificationHeader: string) => Promise<boolean>;
  processLinkEvent: (event: PlaidLinkEvent) => Promise<string | null>;
  enqueueTransactionSync: (itemId: string) => Promise<string | null>;
  recordEvent: (record: WebhookEventRecord) => Promise<void>;
  now: () => number;
};

export type WebhookEventRecord = {
  webhookType: string | null;
  webhookCode: string | null;
  itemId: string | null;
  linkSessionId: string | null;
  status: "received" | "queued";
  receivedAt: Timestamp;
  expiresAt: Timestamp;
  taskName: string | null;
};

export type WebhookResponse = {
  statusCode:
    | typeof HttpStatus.Ok
    | typeof HttpStatus.BadRequest
    | typeof HttpStatus.ServiceUnavailable;
  headers: Record<string, string>;
  body: string;
};

export async function handlePlaidWebhookRequest(
  request: { rawBody: Uint8Array; verificationHeader: string },
  dependencies: WebhookDependencies,
): Promise<WebhookResponse> {
  const receivedAtMs = dependencies.now();
  let verified: boolean;
  try {
    verified = await dependencies.verifyRequest(request.rawBody, request.verificationHeader);
  } catch {
    return webhookResponse(
      HttpStatus.ServiceUnavailable,
      "Webhook verification is temporarily unavailable.",
    );
  }
  if (!verified) return webhookResponse(HttpStatus.BadRequest, "Invalid webhook.");

  let body: unknown;
  try {
    body = JSON.parse(new TextDecoder().decode(request.rawBody));
  } catch {
    return recordAndRespond(
      null,
      HttpStatus.BadRequest,
      receivedAtMs,
      dependencies,
      "Invalid webhook.",
    );
  }

  const event = parsePlaidEvent(body);
  if (event === "invalid")
    return recordAndRespond(
      body,
      HttpStatus.BadRequest,
      receivedAtMs,
      dependencies,
      "Invalid webhook.",
    );
  if (event === null)
    return recordAndRespond(body, HttpStatus.Ok, receivedAtMs, dependencies, "Accepted.");

  let taskName: string | null = null;
  try {
    if (event.kind === "transaction_sync") {
      taskName = await dependencies.enqueueTransactionSync(event.itemId);
    } else {
      taskName = await dependencies.processLinkEvent(event);
    }
  } catch {
    return recordAndRespond(
      body,
      HttpStatus.ServiceUnavailable,
      receivedAtMs,
      dependencies,
      "Webhook processing is temporarily unavailable.",
    );
  }
  return recordAndRespond(body, HttpStatus.Ok, receivedAtMs, dependencies, "Accepted.", taskName);
}

async function recordAndRespond(
  bodyValue: unknown,
  responseStatus: WebhookResponse["statusCode"],
  receivedAtMs: number,
  dependencies: WebhookDependencies,
  body: string,
  taskName: string | null = null,
): Promise<WebhookResponse> {
  const receivedAt = Timestamp.fromMillis(receivedAtMs);
  const metadata = extractDiagnosticMetadata(bodyValue);
  const record: WebhookEventRecord = {
    ...metadata,
    status: taskName === null ? "received" : "queued",
    receivedAt,
    expiresAt: Timestamp.fromMillis(receivedAtMs + 72 * 60 * 60 * 1000),
    taskName,
  };
  try {
    await dependencies.recordEvent(record);
  } catch {
    console.error("Webhook debug record write failed.");
  }
  return webhookResponse(responseStatus, body);
}

function extractDiagnosticMetadata(
  body: unknown,
): Pick<WebhookEventRecord, "webhookType" | "webhookCode" | "itemId" | "linkSessionId"> {
  if (body === null || typeof body !== "object" || Array.isArray(body)) {
    return { webhookType: null, webhookCode: null, itemId: null, linkSessionId: null };
  }
  const values = body as Record<string, unknown>;
  return {
    webhookType: matchingString(values.webhook_type, /^[A-Z_]{1,64}$/),
    webhookCode: matchingString(values.webhook_code, /^[A-Z_]{1,96}$/),
    itemId: matchingString(values.item_id, /^[A-Za-z0-9_-]{1,128}$/),
    linkSessionId: matchingString(values.link_session_id, /^[A-Za-z0-9-]{1,128}$/),
  };
}

function matchingString(value: unknown, pattern: RegExp): string | null {
  return typeof value === "string" && pattern.test(value) ? value : null;
}

type PlaidEvent = PlaidLinkEvent | ({ kind: "transaction_sync" } & PlaidTransactionSyncEvent);

function parsePlaidEvent(body: unknown): PlaidEvent | null | "invalid" {
  if (body === null || typeof body !== "object" || Array.isArray(body)) return "invalid";
  const values = body as Record<string, unknown>;
  if (typeof values.webhook_type !== "string") return "invalid";

  switch (values.webhook_type) {
    case "LINK":
      return parseLinkEvent(values);
    case "TRANSACTIONS":
      return parseTransactionEvent(values);
    default:
      return null;
  }
}

function parseTransactionEvent(values: Record<string, unknown>): PlaidEvent | null | "invalid" {
  switch (values.webhook_code) {
    case "SYNC_UPDATES_AVAILABLE":
      if (typeof values.item_id !== "string" || values.item_id.length === 0) return "invalid";
      return { kind: "transaction_sync", itemId: values.item_id };
    default:
      return null;
  }
}

function parseLinkEvent(values: Record<string, unknown>): PlaidEvent | null | "invalid" {
  if (typeof values.webhook_code !== "string") return "invalid";
  switch (values.webhook_code) {
    case "SESSION_FINISHED":
      return parseSessionFinishedEvent(values);
    case "EVENTS":
      return parseLinkEventsEvent(values);
    default:
      return null;
  }
}

function parseSessionFinishedEvent(values: Record<string, unknown>): PlaidEvent | "invalid" {
  const link = parseLinkIdentity(values);
  if (link === null) return "invalid";
  if (values.status !== "success" && values.status !== "exited") return "invalid";
  const publicTokens = values.public_tokens;
  const token =
    Array.isArray(publicTokens) &&
    publicTokens.length === 1 &&
    typeof publicTokens[0] === "string" &&
    publicTokens[0].length > 0
      ? ([publicTokens[0]] as [string])
      : null;
  return {
    kind: "session_finished",
    ...link,
    status: values.status,
    publicTokens: token,
  };
}

function parseLinkEventsEvent(values: Record<string, unknown>): PlaidEvent | "invalid" {
  const link = parseLinkIdentity(values);
  if (link === null) return "invalid";
  if (!Array.isArray(values.events)) return "invalid";
  const events: Array<{ name: string; timestampMs: number | null; errorCode: string | null }> = [];
  for (const value of values.events) {
    if (value === null || typeof value !== "object" || Array.isArray(value)) continue;
    const activity = value as Record<string, unknown>;
    if (
      typeof activity.event_name !== "string" ||
      (activity.event_name !== "EXIT" && activity.event_name !== "HANDOFF")
    ) {
      continue;
    }
    const metadata = activity.event_metadata;
    const metadataObject =
      metadata !== null && typeof metadata === "object" && !Array.isArray(metadata)
        ? (metadata as Record<string, unknown>)
        : null;
    const timestampMs =
      typeof activity.timestamp === "string" ? Date.parse(activity.timestamp) : Number.NaN;
    events.push({
      name: activity.event_name,
      timestampMs: Number.isFinite(timestampMs) ? timestampMs : null,
      errorCode: typeof metadataObject?.error_code === "string" ? metadataObject.error_code : null,
    });
  }
  return {
    kind: "events",
    ...link,
    events,
  };
}

function parseLinkIdentity(
  values: Record<string, unknown>,
): { linkToken: string; linkSessionId: string } | null {
  if (
    typeof values.link_token !== "string" ||
    values.link_token.length === 0 ||
    typeof values.link_session_id !== "string" ||
    values.link_session_id.length === 0
  )
    return null;
  return { linkToken: values.link_token, linkSessionId: values.link_session_id };
}

function webhookResponse(statusCode: WebhookResponse["statusCode"], body: string): WebhookResponse {
  return {
    statusCode,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
    body,
  };
}
