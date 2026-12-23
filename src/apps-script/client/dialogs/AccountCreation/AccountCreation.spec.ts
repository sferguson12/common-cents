import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type FakeOption = { value: string; textContent: string | null };
type FakeElement = {
  value: string;
  disabled: boolean;
  textContent: string | null;
  className: string;
  listeners: Record<string, (...args: unknown[]) => void>;
  options: FakeOption[];
  addEventListener: (type: string, listener: (...args: unknown[]) => void) => void;
  appendChild: (child: FakeOption) => FakeOption;
};
type ScriptCall = {
  success?: (value: unknown) => void;
  failure?: (error?: Error) => void;
  method?: string;
  args?: unknown[];
};

function makeElement(value = ""): FakeElement {
  return {
    value,
    disabled: false,
    textContent: "",
    className: "",
    listeners: {},
    options: [],
    addEventListener(type, listener) {
      this.listeners[type] = listener;
    },
    appendChild(child) {
      this.options.push(child);
      return child;
    },
  };
}

describe("AccountCreation dialog", () => {
  let form: FakeElement & {
    reportValidity: ReturnType<typeof vi.fn>;
    reset: ReturnType<typeof vi.fn>;
  };
  let elements: Record<string, FakeElement>;
  let calls: ScriptCall[];
  let close: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    vi.resetModules();
    elements = {
      name: makeElement("Everyday checking"),
      accountNumber: makeElement("00001234"),
      institution: makeElement("Local Bank"),
      type: makeElement("Checking"),
      source: makeElement("Manual"),
      openingBalanceDate: makeElement("2026-12-01"),
      openingBalance: makeElement("123.45"),
      saveButton: makeElement(),
      closeButton: makeElement(),
      status: makeElement(),
    };
    form = Object.assign(makeElement(), {
      reportValidity: vi.fn(() => true),
      reset: vi.fn(),
    });
    calls = [];
    close = vi.fn();
    const runner = {
      withSuccessHandler(handler: (value: unknown) => void) {
        calls.push({ success: handler });
        return runner;
      },
      withFailureHandler(handler: (error?: Error) => void) {
        calls[calls.length - 1].failure = handler;
        return runner;
      },
      createManualAccount(data: unknown) {
        calls[calls.length - 1].method = "createManualAccount";
        calls[calls.length - 1].args = [data];
      },
      getAccountTypes() {
        calls[calls.length - 1].method = "getAccountTypes";
      },
    };
    vi.stubGlobal("document", {
      getElementById: (id: string) => (id === "accountForm" ? form : (elements[id] ?? null)),
      createElement: () => makeElement(),
    });
    vi.stubGlobal("google", { script: { host: { close }, run: runner } });

    await import("./AccountCreation");
    calls[0].success?.(["Checking", "Savings"]);
    elements.type.value = "Checking";
    elements.type.listeners.change?.();
  });

  afterEach(() => vi.unstubAllGlobals());

  function submit(): void {
    elements.saveButton.listeners.click?.();
    form.listeners.submit?.({ preventDefault: vi.fn() });
  }

  it("loads the available account types into the selection list", () => {
    expect(elements.type.options.map((option) => [option.value, option.textContent])).toEqual([
      ["Checking", "Checking"],
      ["Savings", "Savings"],
    ]);
  });

  it("alphabetizes account type options without changing their values", () => {
    elements.type.options.length = 0;
    calls[0].success?.(["529", "savings", "Checking", "457", "asset"]);

    expect(elements.type.options.map((option) => [option.value, option.textContent])).toEqual([
      ["457", "457"],
      ["529", "529"],
      ["asset", "asset"],
      ["Checking", "Checking"],
      ["savings", "savings"],
    ]);
  });

  it("submits the free-form account number and resets only after success", () => {
    submit();

    expect(elements.saveButton.disabled).toBe(true);
    expect(elements.status.textContent).toBe("Adding account…");
    expect(calls[0].method).toBe("getAccountTypes");
    expect(calls[1].method).toBe("createManualAccount");
    expect(calls[1].args).toEqual([
      {
        name: "Everyday checking",
        accountNumber: "00001234",
        institution: "Local Bank",
        type: "Checking",
        source: "Manual",
        openingBalanceDate: "2026-12-01",
        openingBalance: "123.45",
      },
    ]);

    calls[1].success?.({ status: "created", message: "Account added.", id: "account-id" });

    expect(elements.status.textContent).toBe("Account added.");
    expect(form.reset).toHaveBeenCalledOnce();
    expect(elements.saveButton.disabled).toBe(true);
  });

  it("submits CSV as the selected account source", () => {
    elements.source.value = "CSV";

    submit();

    expect(calls[1].args?.[0]).toMatchObject({ source: "CSV" });
  });

  it("truncates excess opening balance decimals toward zero on input, including paste", () => {
    elements.openingBalance.value = "10.239";
    elements.openingBalance.listeners.input?.({});
    expect(elements.openingBalance.value).toBe("10.23");

    elements.openingBalance.value = "-10.239";
    elements.openingBalance.listeners.input?.({});
    expect(elements.openingBalance.value).toBe("-10.23");

    elements.openingBalance.value = "4.567";
    elements.openingBalance.listeners.input?.({});
    expect(elements.openingBalance.value).toBe("4.56");
  });

  it("retains input and reports prewrite failures", () => {
    submit();
    calls[1].success?.({ status: "failed", message: "Accounts mapping is incomplete." });

    expect(elements.status.textContent).toBe("Accounts mapping is incomplete.");
    expect(elements.status.className).toBe("error");
    expect(form.reset).not.toHaveBeenCalled();
    expect(elements.saveButton.disabled).toBe(false);
    expect(elements.name.value).toBe("Everyday checking");
  });

  it("keeps the dialog open while saving and re-enables Close after failure", () => {
    submit();

    expect(elements.closeButton.disabled).toBe(true);
    expect(close).not.toHaveBeenCalled();

    calls[1].failure?.(new Error("transport error"));

    expect(elements.closeButton.disabled).toBe(false);
    expect(elements.status.textContent).toBe(
      "Account creation failed, please review the Accounts tab.",
    );
    expect(close).not.toHaveBeenCalled();
  });

  it("tells the user to check Accounts after a transport failure", () => {
    submit();
    calls[1].failure?.(new Error("transport error"));

    expect(elements.status.textContent).toBe(
      "Account creation failed, please review the Accounts tab.",
    );
    expect(form.reset).not.toHaveBeenCalled();
    expect(elements.saveButton.disabled).toBe(false);
  });

  it("does not submit when native form validation fails", () => {
    form.reportValidity.mockReturnValue(false);
    form.listeners.submit?.({ preventDefault: vi.fn() });

    expect(calls.filter((call) => call.method === "createManualAccount")).toHaveLength(0);
    expect(elements.saveButton.disabled).toBe(false);
  });
});
