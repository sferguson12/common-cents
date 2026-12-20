import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type ElementStub = {
  id: string;
  value: string;
  textContent: string | null;
  className: string;
  required: boolean;
  disabled: boolean;
  checked: boolean;
  options: ElementStub[];
  listeners: Record<string, (event: { preventDefault: () => void }) => void>;
  appendChild: (child: ElementStub) => ElementStub;
  addEventListener: (
    type: string,
    listener: (event: { preventDefault: () => void }) => void,
  ) => void;
  reset?: () => void;
  reportValidity?: () => boolean;
};

type ScriptCall = {
  method?: string;
  args?: unknown[];
  success?: (value: unknown) => void;
  failure?: (error: Error) => void;
};

function makeElement(id: string, value = ""): ElementStub {
  return {
    id,
    value,
    textContent: "",
    className: "",
    required: false,
    disabled: false,
    checked: false,
    options: [],
    listeners: {},
    appendChild(child) {
      this.options.push(child);
      return child;
    },
    addEventListener(type, listener) {
      this.listeners[type] = listener;
    },
  };
}

describe("ManualTransactionDialog", () => {
  let elements: Record<string, ElementStub>;
  let calls: ScriptCall[];
  let close: ReturnType<typeof vi.fn>;
  beforeEach(async () => {
    vi.resetModules();
    calls = [];
    close = vi.fn();
    elements = {
      transactionForm: makeElement("transactionForm"),
      status: makeElement("status"),
      saveButton: makeElement("saveButton"),
      type: makeElement("type", "Withdrawal"),
      date: makeElement("date"),
      amount: makeElement("amount"),
      account: makeElement("account"),
      category: makeElement("category"),
      destinationAccount: makeElement("destinationAccount"),
      destinationCategory: makeElement("destinationCategory"),
      description: makeElement("description"),
      note: makeElement("note"),
      tags: makeElement("tags"),
      checkNumber: makeElement("checkNumber"),
      flaggedForMatching: makeElement("flaggedForMatching", "flag"),
      resetButton: makeElement("resetButton"),
      closeButton: makeElement("closeButton"),
    };
    elements.transactionForm.reset = vi.fn(() => {
      elements.type.value = "Withdrawal";
      elements.date.value = "";
      for (const id of ["amount", "description", "note", "tags", "checkNumber"]) {
        elements[id].value = "";
      }
      elements.account.value = "";
      elements.category.value = "";
      elements.destinationAccount.value = "";
      elements.destinationCategory.value = "";
      elements.flaggedForMatching.value = "flag";
    });
    elements.transactionForm.reportValidity = vi.fn(() => true);
    elements.saveButton.disabled = true;
    const runner = {
      withSuccessHandler(handler: (value: unknown) => void) {
        calls.push({ success: handler });
        return runner;
      },
      withFailureHandler(handler: (error: Error) => void) {
        calls[calls.length - 1].failure = handler;
        return runner;
      },
      getManualTransactionEntryOptions() {
        calls[calls.length - 1].method = "getManualTransactionEntryOptions";
      },
      createManualTransaction(...args: unknown[]) {
        calls[calls.length - 1].method = "createManualTransaction";
        calls[calls.length - 1].args = args;
      },
    };
    const documentStub = {
      getElementById: (id: string) => elements[id] ?? null,
      createElement: (tagName: string) => makeElement(tagName),
    };
    vi.stubGlobal("document", documentStub as unknown as Document);
    vi.stubGlobal("google", { script: { host: { close }, run: runner } });

    await import("./ManualTransactionDialog");
  });

  afterEach(() => vi.unstubAllGlobals());

  it("loads visible choices and uses the workbook date while save is disabled", () => {
    expect(calls[0].method).toBe("getManualTransactionEntryOptions");
    expect(elements.saveButton.disabled).toBe(true);

    calls[0].success?.({
      today: "2026-12-07",
      accounts: [{ id: "checking-id", label: "Checking — Bank" }],
      categories: ["Groceries"],
    });

    expect(elements.date.value).toBe("2026-12-07");
    expect(elements.flaggedForMatching.value).toBe("flag");
    expect(
      elements.account.options.map((option) => [option.value, option.textContent]),
    ).toContainEqual(["checking-id", "Checking — Bank"]);
    expect(elements.category.options.map((option) => option.value)).toContain("Groceries");
    expect(elements.saveButton.disabled).toBe(false);
  });

  it("defaults a blank destination category and preserves a selected destination category", () => {
    calls[0].success?.({ today: "2026-12-07", accounts: [], categories: ["Groceries", "Savings"] });
    const category = elements.category;
    const destinationCategory = elements.destinationCategory;
    expect(elements.destinationAccount.disabled).toBe(true);
    expect(category.required).toBe(true);
    expect(destinationCategory.disabled).toBe(true);
    category.value = "Groceries";
    category.listeners.change({ preventDefault: vi.fn() });
    elements.type.value = "Transfer";
    elements.type.listeners.change({ preventDefault: vi.fn() });

    expect(elements.destinationAccount.required).toBe(true);
    expect(category.required).toBe(true);
    expect(destinationCategory.required).toBe(true);
    expect(elements.destinationAccount.disabled).toBe(false);
    expect(destinationCategory.disabled).toBe(false);
    expect(destinationCategory.value).toBe("Groceries");

    destinationCategory.value = "Groceries";
    elements.destinationAccount.value = "savings-id";
    category.value = "Savings";
    category.listeners.change({ preventDefault: vi.fn() });
    expect(destinationCategory.value).toBe("Groceries");

    elements.type.value = "Withdrawal";
    elements.type.listeners.change({ preventDefault: vi.fn() });
    expect(elements.destinationAccount.value).toBe("savings-id");
    expect(elements.destinationAccount.disabled).toBe(true);
    expect(destinationCategory.required).toBe(false);
    expect(destinationCategory.disabled).toBe(true);
    expect(destinationCategory.value).toBe("Groceries");
  });

  it("submits the selected values and clears transaction fields after success", () => {
    calls[0].success?.({ today: "2026-12-07", accounts: [], categories: [] });
    elements.type.value = "Deposit";
    elements.date.value = "2026-12-06";
    elements.amount.value = "25.00";
    elements.account.value = "checking-id";
    elements.category.value = "Paycheck";
    elements.description.value = "Pay";
    elements.note.value = "Monthly";
    elements.tags.value = "Income";
    elements.checkNumber.value = "0002";

    elements.transactionForm.listeners.submit({ preventDefault: vi.fn() });

    expect(elements.saveButton.disabled).toBe(true);
    expect(calls[1]).toMatchObject({
      method: "createManualTransaction",
      args: [
        {
          type: "Deposit",
          date: "2026-12-06",
          amount: "25.00",
          accountId: "checking-id",
          category: "Paycheck",
          description: "Pay",
          note: "Monthly",
          tags: "Income",
          checkNumber: "0002",
          flaggedForMatching: true,
        },
      ],
    });
    calls[1].success?.({ status: "created", message: "Transaction added.", inserted: 1 });

    expect(elements.status.textContent).toBe("Transaction added.");
    expect(elements.type.value).toBe("Deposit");
    expect(elements.date.value).toBe("2026-12-06");
    expect(elements.amount.value).toBe("");
    expect(elements.category.value).toBe("");
    expect(elements.destinationCategory.value).toBe("");
    expect(elements.description.value).toBe("");
    expect(elements.note.value).toBe("");
    expect(elements.tags.value).toBe("");
    expect(elements.checkNumber.value).toBe("");
    expect(elements.saveButton.disabled).toBe(false);
  });

  it("clears both category selections after a successful transfer", () => {
    calls[0].success?.({ today: "2026-12-07", accounts: [], categories: ["Groceries", "Savings"] });
    elements.type.value = "Transfer";
    elements.account.value = "checking-id";
    elements.destinationAccount.value = "savings-id";
    elements.category.value = "Groceries";
    elements.destinationCategory.value = "Savings";
    elements.type.listeners.change({ preventDefault: vi.fn() });
    elements.transactionForm.listeners.submit({ preventDefault: vi.fn() });

    calls[1].success?.({ status: "created", message: "Transfer added.", inserted: 2 });

    expect(elements.category.value).toBe("");
    expect(elements.destinationCategory.value).toBe("");
  });

  it("retains values on a server error and provides reset and close actions", () => {
    calls[0].success?.({ today: "2026-12-07", accounts: [], categories: [] });
    elements.amount.value = "12.34";
    elements.category.value = "Groceries";
    elements.destinationCategory.value = "Savings";
    elements.description.value = "Keep me";
    elements.flaggedForMatching.value = "dontFlag";
    elements.transactionForm.listeners.submit({ preventDefault: vi.fn() });
    expect(calls[1].args).toMatchObject([{ flaggedForMatching: false }]);
    calls[1].success?.({ status: "failed", message: "Amount is invalid.", inserted: 0 });

    expect(elements.amount.value).toBe("12.34");
    expect(elements.category.value).toBe("Groceries");
    expect(elements.destinationCategory.value).toBe("Savings");
    expect(elements.description.value).toBe("Keep me");
    expect(elements.status.textContent).toBe("Amount is invalid.");
    expect(elements.saveButton.disabled).toBe(false);

    elements.resetButton.listeners.click({ preventDefault: vi.fn() });
    expect(elements.transactionForm.reset).toHaveBeenCalledOnce();
    elements.closeButton.listeners.click({ preventDefault: vi.fn() });
    expect(close).toHaveBeenCalledOnce();
  });
});
