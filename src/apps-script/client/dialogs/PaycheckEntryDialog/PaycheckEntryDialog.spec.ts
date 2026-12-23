import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Element = {
  value: string;
  disabled: boolean;
  hidden: boolean;
  required: boolean;
  textContent: string | null;
  className: string;
  id: string;
  type: string;
  inputMode: string;
  step: string;
  min: string;
  dataset: Record<string, string>;
  listeners: Record<string, (event?: { preventDefault(): void }) => void>;
  children: Element[];
  classList: { add(...names: string[]): void };
  addEventListener(type: string, listener: (event?: { preventDefault(): void }) => void): void;
  append(...children: Element[]): void;
  replaceChildren(...children: Element[]): void;
  add(child: Element): void;
  querySelector(selector: string): Element | null;
  reportValidity(): boolean;
};
type Call = {
  success?: (value: unknown) => void;
  failure?: (error?: Error) => void;
  method?: string;
  args?: unknown[];
};

function element(): Element {
  const result: Element = {
    value: "",
    disabled: false,
    hidden: false,
    required: false,
    textContent: "",
    className: "",
    id: "",
    type: "text",
    inputMode: "",
    step: "",
    min: "",
    dataset: {},
    listeners: {},
    children: [],
    classList: {
      add(...names) {
        result.className += ` ${names.join(" ")}`;
      },
    },
    addEventListener(type, listener) {
      this.listeners[type] = listener;
    },
    append(...children) {
      this.children.push(...children);
    },
    replaceChildren(...children) {
      this.children = children;
    },
    add(child) {
      this.children.push(child);
    },
    querySelector(selector) {
      for (const child of this.children) {
        if (selector === `[data-row="${child.dataset.row}"]`) return child;
        const nested = child.querySelector(selector);
        if (nested) return nested;
      }
      return null;
    },
    reportValidity() {
      return true;
    },
  };
  return result;
}

