import { createHash } from "node:crypto";
import type { HostedLinkToken } from "../shared/plaid-client";
import type { StoredLinkSession } from "../shared/link-session";
import type { HistoryStatus, StagedChange, SyncError } from "../shared/transaction-batches";

export type PrivateApiRuntime = {
  createSession: () => Promise<{ hostedLinkUrl: string; sessionRef: string }>;
  getSession: (sessionRef: string) => Promise<StoredLinkSession | null>;
  listItems: () => Promise<PrivateApiItem[]>;
  getItemAccounts: (itemId: string) => Promise<PrivateApiItemAccount[] | null>;
  listTransactionBatches: (itemId: string) => Promise<{
    historyStatus: HistoryStatus;
    syncError: SyncError;
    batches: Array<{ batchId: string; accountId: string; syncedAt: string; expiresAt: string }>;
  } | null>;
  getStagedTransactionBatch: (
    itemId: string,
    batchId: string,
  ) => Promise<{ batchId: string; accountId: string; changes: StagedChange[] } | null>;
  acknowledgeTransactionBatch: (
    itemId: string,
    batchId: string,
  ) => Promise<{ status: "imported"; importedAt: string; expiresAt: string } | null>;
  listBalanceBatches: () => Promise<{
    batches: Array<{
      batchId: string;
      itemId: string;
      accountId: string;
      syncedAt: string;
      balance: number;
      isoCurrencyCode: string | null;
      unofficialCurrencyCode: string | null;
    }>;
  }>;
  acknowledgeBalanceBatches: (batchIds: string[]) => Promise<{ status: "imported" }>;
  now: () => number;
};

export type PrivateApiItem = {
  itemId: string;
  institutionName: string | null;
};

export type PrivateApiItemAccount = {
  accountId: string;
  name: string;
  officialName: string | null;
  mask: string | null;
  type: string;
  subtype: string | null;
};

export type NewPrivateApiLinkSession = {
  sessionRef: string;
  createdAtMs: number;
  plaidExpiresAtMs: number;
  expiresAtMs: number;
};

export type PrivateApiLinkSessionStore = {
  create: (session: NewPrivateApiLinkSession) => Promise<void>;
  get: PrivateApiRuntime["getSession"];
};

export type PrivateApiItemStore = {
  listItems: PrivateApiRuntime["listItems"];
  getItemAccounts: PrivateApiRuntime["getItemAccounts"];
  listTransactionBatches: PrivateApiRuntime["listTransactionBatches"];
  getStagedTransactionBatch: PrivateApiRuntime["getStagedTransactionBatch"];
  acknowledgeTransactionBatch: PrivateApiRuntime["acknowledgeTransactionBatch"];
  listBalanceBatches: PrivateApiRuntime["listBalanceBatches"];
  acknowledgeBalanceBatches: PrivateApiRuntime["acknowledgeBalanceBatches"];
};

export type PrivateApiRuntimeOptions = {
  sessions: PrivateApiLinkSessionStore;
  items: PrivateApiItemStore;
  createHostedLinkToken: (webhookUrl: string) => Promise<HostedLinkToken>;
  webhookUrl: string;
  now: () => number;
};

export function createPrivateApiRuntime(options: PrivateApiRuntimeOptions): PrivateApiRuntime {
  return {
    createSession: async () => {
      const link = await options.createHostedLinkToken(options.webhookUrl);
      const sessionRef = createHash("sha256").update(link.linkToken).digest("hex");
      const createdAtMs = options.now();
      await options.sessions.create({
        sessionRef,
        createdAtMs,
        plaidExpiresAtMs: link.expiresAtMs,
        expiresAtMs: link.expiresAtMs + 24 * 60 * 60 * 1000,
      });
      return { hostedLinkUrl: link.hostedLinkUrl, sessionRef };
    },
    getSession: options.sessions.get,
    listItems: options.items.listItems,
    getItemAccounts: options.items.getItemAccounts,
    listTransactionBatches: options.items.listTransactionBatches,
    getStagedTransactionBatch: options.items.getStagedTransactionBatch,
    acknowledgeTransactionBatch: options.items.acknowledgeTransactionBatch,
    listBalanceBatches: options.items.listBalanceBatches,
    acknowledgeBalanceBatches: options.items.acknowledgeBalanceBatches,
    now: options.now,
  };
}
