import { describe, expect, it } from "vitest";
import { createSecretManagerPlaidTokenStore } from "./secret-manager-plaid-token-store";

describe("Plaid Item token secret names", () => {
  it("uses the Item ID after the configured prefix", () => {
    const store = createSecretManagerPlaidTokenStore(
      "common-cents-517203",
      "plaid-sandbox-item-",
      {} as never,
    );

    expect(store.itemSecretResourceName("item-abc123")).toBe(
      "projects/common-cents-517203/secrets/plaid-sandbox-item-item-abc123",
    );
  });
});
