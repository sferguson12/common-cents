import { describe, expect, it, vi } from "vitest";
import { createCloudTasksLinkCompletionQueue } from "./cloud-tasks-link-completion-queue";

describe("Plaid Link completion task queue", () => {
  it("returns the deterministic task name after creation", async () => {
    const createTask = vi.fn(async () => [{}]);
    const queueName = "projects/project/locations/region/queues/link";
    const queue = createCloudTasksLinkCompletionQueue(
      queueName,
      "https://worker.example/plaid/link-completion",
      "caller@example.iam.gserviceaccount.com",
      { createTask } as never,
    );

    const taskName = await queue.enqueue({
      sessionRef: "a".repeat(64),
      plaidSessionId: "session-123",
      temporarySecretName: "secret",
    });

    expect(taskName).toBe(
      `${queueName}/tasks/plaid-link-${createHash("sha256").update("session-123").digest("hex")}`,
    );
  });

  it("returns the deterministic name when the queue reports an existing task", async () => {
    const createTask = vi.fn(async () => {
      throw Object.assign(new Error("already exists"), { code: 6 });
    });
    const queue = createCloudTasksLinkCompletionQueue(
      "projects/project/locations/region/queues/link",
      "https://worker.example/plaid/link-completion",
      "caller@example.iam.gserviceaccount.com",
      { createTask } as never,
    );
    await expect(
      queue.enqueue({
        sessionRef: "a".repeat(64),
        plaidSessionId: "session-123",
        temporarySecretName: "secret",
      }),
    ).resolves.toMatch(/\/tasks\/plaid-link-[0-9a-f]{64}$/);
  });
});
import { createHash } from "node:crypto";
