import type { LinkFailureReason, StoredLinkSession } from "../shared/link-session";
import type { PrivateApiRuntime } from "./link-session-service";

export type { LinkFailureReason, StoredLinkSession } from "../shared/link-session";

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
const itemPath = "/plaid/items";
const itemAccountsPath = "/plaid/items/accounts";
const processingLimitMs = 30 * 60 * 1000;

export async function handlePrivateApiRequest(
  request: PrivateApiRequest,
  dependencies: PrivateApiRuntime,
): Promise<PrivateApiResponse> {
  if (request.method === "GET" && request.path === itemPath) {
    try {
      return jsonResponse(200, { items: await dependencies.listItems() });
    } catch (error) {
      logFirestoreReadFailure("Item list", error);
      return jsonResponse(503, { error: "service_unavailable" });
    }
  }

  if (request.method === "POST" && request.path === itemAccountsPath) {
    const itemId = parseItemAccountsRequest(request.body);
    if (itemId === null) return jsonResponse(400, { error: "invalid_request" });
    try {
      const accounts = await dependencies.getItemAccounts(itemId);
      if (accounts === null) return jsonResponse(404, { error: "not_found" });
      return jsonResponse(200, { accounts });
    } catch (error) {
      logFirestoreReadFailure("Item accounts", error);
      return jsonResponse(503, { error: "service_unavailable" });
    }
  }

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

function parseItemAccountsRequest(body: string): string | null {
  let value: unknown;
  try {
    value = JSON.parse(body);
  } catch {
    return null;
  }
  if (value === null || typeof value !== "object" || Array.isArray(value)) return null;
  const itemId = (value as Record<string, unknown>).itemId;
  return typeof itemId === "string" && itemId.length > 0 && !itemId.includes("/") ? itemId : null;
}

function logFirestoreReadFailure(operation: string, error: unknown): void {
  const code = (error as { code?: number | string }).code;
  console.error(`Firestore ${operation} read failed (code ${code ?? "unknown"}).`);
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
