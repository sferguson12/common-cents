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

export type WebhookDependencies = {
  verifyRequest: (rawBody: Uint8Array, verificationHeader: string) => Promise<boolean>;
  processLinkEvent: (event: PlaidLinkEvent) => Promise<void>;
};

export type WebhookResponse = {
  statusCode: 200 | 400 | 503;
  headers: Record<string, string>;
  body: string;
};

export async function handlePlaidWebhookRequest(
  request: { rawBody: Uint8Array; verificationHeader: string },
  dependencies: WebhookDependencies,
): Promise<WebhookResponse> {
  let verified: boolean;
  try {
    verified = await dependencies.verifyRequest(request.rawBody, request.verificationHeader);
  } catch {
    return webhookResponse(503, "Webhook verification is temporarily unavailable.");
  }
  if (!verified) return webhookResponse(400, "Invalid webhook.");

  let body: unknown;
  try {
    body = JSON.parse(new TextDecoder().decode(request.rawBody));
  } catch {
    return webhookResponse(400, "Invalid webhook.");
  }

  const event = parseLinkEvent(body);
  if (event === "invalid") return webhookResponse(400, "Invalid webhook.");
  if (event === null) return webhookResponse(200, "Accepted.");

  try {
    await dependencies.processLinkEvent(event);
    return webhookResponse(200, "Accepted.");
  } catch {
    return webhookResponse(503, "Webhook processing is temporarily unavailable.");
  }
}

function parseLinkEvent(body: unknown): PlaidLinkEvent | null | "invalid" {
  if (body === null || typeof body !== "object" || Array.isArray(body)) return "invalid";
  const values = body as Record<string, unknown>;
  if (values.webhook_type !== "LINK") return null;
  if (typeof values.webhook_code !== "string") return "invalid";
  if (values.webhook_code !== "SESSION_FINISHED" && values.webhook_code !== "EVENTS") return null;
  if (
    typeof values.link_token !== "string" ||
    values.link_token.length === 0 ||
    typeof values.link_session_id !== "string" ||
    values.link_session_id.length === 0
  ) {
    return "invalid";
  }

  if (values.webhook_code === "SESSION_FINISHED") {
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
      linkToken: values.link_token,
      linkSessionId: values.link_session_id,
      status: values.status,
      publicTokens: token,
    };
  }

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
    linkToken: values.link_token,
    linkSessionId: values.link_session_id,
    events,
  };
}

function webhookResponse(statusCode: WebhookResponse["statusCode"], body: string): WebhookResponse {
  return {
    statusCode,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
    body,
  };
}
