import type { PlaidAccountSnapshot } from "../shared/plaid-client";
import type { LinkFailureReason, LinkTaskSession } from "../shared/link-session";
import { PlaidExchangeRejectedError } from "../shared/plaid-errors";
import { HttpStatus } from "../shared/http-status.js";

export type LinkTaskPayload = { sessionRef: string; temporarySecretName: string };

export type LinkCompletionDependencies = {
  projectId: string;
  linkSecretPrefix: string;
  getSession: (sessionRef: string) => Promise<LinkTaskSession | null>;
  readItemAccessToken: (itemId: string) => Promise<string | null>;
  readTemporaryToken: (secretName: string) => Promise<string>;
  exchangePublicToken: (publicToken: string) => Promise<{ itemId: string; accessToken: string }>;
  getAccountSnapshot: (accessToken: string) => Promise<PlaidAccountSnapshot>;
  itemSecretResourceName: (itemId: string) => string;
  getItemRecordSecretName: (itemId: string) => Promise<string | null>;
  checkpointItemId: (sessionRef: string, itemId: string) => Promise<void>;
  writeItemAccessToken: (itemId: string, accessToken: string) => Promise<void>;
  saveItemAndAccounts: (snapshot: PlaidAccountSnapshot, linkSessionId: string) => Promise<void>;
  enqueueInitialTransactionSync: (itemId: string, taskUrl: string) => Promise<void>;
  completeSession: (sessionRef: string, itemId: string) => Promise<"completed" | "conflict">;
  markFailure: (sessionRef: string, reason: LinkFailureReason) => Promise<void>;
  deleteTemporarySecret: (secretName: string) => Promise<void>;
  now: () => number;
};

export type LinkCompletionResponse = {
  statusCode:
    | typeof HttpStatus.NoContent
    | typeof HttpStatus.BadRequest
    | typeof HttpStatus.ServiceUnavailable;
  body: string;
};

export type LinkTaskRequest = { body: LinkTaskPayload; retryCount: number };

export function parseLinkTaskPayload(value: unknown): LinkTaskPayload | null {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return null;
  const body = value as Record<string, unknown>;
  if (
    Object.keys(body).length !== 2 ||
    typeof body.sessionRef !== "string" ||
    !/^[0-9a-f]{64}$/.test(body.sessionRef) ||
    typeof body.temporarySecretName !== "string" ||
    body.temporarySecretName.length === 0
  ) {
    return null;
  }
  return { sessionRef: body.sessionRef, temporarySecretName: body.temporarySecretName };
}

