import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("Import All Plaid Transactions dialog", () => {
  const template = readFileSync(
    new URL("./PlaidTransactionImportAll.html", import.meta.url),
    "utf8",
  );
  const source = readFileSync(new URL("./PlaidTransactionImportAll.ts", import.meta.url), "utf8");
  const styles = readFileSync(new URL("./PlaidTransactionImportAll.scss", import.meta.url), "utf8");

  it("shows a sorted account preview and requires explicit confirmation", () => {
    expect(template).toContain('id="accountList"');
    expect(template).toContain('class="progress-list"');
    expect(template).toContain('id="resultList"');
    expect(template).toContain('id="importButton"');
    expect(template).toContain('id="cancelButton"');
    expect(source).toContain("compareInstitutionThenAccount");
    expect(template).toContain(">Import All</button>");
  });

  it("places the live status after the account and result rows", () => {
    const progressStart = template.indexOf('<div class="progress-list">');
    const progressEnd = template.indexOf("</div>", progressStart);
    const results = template.indexOf('id="resultList"');
    const status = template.indexOf('id="status"');

    expect(status).toBeGreaterThan(results);
    expect(status).toBeLessThan(progressEnd);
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

  it("keeps the actions footer at the bottom before and after loading batches", () => {
    expect(styles).toContain(".actions {");
    expect(styles).toContain("margin-top: auto");
    expect(styles).toContain(".progress-list {");
    expect(styles).toContain("overflow: auto");
  });

  it("shows batch IDs only for failed results", () => {
    expect(source).toContain(
      'const batchReference = result.status === "failed" ? ` · ${option.batchId}` : "";',
    );
    expect(source).toContain("${batchReference}: ${result.message}");
  });
});
