import { existsSync, readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { transformSync } from "esbuild";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Stub = {
  id: string;
  value: string;
  textContent: string | null;
  innerHTML: string;
  disabled: boolean;
  hidden: boolean;
  checked: boolean;
  options: Stub[];
  listeners: Record<string, (event: { preventDefault: () => void; target?: Stub }) => void>;
  appendChild(child: Stub): Stub;
  replaceChildren(...children: Stub[]): void;
  append(...children: Stub[]): void;
  addEventListener(
    type: string,
    listener: (event: { preventDefault: () => void; target?: Stub }) => void,
  ): void;
  reportValidity(): boolean;
};

type Call = {
  method?: string;
  args?: unknown[];
  success?: (value: unknown) => void;
  failure?: (error: Error) => void;
};

function element(id: string, value = ""): Stub {
  return {
    id,
    value,
    textContent: "",
    innerHTML: "",
    disabled: false,
    hidden: false,
    checked: false,
    options: [],
    listeners: {},
    appendChild(child) {
      this.options.push(child);
      return child;
    },
    replaceChildren(...children) {
      this.options = children;
    },
    append(...children) {
      this.options.push(...children);
    },
    addEventListener(type, listener) {
      this.listeners[type] = listener;
    },
    reportValidity: () => true,
  };
}

describe("AccountReconciliationDialog", () => {
  let elements: Record<string, Stub>;
  let calls: Call[];
  let close: ReturnType<typeof vi.fn>;

  afterEach(() => vi.unstubAllGlobals());

  function load(): void {
    const runner = {
      withSuccessHandler(handler: (value: unknown) => void) {
        calls.push({ success: handler });
        return runner;
      },
      withFailureHandler(handler: (error: Error) => void) {
        calls[calls.length - 1].failure = handler;
        return runner;
      },
      getReconciliationOptions() {
        calls[calls.length - 1].method = "getReconciliationOptions";
      },
      prepareReconciliation(...args: unknown[]) {
        calls[calls.length - 1].method = "prepareReconciliation";
        calls[calls.length - 1].args = args;
      },
      confirmReconciliation(...args: unknown[]) {
        calls[calls.length - 1].method = "confirmReconciliation";
        calls[calls.length - 1].args = args;
      },
    };
    const context = createContext({
      document: {
        getElementById: (id: string) => elements[id] ?? null,
        createElement: (tag: string) => element(tag),
      },
      google: { script: { host: { close }, run: runner } },
    });
    const sourceFile = new URL("./AccountReconciliationDialog.ts", import.meta.url);
    const source = existsSync(sourceFile)
      ? readFileSync(sourceFile, "utf8").replace(/^export \{\};?\r?\n/, "")
      : "";
    runInContext(transformSync(source, { loader: "ts", target: "es2020" }).code, context);
  }

  beforeEach(() => {
    calls = [];
    close = vi.fn();
    elements = Object.fromEntries(
      [
        "status",
        "stepOne",
        "stepTwo",
        "account",
        "statementDate",
        "closingBalance",
        "previousBalance",
        "previousDate",
        "startingDateLabel",
        "startingBalanceLabel",
        "firstReconciliationNotice",
        "transactionList",
        "summary",
        "openingBalance",
        "activityTotal",
        "statementBalance",
        "calculatedBalance",
        "difference",
        "reviewAccount",
        "reviewDate",
        "selectedCount",
        "excludedCount",
        "nextButton",
        "backButton",
        "cancelDetails",
        "cancelReview",
        "reviewStatus",
        "confirmButton",
        "closeButton",
      ].map((id) => [id, element(id)]),
    );
    elements.statementDate.value = "";
    elements.nextButton.disabled = true;
    elements.stepTwo.hidden = true;
    elements.closeButton.hidden = true;
    load();
  });

  it("loads visible accounts and sends statement details for review", () => {
    expect(calls[0].method).toBe("getReconciliationOptions");
    calls[0].success?.({
      today: "2026-12-15",
      accounts: [
        {
          accountId: "a1",
          label: "Checking",
          openingBalanceDate: "2026-01-01",
          openingBalanceCents: 0,
          accountClass: "Asset",
          previousStatement: null,
        },
      ],
    });
    expect(elements.previousDate.textContent).toBe("");
    expect(elements.previousBalance.textContent).toBe("");
    expect(
      elements.account.options.map((option) => [option.value, option.textContent]),
    ).toContainEqual(["a1", "Checking"]);
    elements.account.value = "a1";
    elements.account.listeners.change({ preventDefault: vi.fn() });
    expect(elements.firstReconciliationNotice.textContent).toContain("first reconciliation");
    expect(elements.previousDate.textContent).toBe("2026-01-01");
    expect(elements.previousBalance.textContent).toBe("$0.00");
    elements.statementDate.value = "2026-02-01";
    elements.closingBalance.value = "1000.00";
    elements.nextButton.listeners.click({ preventDefault: vi.fn() });
    expect(elements.account.disabled).toBe(true);
    expect(elements.statementDate.disabled).toBe(true);
    expect(elements.closingBalance.disabled).toBe(true);
    expect(calls[1]).toMatchObject({
      method: "prepareReconciliation",
      args: [{ accountId: "a1", statementDate: "2026-02-01", closingBalance: "1000.00" }],
    });
  });

  it("places Cancel beside each step's actions and keeps scrolling inside step content", () => {
    const html = readFileSync(
      new URL("./AccountReconciliationDialog.html", import.meta.url),
      "utf8",
    );
    const styles = readFileSync(
      new URL("./AccountReconciliationDialog.scss", import.meta.url),
      "utf8",
    );
    expect(html).toMatch(
      /id="stepOne"[^>]*>[\s\S]*class="step-content"[\s\S]*id="cancelDetails"[\s\S]*id="nextButton"/,
    );
    expect(html).toMatch(
      /id="stepTwo"[^>]*>[\s\S]*class="step-content"[\s\S]*id="cancelReview"[\s\S]*id="reviewStatus"[\s\S]*class="action-buttons"[\s\S]*id="backButton"[\s\S]*id="confirmButton"/,
    );
    expect(html).not.toContain("global-actions");
    expect(styles).toContain("overflow: hidden");
    expect(styles).toContain(".step-content");
    expect(styles).not.toMatch(/\.transaction-list\s*\{[^}]*overflow:\s*auto/s);
    expect(styles).toMatch(/\.starting-value[\s\S]*span:last-child\s*\{\s*text-align:\s*left/s);
    expect(html).toMatch(
      /class="actions"[\s\S]*id="cancelDetails"[\s\S]*id="status"[\s\S]*id="nextButton"/,
    );
    expect(html).toMatch(
      /class="actions"[\s\S]*id="cancelReview"[\s\S]*id="reviewStatus"[\s\S]*id="backButton"[\s\S]*id="confirmButton"/,
    );
    expect(html).not.toContain("successStep");
    expect(html).toMatch(/id="confirmButton"[\s\S]*id="closeButton"/);
    expect(styles).toMatch(
      /\.actions\s*\{[^}]*grid-template-columns:\s*minmax\(0, 1fr\) auto minmax\(0, 1fr\)/s,
    );
  });

  it("places static opening values in the left column and statement inputs in the right column", () => {
    const html = readFileSync(
      new URL("./AccountReconciliationDialog.html", import.meta.url),
      "utf8",
    );
    expect(html).toMatch(
      /class="statement-column statement-column--opening"[\s\S]*>Statement Opening Date<\/span>[\s\S]*id="previousDate"[\s\S]*>Statement Opening Balance<\/span>[\s\S]*id="previousBalance"/,
    );
    expect(html).toMatch(
      /class="statement-column statement-column--statement"[\s\S]*id="statementDate"[\s\S]*id="closingBalance"/,
    );
    expect(html).not.toMatch(
      />Previous statement date<|>Account opening balance date<|>Previous closing balance<|>Account opening balance<\/span>/,
    );
  });

  it("uses a prominent account heading and explicitly labels the statement closing date", () => {
    const html = readFileSync(
      new URL("./AccountReconciliationDialog.html", import.meta.url),
      "utf8",
    );
    const styles = readFileSync(
      new URL("./AccountReconciliationDialog.scss", import.meta.url),
      "utf8",
    );
    expect(html).toMatch(/<h1[^>]*id="reviewAccount"/);
    expect(html).toMatch(/Statement Closing Date[\s\S]*id="reviewDate"/);
    expect(styles).toMatch(/\.review-heading\s*\{[^}]*flex-direction:\s*column/s);
  });

  it("separates balance summary columns while retaining single-column spacing on narrow screens", () => {
    const styles = readFileSync(
      new URL("./AccountReconciliationDialog.scss", import.meta.url),
      "utf8",
    );
    expect(styles).toMatch(/\.balance-summary\s*\{[^}]*column-gap:\s*2rem/s);
    expect(styles).toMatch(
      /\.balance-summary[\s\S]*> div\s*\{[^}]*grid-template-columns:\s*max-content max-content/s,
    );
    expect(styles).not.toMatch(
      /\.balance-summary[\s\S]*> div\s*\{[^}]*justify-content:\s*space-between/s,
    );
    expect(styles).toMatch(/@media[\s\S]*\.balance-summary[\s\S]*row-gap:\s*0\.75rem/s);
  });

  it("calculates the review balance and difference when a transaction is excluded", () => {
    calls[0].success?.({
      today: "2026-12-15",
      accounts: [
        {
          accountId: "a1",
          label: "Checking",
          openingBalanceDate: "2026-01-01",
          openingBalanceCents: 100000,
          accountClass: "Asset",
          previousStatement: null,
        },
      ],
    });
    elements.account.value = "a1";
    elements.account.listeners.change({ preventDefault: vi.fn() });
    elements.statementDate.value = "2026-02-01";
    elements.closingBalance.value = "1010.00";
    elements.nextButton.listeners.click({ preventDefault: vi.fn() });
    calls[1].success?.({
      openingBalanceDate: "2026-01-01",
      openingBalanceCents: 100000,
      closingBalanceCents: 101000,
      accountClass: "Asset",
      transactions: [
        {
          transactionId: "t1",
          date: "2026-01-15",
          description: "Groceries",
          source: "Plaid",
          checkNumber: "",
          amountCents: 1000,
        },
      ],
    });

    expect(elements.openingBalance.textContent).toBe("$1,000.00");
    expect(elements.statementBalance.textContent).toBe("$1,010.00");
    expect(elements.activityTotal.textContent).toBe("$10.00");
    expect(elements.calculatedBalance.textContent).toBe("$1,010.00");
    expect(elements.difference.textContent).toBe("$0.00");
    expect(elements.confirmButton.disabled).toBe(false);
    expect(elements.transactionList.options[0].options[2].textContent).toBe("$10.00");

    const checkbox = elements.transactionList.options[0].options[0];
    checkbox.checked = false;
    checkbox.listeners.change({ preventDefault: vi.fn() });
    expect(elements.calculatedBalance.textContent).toBe("$1,000.00");
    expect(elements.difference.textContent).toBe("-$10.00");
    expect(elements.confirmButton.disabled).toBe(true);
  });

  it("confirms only the selected transaction IDs and displays the completion state", () => {
    calls[0].success?.({
      today: "2026-12-15",
      accounts: [
        {
          accountId: "a1",
          label: "Checking",
          openingBalanceDate: "2026-01-01",
          openingBalanceCents: 100000,
          accountClass: "Asset",
          previousStatement: null,
        },
      ],
    });
    elements.account.value = "a1";
    elements.account.listeners.change({ preventDefault: vi.fn() });
    elements.statementDate.value = "2026-02-01";
    elements.closingBalance.value = "1010.00";
    elements.nextButton.listeners.click({ preventDefault: vi.fn() });
    calls[1].success?.({
      openingBalanceDate: "2026-01-01",
      openingBalanceCents: 100000,
      closingBalanceCents: 101000,
      accountClass: "Asset",
      transactions: [
        {
          transactionId: "t1",
          date: "2026-01-15",
          description: "Groceries",
          source: "Plaid",
          checkNumber: "",
          amountCents: 1000,
        },
      ],
    });
    elements.confirmButton.listeners.click({ preventDefault: vi.fn() });

    expect(calls[2]).toMatchObject({
      method: "confirmReconciliation",
      args: [
        {
          statement: { accountId: "a1", statementDate: "2026-02-01", closingBalance: "1010.00" },
          includedTransactionIds: ["t1"],
        },
      ],
    });
    calls[2].success?.({ status: "reconciled", statementDate: "2026-02-01", transactionCount: 1 });
    expect(elements.stepTwo.hidden).toBe(false);
    expect(elements.confirmButton.hidden).toBe(true);
    expect(elements.closeButton.hidden).toBe(false);
    expect(elements.reviewStatus.textContent).toBe("Reconciled 1 transactions for 2026-02-01.");
    expect(elements.backButton.disabled).toBe(true);
    expect(elements.cancelDetails.disabled).toBe(true);
    expect(elements.cancelReview.disabled).toBe(true);
    expect(elements.nextButton.disabled).toBe(true);
    expect(elements.transactionList.options[0].options[0].disabled).toBe(true);
  });

  it("restores transaction selection after a pre-write failure", () => {
    calls[0].success?.({
      today: "2026-12-15",
      accounts: [
        {
          accountId: "a1",
          label: "Checking",
          openingBalanceDate: "2026-01-01",
          openingBalanceCents: 100000,
          accountClass: "Asset",
          previousStatement: null,
        },
      ],
    });
    elements.account.value = "a1";
    elements.account.listeners.change({ preventDefault: vi.fn() });
    elements.statementDate.value = "2026-02-01";
    elements.closingBalance.value = "1010.00";
    elements.nextButton.listeners.click({ preventDefault: vi.fn() });
    calls[1].success?.({
      openingBalanceDate: "2026-01-01",
      openingBalanceCents: 100000,
      closingBalanceCents: 101000,
      accountClass: "Asset",
      transactions: [
        {
          transactionId: "t1",
          date: "2026-01-15",
          description: "Groceries",
          source: "Plaid",
          checkNumber: "",
          amountCents: 1000,
        },
      ],
    });
    elements.confirmButton.listeners.click({ preventDefault: vi.fn() });
    calls[2].success?.({ status: "failed", message: "No changes made." });

    expect(elements.transactionList.options[0].options[0].disabled).toBe(false);
    expect(elements.confirmButton.disabled).toBe(false);
  });
});
