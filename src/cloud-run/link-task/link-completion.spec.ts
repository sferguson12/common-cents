import { describe, expect, it, vi } from "vitest";
import { HttpStatus } from "../shared/http-status.js";
import { handleLinkCompletionTask, type LinkCompletionDependencies } from "./link-completion";
import type { LinkTaskSession } from "../shared/link-session";
import type { PlaidAccountSnapshot } from "../shared/plaid-client";

const processingSession: LinkTaskSession = {
  status: "processing",
  plaidSessionId: "plaid-session-123",
  itemId: null,
  expiresAtMs: 50_000,
};

const accountSnapshot: PlaidAccountSnapshot = {
  itemId: "item-123",
  institutionId: "ins-123",
  institutionName: "First Platypus Bank",
  accounts: [
    {
      accountId: "account-123",
      name: "Plaid Checking",
      officialName: "Plaid Gold Standard Checking",
      mask: "0000",
      type: "depository",
      subtype: "checking",
    },
  ],
};

function makeDependencies(
  overrides: Partial<LinkCompletionDependencies> = {},
): LinkCompletionDependencies {
  return {
    projectId: "common-cents-517203",
    linkSecretPrefix: "plaid-sandbox-link-",
    getSession: vi.fn(async () => processingSession),
    readItemAccessToken: vi.fn(async () => null),
    readTemporaryToken: vi.fn(async () => "public-token-value"),
    exchangePublicToken: vi.fn(async () => ({
      itemId: "item-123",
      accessToken: "access-token-value",
    })),
    getAccountSnapshot: vi.fn(async () => accountSnapshot),
    itemSecretResourceName: vi.fn(
      (itemId: string) => `projects/common-cents-517203/secrets/item-${itemId}`,
    ),
    getItemRecordSecretName: vi.fn(async () => null),
    checkpointItemId: vi.fn(async () => undefined),
    writeItemAccessToken: vi.fn(async () => undefined),
    saveItemAndAccounts: vi.fn(async () => undefined),
    enqueueInitialTransactionSync: vi.fn(async () => undefined),
    completeSession: vi.fn(async () => "completed" as const),
    markFailure: vi.fn(async () => undefined),
    deleteTemporarySecret: vi.fn(async () => undefined),
    now: () => 1_000,
    ...overrides,
  };
}

const task = {
  sessionRef: "a".repeat(64),
  temporarySecretName: "projects/common-cents-517203/secrets/plaid-sandbox-link-plaid-session-123",
};

