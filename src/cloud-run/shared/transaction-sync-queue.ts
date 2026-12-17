import { createHash } from "node:crypto";
import type { CloudTasksClient } from "@google-cloud/tasks";

export type TransactionSyncEnqueuer = {
  enqueueInitial: (itemId: string, taskUrl?: string) => Promise<string | null>;
  enqueueUpdate: (itemId: string) => Promise<string | null>;
};

export function createCloudTasksTransactionSyncEnqueuer(
  queueName: string,
  taskUrl: string | null,
  taskCaller: string,
  client: CloudTasksClient,
): TransactionSyncEnqueuer {
  return {
    enqueueInitial: (itemId, targetUrl) => enqueue(itemId, true, targetUrl),
    enqueueUpdate: (itemId) => enqueue(itemId, false),
  };

  async function enqueue(
    itemId: string,
    initial: boolean,
    targetUrl?: string,
  ): Promise<string | null> {
    const url = targetUrl ?? taskUrl;
    if (url === null) throw new Error("Transaction sync task URL is required.");
    const parsedUrl = new URL(url);
    if (parsedUrl.protocol !== "https:")
      throw new Error("Transaction sync task URL must use HTTPS.");
    const taskId = initial
      ? `plaid-transaction-sync-${createHash("sha256").update(itemId).digest("hex")}`
      : undefined;
    try {
      const [task] = await client.createTask({
        parent: queueName,
        task: {
          ...(taskId === undefined ? {} : { name: `${queueName}/tasks/${taskId}` }),
          httpRequest: {
            httpMethod: "POST",
            url,
            headers: { "Content-Type": "application/json" },
            body: Buffer.from(JSON.stringify({ itemId }), "utf8"),
            oidcToken: { serviceAccountEmail: taskCaller, audience: parsedUrl.origin },
          },
        },
      });
      return task.name ?? (taskId === undefined ? null : `${queueName}/tasks/${taskId}`);
    } catch (error) {
      if (!initial || !isAlreadyExists(error)) throw error;
      return `${queueName}/tasks/${taskId}`;
    }
  }
}

function isAlreadyExists(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && Number(error.code) === 6;
}
