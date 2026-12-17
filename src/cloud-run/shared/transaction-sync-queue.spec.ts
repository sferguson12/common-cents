import { beforeEach, describe, expect, it, vi } from "vitest";
import { createCloudTasksTransactionSyncEnqueuer } from "./transaction-sync-queue";

const createTask = vi.fn();

function createEnqueuer() {
  return createCloudTasksTransactionSyncEnqueuer(
    "projects/project/locations/region/queues/plaid-transaction-sync",
    "https://worker.example/plaid/tasks/transaction-sync",
    "task-caller@example.iam.gserviceaccount.com",
    { createTask } as never,
  );
}

describe("Plaid transaction sync task enqueuer", () => {
  beforeEach(() => {
    createTask.mockReset();
  });

  it("names the initial task by Item so Link retries do not enqueue another initial fetch", async () => {
    createTask.mockResolvedValue([
      { name: "projects/project/locations/region/queues/plaid-transaction-sync/tasks/initial" },
    ]);

    await expect(createEnqueuer().enqueueInitial("item-123")).resolves.toBe(
      "projects/project/locations/region/queues/plaid-transaction-sync/tasks/initial",
    );

    expect(createTask).toHaveBeenCalledWith(
      expect.objectContaining({
        parent: "projects/project/locations/region/queues/plaid-transaction-sync",
        task: expect.objectContaining({
          name: expect.stringMatching(/\/tasks\/plaid-transaction-sync-[0-9a-f]{64}$/),
          httpRequest: expect.objectContaining({
            url: "https://worker.example/plaid/tasks/transaction-sync",
            body: Buffer.from(JSON.stringify({ itemId: "item-123" }), "utf8"),
          }),
        }),
      }),
    );
  });

  it("uses the task service URL from the Link task request for the initial dispatch", async () => {
    createTask.mockResolvedValue([{}]);
    const enqueuer = createCloudTasksTransactionSyncEnqueuer(
      "projects/project/locations/region/queues/plaid-transaction-sync",
      null,
      "task-caller@example.iam.gserviceaccount.com",
      { createTask } as never,
    );

    await enqueuer.enqueueInitial("item-123", "https://self.run.app/plaid/tasks/transaction-sync");

    expect(createTask).toHaveBeenCalledWith(
      expect.objectContaining({
        task: expect.objectContaining({
          httpRequest: expect.objectContaining({
            url: "https://self.run.app/plaid/tasks/transaction-sync",
            oidcToken: expect.objectContaining({ audience: "https://self.run.app" }),
          }),
        }),
      }),
    );
  });

  it("lets Cloud Tasks name later update deliveries", async () => {
    createTask.mockResolvedValue([
      { name: "projects/project/locations/region/queues/plaid-transaction-sync/tasks/auto" },
    ]);

    await expect(createEnqueuer().enqueueUpdate("item-123")).resolves.toBe(
      "projects/project/locations/region/queues/plaid-transaction-sync/tasks/auto",
    );

    expect(createTask).toHaveBeenCalledWith(
      expect.objectContaining({
        task: expect.not.objectContaining({ name: expect.anything() }),
      }),
    );
  });

  it("treats an already queued initial task as a successful retry", async () => {
    createTask.mockRejectedValue(Object.assign(new Error("Task already exists."), { code: 6 }));

    await expect(createEnqueuer().enqueueInitial("item-123")).resolves.toMatch(
      /^projects\/project\/locations\/region\/queues\/plaid-transaction-sync\/tasks\/plaid-transaction-sync-/,
    );
  });
});
