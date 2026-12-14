import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type ElementStub = {
  value: string;
  textContent: string | null;
  className: string;
  disabled: boolean;
  children: ElementStub[];
  listeners: Record<string, (event?: { preventDefault: () => void }) => void>;
  appendChild: (child: ElementStub) => ElementStub;
  replaceChildren: (...children: ElementStub[]) => void;
  setAttribute: (name: string, value: string) => void;
  addEventListener: (
    type: string,
    listener: (event?: { preventDefault: () => void }) => void,
  ) => void;
  reportValidity: () => boolean;
};
type Call = {
  method?: string;
  args?: unknown[];
  observedDaysValue?: string;
  success?: (value: unknown) => void;
  failure?: (error: Error) => void;
};

function element(): ElementStub {
  return {
    value: "",
    textContent: "",
    className: "",
    disabled: false,
    children: [],
    listeners: {},
    appendChild(child) {
      this.children.push(child);
      return child;
    },
    replaceChildren(...children) {
      this.children = children;
    },
    setAttribute() {},
    addEventListener(type, listener) {
      this.listeners[type] = listener;
    },
    reportValidity: () => true,
  };
}

describe("TransactionMatchingDialog", () => {
  let elements: Record<string, ElementStub>;
  let calls: Call[];
  let close: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    vi.resetModules();
    elements = Object.fromEntries(
      [
        "count",
        "days",
        "dateRange",
        "status",
        "matches",
        "closeButton",
        "searchButton",
        "applyButton",
      ].map((id) => [id, element()]),
    );
    calls = [];
    close = vi.fn();
    const runner = {
      withSuccessHandler(handler: (value: unknown) => void) {
        calls.push({ success: handler });
        return runner;
      },
      withFailureHandler(handler: (error: Error) => void) {
        calls[calls.length - 1].failure = handler;
        return runner;
      },
      getMatchingDateRange() {
        calls[calls.length - 1].method = "getMatchingDateRange";
      },
      getUnmatchedTransactionCount() {
        calls[calls.length - 1].method = "getUnmatchedTransactionCount";
        calls[calls.length - 1].observedDaysValue = elements.days.value;
      },
      searchTransactionMatches(days: number) {
        calls[calls.length - 1].method = "searchTransactionMatches";
        calls[calls.length - 1].args = [days];
        calls[calls.length - 1].observedDaysValue = elements.days.value;
      },
      applyTransactionMatchDecisions(...args: unknown[]) {
        calls[calls.length - 1].method = "applyTransactionMatchDecisions";
        calls[calls.length - 1].args = args;
      },
    };
    vi.stubGlobal("document", {
      getElementById: (id: string) => elements[id] ?? null,
      createElement: () => element(),
    });
    vi.stubGlobal("google", { script: { run: runner, host: { close } } });
    await import("./TransactionMatchingDialog");
  });

  afterEach(() => vi.unstubAllGlobals());

  it("loads the waiting count, persists a changed range on Search, and shows candidate text safely", () => {
    expect(calls[0].method).toBe("getMatchingDateRange");
    calls[0].success?.(30);
    expect(elements.days.value).toBe("30");
    expect(elements.count.textContent).toBe("Loading unmatched transactions...");
    expect(calls[1]).toMatchObject({
      method: "getUnmatchedTransactionCount",
      observedDaysValue: "30",
    });
    calls[1].success?.(3);
    expect(elements.count.textContent).toBe("3 transactions are waiting for review.");

    elements.days.value = "45";
    elements.searchButton.listeners.click?.({ preventDefault: vi.fn() });
    expect(calls[2]).toMatchObject({ method: "searchTransactionMatches", args: [45] });
    calls[2].success?.({
      status: "searched",
      message: "",
      startDate: "2026-11-01",
      endDate: "2027-01-01",
      pairs: [
        {
          manualTransactionId: "internal-1",
          counterpartTransactionId: "internal-2",
          manualDate: "2026-11-15",
          counterpartDate: "2026-12-01",
          manualDescription: "Planned bill",
          counterpartDescription: "Imported bill",
          account: "Checking",
          amount: -25.5,
          counterpartSource: "CSV",
          checkNumber: "0007",
          fullDescription: "Merchant detail",
        },
        {
          manualTransactionId: "internal-1",
          counterpartTransactionId: "internal-3",
          manualDate: "2026-11-15",
          counterpartDate: "2026-12-03",
          manualDescription: "Planned bill",
          counterpartDescription: "Second imported bill",
          account: "Checking",
          amount: 12.5,
          counterpartSource: "Plaid",
          checkNumber: "",
          fullDescription: "",
        },
      ],
      manualRows: [
        {
          transactionId: "internal-1",
          row: 10,
          metadata: '{"flaggedForMatching":true,"unrelated":"keep"}',
        },
      ],
      counterpartRows: [
        {
          transactionId: "internal-2",
          row: 11,
          source: "CSV",
          sourceTransactionId: "external-2",
          checkNumber: "0007",
          fullDescription: "Merchant detail",
        },
        {
          transactionId: "internal-3",
          row: 12,
          source: "Plaid",
          sourceTransactionId: "external-3",
          checkNumber: "",
          fullDescription: "",
        },
      ],
    });

    expect(elements.dateRange.textContent).toContain("2026-11-01 through 2027-01-01");
    expect(elements.matches.children).toHaveLength(1);
    expect(elements.matches.children[0].children[0].textContent).toContain("Planned bill");
    expect(elements.matches.children[0].children[1].children[0].textContent).toContain("-$25.50");
    expect(elements.matches.children[0].children[2].children[0].textContent).toContain("+$12.50");
    expect(elements.applyButton.disabled).toBe(true);

    const firstChoice = elements.matches.children[0].children[1].children[3];
    const secondChoice = elements.matches.children[0].children[2].children[1];
    firstChoice.value = "approve";
    firstChoice.listeners.change?.();
    secondChoice.value = "reject";
    secondChoice.listeners.change?.();
    expect(elements.applyButton.disabled).toBe(false);

    elements.applyButton.listeners.click?.();
    expect(calls[3].args).toHaveLength(1);
    expect(calls[3].args?.[0]).toMatchObject({
      offers: [
        { manualTransactionId: "internal-1", counterpartTransactionId: "internal-2" },
        { manualTransactionId: "internal-1", counterpartTransactionId: "internal-3" },
      ],
      manualRows: [
        {
          transactionId: "internal-1",
          row: 10,
          metadata: '{"flaggedForMatching":true,"unrelated":"keep"}',
        },
      ],
      counterpartRows: [
        {
          transactionId: "internal-2",
          row: 11,
          sourceTransactionId: "external-2",
          checkNumber: "0007",
          fullDescription: "Merchant detail",
        },
        { transactionId: "internal-3", row: 12 },
      ],
      decisions: [
        {
          manualTransactionId: "internal-1",
          counterpartTransactionId: "internal-2",
          decision: "approve",
        },
        {
          manualTransactionId: "internal-1",
          counterpartTransactionId: "internal-3",
          decision: "reject",
        },
      ],
    });
    expect(calls[3].args?.[0]).not.toHaveProperty("pairs");
    expect(elements.days.disabled).toBe(true);
    expect(firstChoice.disabled).toBe(true);
    expect(secondChoice.disabled).toBe(true);
    calls[3].success?.({ status: "applied", message: "Transaction decisions applied." });
    expect(elements.days.disabled).toBe(true);
    expect(firstChoice.disabled).toBe(true);
    expect(secondChoice.disabled).toBe(true);
  });

  it("disables Search when no transactions are waiting for review", () => {
    calls[0].success?.(30);
    expect(elements.days.value).toBe("30");
    expect(elements.count.textContent).toBe("Loading unmatched transactions...");
    calls[1].success?.(0);

    expect(elements.count.textContent).toBe("0 transactions are waiting for review.");
    expect(elements.searchButton.disabled).toBe(true);
    expect(calls).toHaveLength(2);
  });
});
