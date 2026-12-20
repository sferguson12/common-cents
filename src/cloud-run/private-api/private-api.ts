import { status as grpcStatus } from "@grpc/grpc-js";
import { HttpStatus } from "../shared/http-status.js";
import type { LinkFailureReason, StoredLinkSession } from "../shared/link-session";
import type { PrivateApiRuntime } from "./link-session-service";

export type { LinkFailureReason, StoredLinkSession } from "../shared/link-session";

export type PrivateApiRequest = {
  method: string;
  path: string;
  body: string;
};

export type PrivateApiResponse = {
  statusCode:
    | typeof HttpStatus.Ok
    | typeof HttpStatus.BadRequest
    | typeof HttpStatus.NotFound
    | typeof HttpStatus.Conflict
    | typeof HttpStatus.InternalServerError
    | typeof HttpStatus.ServiceUnavailable;
  headers: Record<string, string>;
  body: string;
};

const sessionPath = "/plaid/link-sessions";
const itemPath = "/plaid/items";
const itemAccountsPath = "/plaid/items/accounts";
const transactionBatchesPath = "/plaid/transactions/batches";
const stagedTransactionsPath = "/plaid/transactions/staged";
const acknowledgeTransactionsPath = "/plaid/transactions/acknowledge";
const balanceBatchesPath = "/plaid/balances/batches";
const acknowledgeBalanceBatchesPath = "/plaid/balances/acknowledge";
const processingLimitMs = 30 * 60 * 1000;

export async function handlePrivateApiRequest(
  request: PrivateApiRequest,
  dependencies: PrivateApiRuntime,
): Promise<PrivateApiResponse> {
  if (request.method === "GET" && request.path === balanceBatchesPath) {
    try {
      return jsonResponse(HttpStatus.Ok, await dependencies.listBalanceBatches());
    } catch {
      return jsonResponse(HttpStatus.ServiceUnavailable, { error: "service_unavailable" });
    }
  }
  if (request.method === "POST" && request.path === acknowledgeBalanceBatchesPath) {
    const batchIds = parseBalanceBatchIds(request.body);
    if (batchIds === null) return jsonResponse(HttpStatus.BadRequest, { error: "invalid_request" });
    try {
      return jsonResponse(HttpStatus.Ok, await dependencies.acknowledgeBalanceBatches(batchIds));
    } catch (error) {
      if (error instanceof Error && error.name === "BalanceAcknowledgmentIntegrityError")
        return jsonResponse(HttpStatus.Conflict, {
          error: "balance_acknowledgment_integrity_error",
        });
      if (isTemporaryStorageError(error))
        return jsonResponse(HttpStatus.ServiceUnavailable, { error: "service_unavailable" });
      return jsonResponse(HttpStatus.InternalServerError, { error: "internal_error" });
    }
  }
  if (request.method === "GET" && request.path === itemPath) {
    try {
      return jsonResponse(HttpStatus.Ok, { items: await dependencies.listItems() });
    } catch (error) {
      logFirestoreReadFailure("Item list", error);
      return jsonResponse(HttpStatus.ServiceUnavailable, { error: "service_unavailable" });
    }
  }

  if (request.method === "POST" && request.path === itemAccountsPath) {
    const itemId = parseItemAccountsRequest(request.body);
    if (itemId === null) return jsonResponse(HttpStatus.BadRequest, { error: "invalid_request" });
    try {
      const accounts = await dependencies.getItemAccounts(itemId);
      if (accounts === null) return jsonResponse(HttpStatus.NotFound, { error: "not_found" });
      return jsonResponse(HttpStatus.Ok, { accounts });
    } catch (error) {
      logFirestoreReadFailure("Item accounts", error);
      return jsonResponse(HttpStatus.ServiceUnavailable, { error: "service_unavailable" });
    }
  }

  if (request.method === "POST" && request.path === transactionBatchesPath) {
    const itemId = parseIds(request.body, ["itemId"]);
    if (itemId === null) return jsonResponse(HttpStatus.BadRequest, { error: "invalid_request" });
    try {
      const result = await dependencies.listTransactionBatches(itemId.itemId);
      if (result === null) return jsonResponse(HttpStatus.NotFound, { error: "not_found" });
      return jsonResponse(HttpStatus.Ok, result);
    } catch {
      return jsonResponse(HttpStatus.ServiceUnavailable, { error: "service_unavailable" });
    }
  }

  if (request.method === "POST" && request.path === stagedTransactionsPath) {
    const ids = parseIds(request.body, ["itemId", "batchId"]);
    if (ids === null) return jsonResponse(HttpStatus.BadRequest, { error: "invalid_request" });
    try {
      const result = await dependencies.getStagedTransactionBatch(ids.itemId, ids.batchId);
      if (result === null) return jsonResponse(HttpStatus.NotFound, { error: "not_found" });
      return jsonResponse(HttpStatus.Ok, result);
    } catch {
      return jsonResponse(HttpStatus.ServiceUnavailable, { error: "service_unavailable" });
    }
  }

  if (request.method === "POST" && request.path === acknowledgeTransactionsPath) {
    const ids = parseIds(request.body, ["itemId", "batchId"]);
    if (ids === null) return jsonResponse(HttpStatus.BadRequest, { error: "invalid_request" });
    try {
      const result = await dependencies.acknowledgeTransactionBatch(ids.itemId, ids.batchId);
      if (result === null) return jsonResponse(HttpStatus.NotFound, { error: "not_found" });
      return jsonResponse(HttpStatus.Ok, result);
    } catch {
      return jsonResponse(HttpStatus.ServiceUnavailable, { error: "service_unavailable" });
    }
  }

  if (request.method === "POST" && request.path === sessionPath) {
    try {
      const result = await dependencies.createSession();
      return jsonResponse(HttpStatus.Ok, result);
    } catch {
      return jsonResponse(HttpStatus.ServiceUnavailable, { error: "service_unavailable" });
    }
  }

  if (request.method === "GET" && request.path.startsWith(`${sessionPath}/`)) {
    const sessionRef = request.path.slice(sessionPath.length + 1);
    if (!/^[0-9a-f]{64}$/.test(sessionRef)) {
      return jsonResponse(HttpStatus.BadRequest, { error: "invalid_request" });
    }

    try {
      const session = await dependencies.getSession(sessionRef);
      if (session === null || dependencies.now() >= session.expiresAtMs) {
        return jsonResponse(HttpStatus.NotFound, { error: "not_found" });
      }
      return jsonResponse(HttpStatus.Ok, toPublicStatus(session, dependencies.now()));
    } catch {
      return jsonResponse(HttpStatus.ServiceUnavailable, { error: "service_unavailable" });
    }
  }

  if (request.method === "POST" || request.method === "GET") {
    return jsonResponse(HttpStatus.NotFound, { error: "not_found" });
  }
  return jsonResponse(HttpStatus.BadRequest, { error: "invalid_request" });
}