describe("Plaid Link completion task", () => {
  it("resumes snapshot capture from the saved Item token without exchanging a public token", async () => {
    const dependencies = makeDependencies({
      getSession: vi.fn(async () => ({ ...processingSession, itemId: "item-123" })),
      readItemAccessToken: vi.fn(async () => "saved-access-token"),
    });

    const response = await handleLinkCompletionTask(
      { body: task, retryCount: 0 },
      dependencies,
      "https://link-task.example/plaid/tasks/transaction-sync",
    );

    expect(response.statusCode).toBe(HttpStatus.NoContent);
    expect(dependencies.readItemAccessToken).toHaveBeenCalledWith("item-123");
    expect(dependencies.readTemporaryToken).not.toHaveBeenCalled();
    expect(dependencies.exchangePublicToken).not.toHaveBeenCalled();
    expect(dependencies.getAccountSnapshot).toHaveBeenCalledWith("saved-access-token");
    expect(dependencies.saveItemAndAccounts).toHaveBeenCalledWith(
      accountSnapshot,
      "plaid-session-123",
    );
    expect(dependencies.enqueueInitialTransactionSync).toHaveBeenCalledWith(
      "item-123",
      "https://link-task.example/plaid/tasks/transaction-sync",
    );
    expect(dependencies.completeSession).toHaveBeenCalledWith("a".repeat(64), "item-123");
    expect(dependencies.deleteTemporarySecret).toHaveBeenCalledWith(task.temporarySecretName);
  });

  it("stores the Item and accounts, queues the initial sync, then marks Link complete", async () => {
    const order: string[] = [];
    const dependencies = makeDependencies({
      checkpointItemId: vi.fn(async () => void order.push("checkpoint")),
      writeItemAccessToken: vi.fn(async () => void order.push("secret")),
      getAccountSnapshot: vi.fn(async () => {
        order.push("snapshot");
        return accountSnapshot;
      }),
      saveItemAndAccounts: vi.fn(async () => void order.push("save-item")),
      enqueueInitialTransactionSync: vi.fn(async () => void order.push("enqueue-sync")),
      completeSession: vi.fn(async () => {
        order.push("complete");
        return "completed" as const;
      }),
      deleteTemporarySecret: vi.fn(async () => void order.push("cleanup")),
    });

    const response = await handleLinkCompletionTask(
      { body: task, retryCount: 0 },
      dependencies,
      "https://link-task.example/plaid/tasks/transaction-sync",
    );

    expect(response.statusCode).toBe(HttpStatus.NoContent);
    expect(order).toEqual([
      "checkpoint",
      "secret",
      "snapshot",
      "save-item",
      "enqueue-sync",
      "complete",
      "cleanup",
    ]);
    expect(dependencies.completeSession).toHaveBeenCalledWith("a".repeat(64), "item-123");
  });

  it("does not use a task name returned by the shared queue", async () => {
    const dependencies = makeDependencies({
      enqueueInitialTransactionSync: vi.fn(
        async () => "projects/p/locations/r/queues/q/tasks/t" as unknown as void,
      ),
    });

    const response = await handleLinkCompletionTask(
      { body: task, retryCount: 0 },
      dependencies,
      "https://link-task.example/plaid/tasks/transaction-sync",
    );

    expect(response.statusCode).toBe(HttpStatus.NoContent);
    expect(dependencies.completeSession).toHaveBeenCalledWith("a".repeat(64), "item-123");
  });

  it("returns a retryable response after a temporary storage error before the final attempt", async () => {
    const dependencies = makeDependencies({
      writeItemAccessToken: vi.fn(async () => {
        throw new Error("temporary storage failure");
      }),
    });

    const response = await handleLinkCompletionTask(
      { body: task, retryCount: 0 },
      dependencies,
      "https://link-task.example/plaid/tasks/transaction-sync",
    );

    expect(response.statusCode).toBe(HttpStatus.ServiceUnavailable);
    expect(response.body).not.toContain("temporary storage failure");
    expect(dependencies.markFailure).not.toHaveBeenCalled();
  });

  it("does not exchange again when an Item ID is checkpointed but its token is unavailable", async () => {
    const dependencies = makeDependencies({
      getSession: vi.fn(async () => ({ ...processingSession, itemId: "item-123" })),
      readItemAccessToken: vi.fn(async () => null),
    });

    const response = await handleLinkCompletionTask(
      { body: task, retryCount: 0 },
      dependencies,
      "https://link-task.example/plaid/tasks/transaction-sync",
    );

    expect(response.statusCode).toBe(HttpStatus.ServiceUnavailable);
    expect(dependencies.readItemAccessToken).toHaveBeenCalledWith("item-123");
    expect(dependencies.readTemporaryToken).not.toHaveBeenCalled();
    expect(dependencies.exchangePublicToken).not.toHaveBeenCalled();
  });

  it("keeps the session unresolved after the final attempt cannot read an Item token", async () => {
    const dependencies = makeDependencies({
      getSession: vi.fn(async () => ({ ...processingSession, itemId: "item-123" })),
      readItemAccessToken: vi.fn(async () => null),
    });

    const response = await handleLinkCompletionTask(
      { body: task, retryCount: 2 },
      dependencies,
      "https://link-task.example/plaid/tasks/transaction-sync",
    );

    expect(response.statusCode).toBe(HttpStatus.ServiceUnavailable);
    expect(dependencies.markFailure).not.toHaveBeenCalled();
    expect(dependencies.exchangePublicToken).not.toHaveBeenCalled();
  });

  it("does not complete a session when Plaid returns a different Item snapshot", async () => {
    const dependencies = makeDependencies({
      getAccountSnapshot: vi.fn(async () => ({ ...accountSnapshot, itemId: "other-item" })),
    });

    const response = await handleLinkCompletionTask(
      { body: task, retryCount: 0 },
      dependencies,
      "https://link-task.example/plaid/tasks/transaction-sync",
    );

    expect(response.statusCode).toBe(HttpStatus.ServiceUnavailable);
    expect(dependencies.completeSession).not.toHaveBeenCalled();
    expect(dependencies.markFailure).not.toHaveBeenCalled();
  });

  it("keeps the session unresolved if the final Item token write result is ambiguous", async () => {
    const dependencies = makeDependencies({
      writeItemAccessToken: vi.fn(async () => {
        throw new Error("temporary storage failure");
      }),
    });

    const response = await handleLinkCompletionTask(
      { body: task, retryCount: 2 },
      dependencies,
      "https://link-task.example/plaid/tasks/transaction-sync",
    );

    expect(response.statusCode).toBe(HttpStatus.ServiceUnavailable);
    expect(dependencies.markFailure).not.toHaveBeenCalled();
  });

  it("keeps the session unresolved if it cannot read the temporary token", async () => {
    const dependencies = makeDependencies({
      readTemporaryToken: vi.fn(async () => {
        throw new Error("temporary secret alias is not visible yet");
      }),
    });

    const response = await handleLinkCompletionTask(
      { body: task, retryCount: 2 },
      dependencies,
      "https://link-task.example/plaid/tasks/transaction-sync",
    );

    expect(response.statusCode).toBe(HttpStatus.ServiceUnavailable);
    expect(dependencies.markFailure).not.toHaveBeenCalled();
    expect(dependencies.exchangePublicToken).not.toHaveBeenCalled();
  });

  it("acknowledges a missing session without reading or exchanging a token", async () => {
    const dependencies = makeDependencies({ getSession: vi.fn(async () => null) });

    const response = await handleLinkCompletionTask(
      { body: task, retryCount: 0 },
      dependencies,
      "https://link-task.example/plaid/tasks/transaction-sync",
    );

    expect(response.statusCode).toBe(HttpStatus.NoContent);
    expect(dependencies.exchangePublicToken).not.toHaveBeenCalled();
  });

  it("rejects a task whose secret name does not match the stored Plaid session", async () => {
    const dependencies = makeDependencies();

    const response = await handleLinkCompletionTask(
      {
        body: { ...task, temporarySecretName: "projects/other/secrets/unrelated" },
        retryCount: 0,
      },
      dependencies,
      "https://link-task.example/plaid/tasks/transaction-sync",
    );

    expect(response.statusCode).toBe(HttpStatus.BadRequest);
    expect(dependencies.exchangePublicToken).not.toHaveBeenCalled();
  });

  it("preserves an existing Item record that points to another secret", async () => {
    const dependencies = makeDependencies({
      getItemRecordSecretName: vi.fn(async () => "projects/common-cents-517203/secrets/other"),
    });

    const response = await handleLinkCompletionTask(
      { body: task, retryCount: 0 },
      dependencies,
      "https://link-task.example/plaid/tasks/transaction-sync",
    );

    expect(response.statusCode).toBe(HttpStatus.NoContent);
    expect(dependencies.writeItemAccessToken).not.toHaveBeenCalled();
    expect(dependencies.markFailure).toHaveBeenCalledWith("a".repeat(64), "processing_failed");
  });
});
