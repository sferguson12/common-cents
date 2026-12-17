import { createHash } from "node:crypto";
import type { CloudTasksClient } from "@google-cloud/tasks";

export type LinkCompletionQueue = {
  enqueue: (input: {
    sessionRef: string;
    plaidSessionId: string;
    temporarySecretName: string;
  }) => Promise<string>;
};

export function createCloudTasksLinkCompletionQueue(
  queueName: string,
  taskUrl: string,
  taskCaller: string,
  client: CloudTasksClient,
): LinkCompletionQueue {
  const taskUrlOrigin = new URL(taskUrl).origin;

  return {
    enqueue: async ({ sessionRef, plaidSessionId, temporarySecretName }) => {
      const taskId = `plaid-link-${createHash("sha256").update(plaidSessionId).digest("hex")}`;
      const taskName = `${queueName}/tasks/${taskId}`;
      try {
        await client.createTask({
          parent: queueName,
          task: {
            name: taskName,
            httpRequest: {
              httpMethod: "POST",
              url: taskUrl,
              headers: { "Content-Type": "application/json" },
              body: Buffer.from(JSON.stringify({ sessionRef, temporarySecretName }), "utf8"),
              oidcToken: { serviceAccountEmail: taskCaller, audience: taskUrlOrigin },
            },
          },
        });
      } catch (error) {
        if (!isAlreadyExists(error)) throw error;
      }
      return taskName;
    },
  };
}

function isAlreadyExists(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === 6;
}