describe("PaycheckEntryDialog", () => {
  let nodes: Record<string, Element>;
  let calls: Call[];

  beforeEach(async () => {
    vi.resetModules();
    nodes = Object.fromEntries(
      [
        "paycheckForm",
        "account",
        "fields",
        "netPayRow",
        "netPay",
        "calculationStatus",
        "status",
        "submitButton",
        "cancelButton",
      ].map((id) => [id, element()]),
    );
    calls = [];
    const runner = {
      withSuccessHandler(handler: (value: unknown) => void) {
        calls.push({ success: handler });
        return runner;
      },
      withFailureHandler(handler: (error?: Error) => void) {
        calls[calls.length - 1].failure = handler;
        return runner;
      },
      getPaycheckEntryOptions() {
        calls[calls.length - 1].method = "getPaycheckEntryOptions";
      },
      getPaycheckSetup(id: string) {
        calls[calls.length - 1].method = "getPaycheckSetup";
        calls[calls.length - 1].args = [id];
      },
      createPaycheck(input: unknown) {
        calls[calls.length - 1].method = "createPaycheck";
        calls[calls.length - 1].args = [input];
      },
    };
    vi.stubGlobal("document", {
      getElementById: (id: string) => nodes[id],
      createElement: () => element(),
    });
    vi.stubGlobal("Option", function (this: Element, label: string, value: string) {
      this.textContent = label;
      this.value = value;
    } as unknown as typeof Option);
    vi.stubGlobal("google", { script: { host: { close: vi.fn() }, run: runner } });
    await import("./PaycheckEntryDialog");
  });

  afterEach(() => vi.unstubAllGlobals());

  it("loads the source setup and previews exact-cent Net Pay from configured currency rows", () => {
    expect(calls[0].method).toBe("getPaycheckEntryOptions");
    calls[0].success?.({ accounts: [{ id: "source-1", label: "Paycheck — Employer" }] });
    nodes.account.value = "source-1";
    nodes.account.listeners.change?.();
    expect(calls[1]).toMatchObject({ method: "getPaycheckSetup", args: ["source-1"] });
    calls[1].success?.([
      { setupRow: 4, lineItem: "Gross Pay", type: "Income", valueType: "Currency", required: true },
      {
        setupRow: 5,
        lineItem: "Federal Tax",
        type: "Deduction",
        valueType: "Currency",
        required: true,
      },
      {
        setupRow: 6,
        lineItem: "Net Pay",
        type: "Deduction",
        valueType: "Currency",
        required: false,
      },
    ]);
    const gross = nodes.fields.querySelector('[data-row="4"]')!;
    const tax = nodes.fields.querySelector('[data-row="5"]')!;
    gross.value = "0.30";
    gross.listeners.input?.();
    tax.value = "0.10";
    tax.listeners.input?.();
    expect(nodes.netPay.value).toBe("$0.20");
    expect(nodes.netPayRow.hidden).toBe(false);
    expect(nodes.submitButton.disabled).toBe(false);
    nodes.paycheckForm.listeners.submit?.({ preventDefault: vi.fn() });
    expect(calls[2]).toMatchObject({
      method: "createPaycheck",
      args: [
        {
          accountId: "source-1",
          values: [
            { setupRow: 4, value: "$0.30" },
            { setupRow: 5, value: "$0.10" },
          ],
        },
      ],
    });
    expect(nodes.cancelButton.disabled).toBe(true);
    calls[2].success?.({ status: "created", message: "Paycheck created.", inserted: 3 });
    expect(nodes.cancelButton.textContent).toBe("Close");
    expect(nodes.submitButton.disabled).toBe(true);
  });

  it("keeps uncertain-save guidance while clearing corrected calculation errors", () => {
    calls[0].success?.({ accounts: [{ id: "source-1", label: "Paycheck" }] });
    nodes.account.value = "source-1";
    nodes.account.listeners.change?.();
    calls[1].success?.([
      { setupRow: 4, lineItem: "Gross Pay", type: "Income", valueType: "Currency", required: true },
      {
        setupRow: 5,
        lineItem: "Federal Tax",
        type: "Deduction",
        valueType: "Currency",
        required: true,
      },
    ]);
    const gross = nodes.fields.querySelector('[data-row="4"]')!;
    gross.value = "100";
    nodes.fields.querySelector('[data-row="5"]')!.value = "10";
    nodes.paycheckForm.listeners.submit?.({ preventDefault: vi.fn() });
    calls[2].failure?.();
    const guidance = nodes.status.textContent;
    expect(guidance).toContain("may be incomplete");
    gross.value = "invalid";
    gross.listeners.input?.();
    expect(nodes.status.textContent).toBe(guidance);
    expect(nodes.calculationStatus.textContent).toContain("Gross Pay");
    gross.value = "100";
    gross.listeners.input?.();
    expect(nodes.calculationStatus.textContent).toBe("");
    expect(nodes.status.textContent).toBe(guidance);
  });

  it("keeps a completed form locked and formats safe integer cents without dollar rounding", () => {
    calls[0].success?.({ accounts: [{ id: "source-1", label: "Paycheck" }] });
    nodes.account.value = "source-1";
    nodes.account.listeners.change?.();
    calls[1].success?.([
      { setupRow: 4, lineItem: "Gross Pay", type: "Income", valueType: "Currency", required: true },
      { setupRow: 5, lineItem: "Tax", type: "Deduction", valueType: "Currency", required: true },
    ]);
    const gross = nodes.fields.querySelector('[data-row="4"]')!;
    gross.value = "90071992547409.91";
    gross.listeners.blur?.();
    expect(gross.value).toBe("$90,071,992,547,409.91");
    nodes.fields.querySelector('[data-row="5"]')!.value = "0";
    nodes.paycheckForm.listeners.submit?.({ preventDefault: vi.fn() });
    calls[2].success?.({ status: "created", message: "Paycheck created.", inserted: 3 });
    expect(nodes.account.disabled).toBe(true);
    expect(gross.disabled).toBe(true);
    expect(nodes.submitButton.disabled).toBe(true);
    const savedSource = nodes.account.value;
    nodes.account.value = "other";
    nodes.account.listeners.change?.();
    expect(nodes.account.value).toBe("other");
    expect(nodes.account.disabled).toBe(true);
    expect(nodes.fields.querySelector('[data-row="4"]')!.value).toBe("$90,071,992,547,409.91");
    expect(calls).toHaveLength(3);
    expect(savedSource).toBe("source-1");
  });

  it("normalizes deduction forms, blocks negative take-home, and retains values after a failed result", () => {
    calls[0].success?.({
      accounts: [
        { id: "source-1", label: "Paycheck" },
        { id: "source-2", label: "Other" },
      ],
    });
    nodes.account.value = "source-1";
    nodes.account.listeners.change?.();
    calls[1].success?.([
      { setupRow: 4, lineItem: "Gross Pay", type: "Income", valueType: "Currency", required: true },
      { setupRow: 5, lineItem: "Tax", type: "Deduction", valueType: "Currency", required: true },
      { setupRow: 6, lineItem: "Pay Date", type: "", valueType: "Date", required: true },
    ]);
    const gross = nodes.fields.querySelector('[data-row="4"]')!;
    const tax = nodes.fields.querySelector('[data-row="5"]')!;
    gross.value = "100";
    for (const input of ["125", "-125.00", "(125.00)", "($125.00)"]) {
      tax.value = input;
      tax.listeners.blur?.();
      expect(tax.value).toBe("($125.00)");
      expect(nodes.calculationStatus.textContent).toContain("Deductions exceed income");
    }
    nodes.paycheckForm.listeners.submit?.({ preventDefault: vi.fn() });
    expect(calls).toHaveLength(2);
    tax.value = "25";
    tax.listeners.blur?.();
    expect(nodes.netPay.value).toBe("$75.00");
    nodes.fields.querySelector('[data-row="6"]')!.value = "2026-12-22";
    nodes.paycheckForm.listeners.submit?.({ preventDefault: vi.fn() });
    calls[2].success?.({
      status: "failed",
      message: "The group could be incomplete; inspect Transactions.",
    });
    expect(nodes.status.textContent).toContain("inspect Transactions");
    expect(gross.value).toBe("100");
    expect(tax.value).toBe("($25.00)");
    expect(nodes.submitButton.disabled).toBe(false);
  });

  it("replaces editable fields when changing sources before saving", () => {
    calls[0].success?.({
      accounts: [
        { id: "source-1", label: "Paycheck" },
        { id: "source-2", label: "Other" },
      ],
    });
    nodes.account.value = "source-1";
    nodes.account.listeners.change?.();
    calls[1].success?.([
      { setupRow: 4, lineItem: "Gross Pay", type: "Income", valueType: "Currency", required: true },
    ]);
    nodes.fields.querySelector('[data-row="4"]')!.value = "123";
    nodes.account.value = "source-2";
    nodes.account.listeners.change?.();
    expect(nodes.fields.children).toHaveLength(0);
    expect(calls[2]).toMatchObject({ method: "getPaycheckSetup", args: ["source-2"] });
    calls[2].success?.([
      { setupRow: 8, lineItem: "Gross Pay", type: "Income", valueType: "Currency", required: true },
    ]);
    expect(nodes.fields.querySelector('[data-row="8"]')!.value).toBe("");
    expect(nodes.fields.querySelector('[data-row="4"]')).toBeNull();
  });

  it("shows the account-loading error and keeps submission unavailable", () => {
    calls[0].failure?.(new Error("Tab Layout mapping is unavailable."));
    expect(nodes.status.textContent).toBe("Tab Layout mapping is unavailable.");
    expect(nodes.submitButton.disabled).toBe(true);
  });

  it("resets the source and keeps submission unavailable when setup loading fails", () => {
    calls[0].success?.({ accounts: [{ id: "source-1", label: "Paycheck" }] });
    nodes.account.value = "source-1";
    nodes.account.listeners.change?.();

    calls[1].failure?.(new Error("Paycheck setup is unavailable."));

    expect(nodes.account.value).toBe("");
    expect(nodes.account.disabled).toBe(false);
    expect(nodes.fields.children).toHaveLength(0);
    expect(nodes.submitButton.disabled).toBe(true);
    expect(nodes.status.textContent).toBe("Paycheck setup is unavailable.");
  });

  it("matches exact-cent accepted/rejected currency cases and blocks required and negative submissions", () => {
    calls[0].success?.({ accounts: [{ id: "source-1", label: "Paycheck" }] });
    nodes.account.value = "source-1";
    nodes.account.listeners.change?.();
    calls[1].success?.([
      { setupRow: 4, lineItem: "Gross Pay", type: "Income", valueType: "Currency", required: true },
      { setupRow: 5, lineItem: "Tax", type: "Deduction", valueType: "Currency", required: true },
      { setupRow: 6, lineItem: "Pay Date", type: "", valueType: "Date", required: true },
    ]);
    const gross = nodes.fields.querySelector('[data-row="4"]')!;
    const tax = nodes.fields.querySelector('[data-row="5"]')!;
    gross.value = ".30";
    tax.value = "0.10";
    gross.listeners.input?.();
    tax.listeners.input?.();
    expect(nodes.netPay.value).toBe("$0.20");
    tax.value = "0.30";
    tax.listeners.input?.();
    expect(nodes.netPay.value).toBe("$0.00");
    tax.value = "0.31";
    tax.listeners.input?.();
    expect(nodes.calculationStatus.textContent).toContain("Deductions exceed income");
    nodes.paycheckForm.listeners.submit?.({ preventDefault: vi.fn() });
    expect(calls).toHaveLength(2);

    gross.value = "1,00.999";
    gross.listeners.input?.();
    expect(nodes.calculationStatus.textContent).toContain("Gross Pay");
    nodes.paycheckForm.reportValidity = () => false;
    nodes.paycheckForm.listeners.submit?.({ preventDefault: vi.fn() });
    expect(calls).toHaveLength(2);
  });
});