export async function handleLinkCompletionTask(
  request: LinkTaskRequest,
  dependencies: LinkCompletionDependencies,
  transactionSyncTaskUrl: string,
): Promise<LinkCompletionResponse> {
  if (!Number.isInteger(request.retryCount) || request.retryCount < 0) {
    return response(HttpStatus.BadRequest, "Invalid task.");
  }

  let session: LinkTaskSession | null;
  try {
    session = await dependencies.getSession(request.body.sessionRef);
  } catch {
    return retryOrFail(request.body.sessionRef, request.retryCount, dependencies);
  }

  if (session === null || session.plaidSessionId === null)
    return response(HttpStatus.NoContent, "");
  const expectedTemporarySecret = temporarySecretName(
    dependencies.projectId,
    dependencies.linkSecretPrefix,
    session.plaidSessionId,
  );
  if (request.body.temporarySecretName !== expectedTemporarySecret) {
    return response(HttpStatus.BadRequest, "Invalid task.");
  }
  if (dependencies.now() >= session.expiresAtMs) return response(HttpStatus.NoContent, "");

  if (session.status === "succeeded") {
    return cleanupTemporarySecret(request.body.temporarySecretName, dependencies);
  }
  if (session.status !== "processing") return response(HttpStatus.NoContent, "");

  try {
    let itemId: string;
    let accessToken: string;
    if (session.itemId !== null) {
      itemId = session.itemId;
      if (!(await itemRecordIsCompatible(itemId, dependencies))) {
        await dependencies.markFailure(request.body.sessionRef, "processing_failed");
        return response(HttpStatus.NoContent, "");
      }
      try {
        const storedAccessToken = await dependencies.readItemAccessToken(itemId);
        if (storedAccessToken === null) {
          return response(HttpStatus.ServiceUnavailable, "Processing is temporarily unavailable.");
        }
        accessToken = storedAccessToken;
      } catch {
        return response(HttpStatus.ServiceUnavailable, "Processing is temporarily unavailable.");
      }
    } else {
      let publicToken: string;
      try {
        publicToken = await dependencies.readTemporaryToken(request.body.temporarySecretName);
      } catch {
        return response(HttpStatus.ServiceUnavailable, "Processing is temporarily unavailable.");
      }
      const exchanged = await dependencies.exchangePublicToken(publicToken);
      itemId = exchanged.itemId;
      accessToken = exchanged.accessToken;
      if (!(await itemRecordIsCompatible(itemId, dependencies))) {
        await dependencies.markFailure(request.body.sessionRef, "processing_failed");
        return response(HttpStatus.NoContent, "");
      }
      await dependencies.checkpointItemId(request.body.sessionRef, itemId);
      try {
        await dependencies.writeItemAccessToken(itemId, exchanged.accessToken);
      } catch {
        return response(HttpStatus.ServiceUnavailable, "Processing is temporarily unavailable.");
      }
    }
    const snapshot = await dependencies.getAccountSnapshot(accessToken);
    if (snapshot.itemId !== itemId) {
      return await retryOrFail(request.body.sessionRef, request.retryCount, dependencies);
    }

    await dependencies.saveItemAndAccounts(snapshot, session.plaidSessionId);
    await dependencies.enqueueInitialTransactionSync(itemId, transactionSyncTaskUrl);
    const completion = await dependencies.completeSession(request.body.sessionRef, itemId);
    if (completion === "conflict") {
      await dependencies.markFailure(request.body.sessionRef, "processing_failed");
      return response(HttpStatus.NoContent, "");
    }
    return cleanupTemporarySecret(request.body.temporarySecretName, dependencies);
  } catch (error) {
    if (error instanceof PlaidExchangeRejectedError) {
      return recordFailure(request.body.sessionRef, "exchange_failed", dependencies);
    }
    return retryOrFail(request.body.sessionRef, request.retryCount, dependencies);
  }
}

async function itemRecordIsCompatible(
  itemId: string,
  dependencies: LinkCompletionDependencies,
): Promise<boolean> {
  const existingSecretName = await dependencies.getItemRecordSecretName(itemId);
  return (
    existingSecretName === null ||
    existingSecretName === dependencies.itemSecretResourceName(itemId)
  );
}

function temporarySecretName(projectId: string, prefix: string, plaidSessionId: string): string {
  return `projects/${projectId}/secrets/${prefix}${plaidSessionId}`;
}

async function cleanupTemporarySecret(
  secretName: string,
  dependencies: LinkCompletionDependencies,
): Promise<LinkCompletionResponse> {
  try {
    await dependencies.deleteTemporarySecret(secretName);
    return response(HttpStatus.NoContent, "");
  } catch {
    return response(HttpStatus.ServiceUnavailable, "Temporary cleanup is unavailable.");
  }
}

async function retryOrFail(
  sessionRef: string,
  retryCount: number,
  dependencies: LinkCompletionDependencies,
): Promise<LinkCompletionResponse> {
  if (retryCount < 2)
    return response(HttpStatus.ServiceUnavailable, "Processing is temporarily unavailable.");
  return recordFailure(sessionRef, "processing_failed", dependencies);
}

async function recordFailure(
  sessionRef: string,
  reason: LinkFailureReason,
  dependencies: LinkCompletionDependencies,
): Promise<LinkCompletionResponse> {
  try {
    await dependencies.markFailure(sessionRef, reason);
    return response(HttpStatus.NoContent, "");
  } catch {
    return response(HttpStatus.ServiceUnavailable, "Processing is temporarily unavailable.");
  }
}

function response(
  statusCode: LinkCompletionResponse["statusCode"],
  body: string,
): LinkCompletionResponse {
  return { statusCode, body };
}
