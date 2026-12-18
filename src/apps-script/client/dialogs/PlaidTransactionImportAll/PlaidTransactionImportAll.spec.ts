import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { sortAccountGroups } from "./ordering";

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
    expect(source).toContain("sortAccountGroups");
    expect(template).toContain(">Import All</button>");
  });

  it("places the live status after the account and result rows", () => {
    const progressStart = template.indexOf('<div class="progress-list">');
    const progressEnd = template.indexOf("</div>", progressStart);
    const results = template.indexOf('id="resultList"');
    const status = template.indexOf('id="status"');

    expect(status).toBeGreaterThan(results);
    expect(results).toBeGreaterThan(progressEnd);
    expect(status).toBeGreaterThan(results);
  });

  it("aligns account labels, mapping status, and tallies in consistent columns", () => {
    expect(styles).toContain("display: grid");
    expect(styles).toContain(
      "grid-template-columns: minmax(0, 1fr) minmax(8rem, 20%) minmax(0, 40%)",
    );
  });

  it("keeps batch updates compact and independently scrollable above the summary", () => {
    const progressStart = template.indexOf('<div class="progress-list">');
    const progressEnd = template.indexOf("</div>", progressStart);
    const results = template.indexOf('id="resultList"');
    const status = template.indexOf('id="status"');

    expect(results).toBeGreaterThan(progressEnd);
    expect(status).toBeGreaterThan(results);
    expect(styles).toContain("max-height: 12rem");
    expect(styles).toContain("overflow-y: auto");
    expect(styles).toContain("p {");
    expect(styles).toContain("margin: 0");
    expect(styles).toContain("margin: 1rem 0 0");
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

  it("uses the displayed account order as the import work order", () => {
    expect(source).toContain("sortAccountGroups(");
    expect(source).toContain("work = orderedGroups");
    expect(source).not.toContain("options.sort(compareInstitutionThenAccount)");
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
    expect(source).toContain("batches waiting for mapping");
  });
});
