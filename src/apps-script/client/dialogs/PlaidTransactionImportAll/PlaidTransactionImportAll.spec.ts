import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { remainingPendingBalanceUpdates, sortAccountGroups } from "./ordering";

describe("Import All Plaid Transactions dialog", () => {
  const template = readFileSync(
    new URL("./PlaidTransactionImportAll.html", import.meta.url),
    "utf8",
  );
  const source = readFileSync(new URL("./PlaidTransactionImportAll.ts", import.meta.url), "utf8");

  it("shows a sorted account preview and requires explicit confirmation", () => {
    expect(template).toContain('id="accountList"');
    expect(template).not.toContain('class="progress-list"');
    expect(template).toContain('id="resultList"');
    expect(template).toContain('id="importButton"');
    expect(template).toContain('id="cancelButton"');
    expect(source).toContain("sortAccountGroups");
    expect(template).toContain(">Import All</button>");
  });

  it("places the live status after the account and result rows", () => {
    const results = template.indexOf('id="resultList"');
    const status = template.indexOf('id="status"');

    expect(status).toBeGreaterThan(results);
    expect(status).toBeGreaterThan(results);
  });

  it("places the live status after the results", () => {
    const results = template.indexOf('id="resultList"');
    const status = template.indexOf('id="status"');

    expect(status).toBeGreaterThan(results);
  });

  it("updates results per batch, continues on failure, and stops between batches on cancel", () => {
    expect(source).toContain("runNextBatch");
    expect(source).toContain("result.transactionCount");
    expect(source).toContain("stopRequested");
    expect(source).toContain('status: "failed"');
    expect(source).toContain("resultList.hidden = false");
    expect(source).toContain("processingBatch");
    expect(source).toContain("Review Transactions before retrying.");
  });

  it("sorts unmapped accounts by their account name rather than their status label", () => {
    const server = readFileSync(
      new URL("../../../server/PlaidTransactions.ts", import.meta.url),
      "utf8",
    );
    expect(server).not.toContain("`Unmapped: ${label.name}");
    expect(source).toContain(
      'statusLabel.textContent = option.mapped ? "" : "Waiting for mapping"',
    );
  });

  it("places the account list inside the main dialog content", () => {
    expect(template).toContain('<main class="plaid-import-all-content">');
    expect(template).not.toContain("progress-list");
  });

  it("shows batch IDs only for failed results", () => {
    expect(source).toContain('result.status === "failed" ? ` | ${batch.batchId}` : ""');
    expect(source).toContain("${reference}: ${detail}");
  });

  it("uses the displayed account order as the import work order", () => {
    expect(source).toContain("sortAccountGroups(");
    expect(source).toContain("work = groups");
    expect(source).toContain(".filter((group) => group.mapped)");
    expect(source).toContain('{ type: "balance" as const, group }');
  });

  it("keeps case-equivalent institution groups together before sorting accounts", () => {
    const groups = sortAccountGroups([
      { institutionName: "Bank", accountLabel: "Alpha" },
      { institutionName: "bank", accountLabel: "Beta" },
      { institutionName: "Bank", accountLabel: "Zulu" },
    ]);

    expect(
      groups.map(({ institutionName, accountLabel }) => [institutionName, accountLabel]),
    ).toEqual([
      ["Bank", "Alpha"],
      ["Bank", "Zulu"],
      ["bank", "Beta"],
    ]);
  });

  it("includes batches waiting for mapping in the final summary", () => {
    expect(source).toContain("waitingForMapping");
    expect(source).toContain("transaction batches waiting for mapping");
  });

  it("includes balance-only accounts in the confirmed work list before transaction batches", () => {
    expect(source).toContain("pendingBalanceCount");
    expect(source).toContain("importPlaidAccountBalances");
    expect(source).toContain("transactionBatches");
    expect(source).toContain('{ type: "balance" as const, group }');
  });

  it("reports balance snapshots independently in preview and summary", () => {
    expect(source).toContain("importedBalances");
    expect(source).toContain("pending balance update");
    expect(source).toContain("balances imported");
  });

  it("labels the balance count as a preview observation after import starts", () => {
    expect(source).toContain("pending balance update");
  });

  it("identifies the active operation and separately counts unstarted work on cancellation", () => {
    expect(source).toContain("unstartedBalanceOperations");
    expect(source).toContain("unstartedTransactionBatches");
    expect(source).toContain(
      'operation.type === "balance" ? "balance import" : "transaction batch"',
    );
    expect(source).toContain("Stopping after current ${currentOperation}");
  });

  it("shows transaction progress and balance updates on separate concise lines", () => {
    expect(source).toContain('transactionLine.join(" | ")');
    expect(source).toContain('balanceLine.join(" | ")');
    expect(source).not.toContain('join(" * ")');
    expect(source).toContain("pending balance update");
    expect(source).not.toContain("batches imported (");
    expect(source).not.toContain("at preview");
    const balanceLine = source.slice(source.indexOf("const balanceLine"));
    expect(balanceLine.indexOf("pending balance update")).toBeLessThan(
      balanceLine.indexOf("balances imported"),
    );
  });

  it("uses the modal title without repeating it inside the dialog content", () => {
    expect(template).not.toContain("<h1>Import All Plaid Transactions</h1>");
    const server = readFileSync(
      new URL("../../../server/PlaidTransactions.ts", import.meta.url),
      "utf8",
    );
    expect(server).toContain('"Import All Plaid Transactions"');
  });

  it.each([
    [3, { status: "imported" as const, unsupportedCurrencyCount: 0 }, 0],
    [3, { status: "imported" as const, unsupportedCurrencyCount: 1 }, 1],
    [3, { status: "failed" as const, message: "acknowledgment uncertain" }, 3],
  ])("shows remaining balance updates after the result %j", (previewCount, result, expected) => {
    expect(remainingPendingBalanceUpdates(previewCount, result)).toBe(expected);
  });
});
