import type { LinkFailureReason, StoredLinkSession } from "../shared/link-session";

export type { LinkFailureReason, StoredLinkSession } from "../shared/link-session";

export type PrivateApiDependencies = {
  createSession: () => Promise<{ hostedLinkUrl: string; sessionRef: string }>;
  getSession: (sessionRef: string) => Promise<StoredLinkSession | null>;
  now: () => number;
};

export type PrivateApiRequest = {
  method: string;
  path: string;
  body: string;
};

export type PrivateApiResponse = {
  statusCode: 200 | 400 | 404 | 503;
  headers: Record<string, string>;
  body: string;
};

const sessionPath = "/plaid/link-sessions";
const processingLimitMs = 30 * 60 * 1000;

export async function handlePrivateApiRequest(
  request: PrivateApiRequest,
  dependencies: PrivateApiDependencies,
): Promise<PrivateApiResponse> {
  if (request.method === "POST" && request.path === sessionPath) {
    try {
      const result = await dependencies.createSession();
      return jsonResponse(200, result);
    } catch {
      return jsonResponse(503, { error: "service_unavailable" });
    }
  }

  if (request.method === "GET" && request.path.startsWith(`${sessionPath}/`)) {
    const sessionRef = request.path.slice(sessionPath.length + 1);
    if (!/^[0-9a-f]{64}$/.test(sessionRef)) {
      return jsonResponse(400, { error: "invalid_request" });
    }

    try {
      const session = await dependencies.getSession(sessionRef);
      if (session === null || dependencies.now() >= session.expiresAtMs) {
        return jsonResponse(404, { error: "not_found" });
      }
      return jsonResponse(200, toPublicStatus(session, dependencies.now()));
    } catch {
      return jsonResponse(503, { error: "service_unavailable" });
    }
  }

  if (request.method === "POST" || request.method === "GET") {
    return jsonResponse(404, { error: "not_found" });
  }
  return jsonResponse(400, { error: "invalid_request" });
}

function toPublicStatus(
  session: StoredLinkSession,
  now: number,
): { status: string } | { status: "failed"; reason: LinkFailureReason } {
  if (session.status === "waiting_for_link" && now >= session.plaidExpiresAtMs) {
    return { status: "unconfirmed" };
  }
  if (session.status === "processing" && now - session.firstSuccessAtMs >= processingLimitMs) {
    return { status: "unconfirmed" };
  }
  if (session.status === "failed") {
    return { status: "failed", reason: session.failureReason };
  }
  return { status: session.status };
}

function jsonResponse(
  statusCode: PrivateApiResponse["statusCode"],
  value: object,
): PrivateApiResponse {
  return {
    statusCode,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
    body: JSON.stringify(value),
  };
}
