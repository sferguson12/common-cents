import { Timestamp, type Firestore } from "@google-cloud/firestore";
import { describe, expect, it, vi } from "vitest";
import { createFirestoreWebhookEventStore } from "./firestore-webhook-event-store";

describe("Firestore webhook event store", () => {
  it("creates a new document containing only the supplied debug fields for each delivery", async () => {
    const creates: Array<ReturnType<typeof vi.fn>> = [];
    let nextId = 0;
    const doc = vi.fn(() => {
      const create = vi.fn(async () => undefined);
      creates.push(create);
      return { id: `event-${++nextId}`, create };
    });
    const collection = vi.fn(() => ({ doc }));
    const firestore = { collection } as unknown as Firestore;
    const store = createFirestoreWebhookEventStore(firestore);
    const record = {
      webhookType: "TRANSACTIONS",
      webhookCode: "SYNC_UPDATES_AVAILABLE",
      itemId: "item_123",
      linkSessionId: null,
      status: "queued" as const,
      receivedAt: Timestamp.fromMillis(1_000),
      expiresAt: Timestamp.fromMillis(72 * 60 * 60 * 1000 + 1_000),
      taskName: "projects/p/locations/r/queues/q/tasks/t",
    };

    await store.create(record);
    await store.create(record);

    expect(collection).toHaveBeenCalledWith("webhookEvents");
    expect(doc).toHaveBeenCalledTimes(2);
    expect(doc).toHaveBeenCalledWith();
    expect(creates[0]).toHaveBeenCalledWith({ eventId: "event-1", ...record });
    expect(creates[1]).toHaveBeenCalledWith({ eventId: "event-2", ...record });
    expect(Object.keys(creates[0].mock.calls[0][0])).toEqual([
      "eventId",
      "webhookType",
      "webhookCode",
      "itemId",
      "linkSessionId",
      "status",
      "receivedAt",
      "expiresAt",
      "taskName",
    ]);
  });
});
