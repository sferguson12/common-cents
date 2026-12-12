import { createHash } from "node:crypto";
import type { HostedLinkToken } from "../shared/plaid-client";
import type { StoredLinkSession } from "../shared/link-session";

export type PrivateApiRuntime = {
  createSession: () => Promise<{ hostedLinkUrl: string; sessionRef: string }>;
  getSession: (sessionRef: string) => Promise<StoredLinkSession | null>;
  now: () => number;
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

export type PrivateApiRuntimeOptions = {
  sessions: PrivateApiLinkSessionStore;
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
    now: options.now,
  };
}
