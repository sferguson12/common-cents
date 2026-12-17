import type { Firestore } from "@google-cloud/firestore";
import type { WebhookEventRecord } from "./webhook";

export type WebhookEventStore = {
  create: (record: WebhookEventRecord) => Promise<void>;
};

export function createFirestoreWebhookEventStore(firestore: Firestore): WebhookEventStore {
  return {
    create: async (record) => {
      const reference = firestore.collection("webhookEvents").doc();
      await reference.create({ eventId: reference.id, ...record });
    },
  };
}
