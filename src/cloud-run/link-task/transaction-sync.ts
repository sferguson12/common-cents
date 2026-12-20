import type { SyncedBalance } from "../shared/transaction-batches";
import { HttpStatus } from "../shared/http-status.js";

export type PostedTransaction = {
  accountId: string;
  pending: boolean;
  transactionId: string;
  postedDate: string;
  amount: number;
  isoCurrencyCode: string | null;
  unofficialCurrencyCode: string | null;
  name: string;
  merchantName: string | null;
  originalDescription: string | null;
  checkNumber: string | null;
};
export type TransactionSyncDependencies = {
  loadItem: (
    itemId: string,
  ) => Promise<{ accessToken: string; cursor: string | null; available: boolean } | null>;
  fetchPage: (
    accessToken: string,
    cursor: string | null,
  ) => Promise<{
    added: PostedTransaction[];
    modified: PostedTransaction[];
    nextCursor: string;
    hasMore: boolean;
    historyStatus: "loading" | "complete" | "unknown";
    balances: SyncedBalance[];
  }>;
  stageAndAdvance: (
    itemId: string,
    fromCursor: string | null,
    nextCursor: string,
    historyStatus: "loading" | "complete" | "unknown",
    accountChanges: Array<{
      accountId: string;
      changes: Array<{ kind: "added" | "modified"; transaction: PostedTransaction }>;
    }>,
    balances: SyncedBalance[],
    syncedAt: Date,
  ) => Promise<void>;
  recordSyncError: (
    itemId: string,
    syncError: "retryable" | "item_login_required",
  ) => Promise<void>;
};

export type TransactionSyncResponse = {
  statusCode:
    | typeof HttpStatus.NoContent
    | typeof HttpStatus.BadRequest
    | typeof HttpStatus.ServiceUnavailable;
  body: string;
};

export function parseTransactionSyncTaskPayload(value: unknown): { itemId: string } | null {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return null;
  const body = value as Record<string, unknown>;
  if (
    Object.keys(body).length !== 1 ||
    typeof body.itemId !== "string" ||
    !body.itemId ||
    body.itemId.includes("/")
  )
    return null;
  return { itemId: body.itemId };
}

export async function handleTransactionSyncTask(
  payload: { itemId: string },
  dependencies: TransactionSyncDependencies,
): Promise<TransactionSyncResponse> {
  if (payload.itemId.length === 0 || payload.itemId.includes("/"))
    return response(HttpStatus.BadRequest, "Invalid task.");
  try {
    const item = await dependencies.loadItem(payload.itemId);
    if (item === null || !item.available) return response(HttpStatus.NoContent, "");
    const fromCursor = item.cursor;
    let cursor = fromCursor;
    const grouped = new Map<
      string,
      Array<{ kind: "added" | "modified"; transaction: PostedTransaction }>
    >();
    let historyStatus: "loading" | "complete" | "unknown" = "unknown";
    const balances: SyncedBalance[] = [];
    const previousBalances = new Map<string, SyncedBalance>();
    while (true) {
      const page = await dependencies.fetchPage(item.accessToken, cursor);
      historyStatus = page.historyStatus;
      for (const balance of page.balances) {
        if (balance.currentBalance === null && balance.availableBalance === null) continue;
        const previous = previousBalances.get(balance.accountId);
        if (
          previous?.accountId === balance.accountId &&
          previous.currentBalance === balance.currentBalance &&
          previous.availableBalance === balance.availableBalance &&
          previous.isoCurrencyCode === balance.isoCurrencyCode &&
          previous.unofficialCurrencyCode === balance.unofficialCurrencyCode
        )
          continue;
        balances.push(balance);
        previousBalances.set(balance.accountId, balance);
      }
      for (const [kind, transactions] of [
        ["added", page.added],
        ["modified", page.modified],
      ] as const) {
        for (const transaction of transactions) {
          if (transaction.pending) continue;
          const changes = grouped.get(transaction.accountId) ?? [];
          changes.push({ kind, transaction });
          grouped.set(transaction.accountId, changes);
        }
      }
      cursor = page.nextCursor || cursor;
      if (!page.hasMore) break;
    }
    const accountChanges = [...grouped.entries()].map(([accountId, changes]) => ({
      accountId,
      changes,
    }));
    await dependencies.stageAndAdvance(
      payload.itemId,
      fromCursor,
      cursor ?? "",
      historyStatus,
      accountChanges,
      balances,
      new Date(),
    );
    return response(HttpStatus.NoContent, "");
  } catch (error) {
    if (isItemLoginRequired(error)) {
      try {
        await dependencies.recordSyncError(payload.itemId, "item_login_required");
        return response(HttpStatus.NoContent, "");
      } catch {
        return response(
          HttpStatus.ServiceUnavailable,
          "Transaction sync is temporarily unavailable.",
        );
      }
    }
    try {
      await dependencies.recordSyncError(payload.itemId, "retryable");
    } catch {
      // The queue retry is still required when recording the status also fails.
    }
    return response(HttpStatus.ServiceUnavailable, "Transaction sync is temporarily unavailable.");
  }
}

function isItemLoginRequired(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  if ("plaidErrorCode" in error && error.plaidErrorCode === "ITEM_LOGIN_REQUIRED") return true;
  if (!("body" in error) || error.body === null || typeof error.body !== "object") return false;
  return "error_code" in error.body && error.body.error_code === "ITEM_LOGIN_REQUIRED";
}

function response(
  statusCode: TransactionSyncResponse["statusCode"],
  body: string,
): TransactionSyncResponse {
  return { statusCode, body };
}
