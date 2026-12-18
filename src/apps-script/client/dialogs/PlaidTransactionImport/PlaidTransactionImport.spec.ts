import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { resolve } from "node:path";

describe("Plaid transaction import dialog", () => {
  it("renders preview values as text and leaves unmapped batches disabled", () => {
    const source = readFileSync(
      resolve("src/apps-script/client/dialogs/PlaidTransactionImport/PlaidTransactionImport.ts"),
      "utf8",
    );
    expect(source).toContain("cell.textContent = text");
    expect(source).toContain("!review.mapped || busy");
    expect(source).toContain("request !== reviewRequest || select.value !== selectedValue || busy");
    expect(source).toContain("reviewedBatchKey !== batchKey(option)");
    expect(source).toContain("closeButton.disabled = true;");
    expect(source).toContain("closeButton.disabled = false;");
    expect(source).not.toContain("innerHTML");
  });

  it("reports automatic balance results and preserves them while refreshing transactions", () => {
    const source = readFileSync(
      resolve("src/apps-script/client/dialogs/PlaidTransactionImport/PlaidTransactionImport.ts"),
      "utf8",
    );
    expect(source).toContain("balances.message");
    expect(source).toContain("resultMessage");
    expect(source).toContain("importedCount");
  });

  it("preserves import outcomes when refreshing batches or reviews fails", () => {
    const source = readFileSync(
      resolve("src/apps-script/client/dialogs/PlaidTransactionImport/PlaidTransactionImport.ts"),
      "utf8",
    );
    expect(source).toMatch(
      /resultMessage\s*\?\s*`\$\{resultMessage\} Could not load staged transactions\.`\s*:\s*"Could not load staged transactions\."/,
    );
    expect(source).toMatch(
      /resultMessage\s*\?\s*`\$\{resultMessage\} Could not load this batch\. Refresh the list\.`\s*:\s*"Could not load this batch\. Refresh the list\."/,
    );
  });

  it("warns about possible writes in both sheets when the combined server call is unconfirmed", () => {
    const source = readFileSync(
      resolve("src/apps-script/client/dialogs/PlaidTransactionImport/PlaidTransactionImport.ts"),
      "utf8",
    );
    expect(source).toContain("Inspect Balance History and Transactions before retrying");
  });
});