function isTemporaryStorageError(error: unknown): boolean {
  if (typeof error !== "object" || error === null || !("code" in error)) return false;
  const code = error.code;
  const statusCode =
    typeof code === "number"
      ? code
      : typeof code === "string"
        ? grpcStatus[code.replaceAll("-", "_").toUpperCase() as keyof typeof grpcStatus]
        : undefined;
  return (
    typeof statusCode === "number" &&
    (statusCode === grpcStatus.DEADLINE_EXCEEDED ||
      statusCode === grpcStatus.RESOURCE_EXHAUSTED ||
      statusCode === grpcStatus.ABORTED ||
      statusCode === grpcStatus.UNAVAILABLE)
  );
}

function parseBalanceBatchIds(body: string): string[] | null {
  let value: unknown;
  try {
    value = JSON.parse(body);
  } catch {
    return null;
  }
  if (value === null || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (Object.keys(record).length !== 1 || !Array.isArray(record.batchIds)) return null;
  return record.batchIds.length > 0 &&
    record.batchIds.every((id) => typeof id === "string" && id.length > 0 && !id.includes("/"))
    ? (record.batchIds as string[])
    : null;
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

function parseIds(body: string, keys: ["itemId"]): { itemId: string } | null;
function parseIds(
  body: string,
  keys: ["itemId", "batchId"],
): { itemId: string; batchId: string } | null;
function parseIds(
  body: string,
  keys: ["itemId"] | ["itemId", "batchId"],
): { itemId: string; batchId: string } | { itemId: string } | null {
  let value: unknown;
  try {
    value = JSON.parse(body);
  } catch {
    return null;
  }
  if (value === null || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (
    Object.keys(record).length !== keys.length ||
    Object.keys(record).some((key) => !keys.includes(key as never))
  )
    return null;
  if (
    typeof record.itemId !== "string" ||
    record.itemId.length === 0 ||
    record.itemId.includes("/")
  )
    return null;
  if (keys.length === 1) return { itemId: record.itemId };
  if (
    typeof record.batchId !== "string" ||
    record.batchId.length === 0 ||
    record.batchId.includes("/")
  )
    return null;
  return { itemId: record.itemId, batchId: record.batchId };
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
