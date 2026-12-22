import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type FakeElement = {
  value: string;
  disabled: boolean;
  textContent: string | null;
  className: string;
  listeners: Record<string, (...args: unknown[]) => void>;
  addEventListener: (type: string, listener: (...args: unknown[]) => void) => void;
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
    addEventListener(type, listener) {
      this.listeners[type] = listener;
    },
  };
}

describe("AddIncomeSource dialog", () => {
  let form: FakeElement & { reportValidity: ReturnType<typeof vi.fn> };
  let elements: Record<string, FakeElement>;
  let calls: ScriptCall[];
  let close: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    vi.resetModules();
    elements = {
      name: makeElement("Paycheck"),
      accountNumber: makeElement("00001234"),
      institution: makeElement("Employer"),
      submitButton: makeElement(),
      cancelButton: makeElement(),
      status: makeElement(),
    };
    form = Object.assign(makeElement(), { reportValidity: vi.fn(() => true) });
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
      createIncomeSource(data: unknown) {
        calls[calls.length - 1].method = "createIncomeSource";
        calls[calls.length - 1].args = [data];
      },
    };
    vi.stubGlobal("document", {
      getElementById: (id: string) => (id === "incomeSourceForm" ? form : (elements[id] ?? null)),
    });
    vi.stubGlobal("google", { script: { host: { close }, run: runner } });

    await import("./AddIncomeSource");
  });

  afterEach(() => vi.unstubAllGlobals());

  function submit(): void {
    form.listeners.submit?.({ preventDefault: vi.fn() });
  }

  it("submits only the three text fields and disables controls while pending", () => {
    submit();

    expect(calls[0].method).toBe("createIncomeSource");
    expect(calls[0].args).toEqual([
      { name: "Paycheck", accountNumber: "00001234", institution: "Employer" },
    ]);
    expect(elements.submitButton.disabled).toBe(true);
    expect(elements.cancelButton.disabled).toBe(true);
    expect(elements.status.textContent).toBe("Adding income source…");
  });

  it("keeps inputs and offers Close after confirmed creation", () => {
    submit();
    calls[0].success?.({ status: "created", message: "Income source added.", id: "id-1" });

    expect(elements.status.textContent).toBe("Income source added.");
    expect(elements.status.className).toBe("success");
    expect(elements.submitButton.disabled).toBe(true);
    expect(elements.cancelButton.textContent).toBe("Close");
    expect(form.reportValidity).toHaveBeenCalledOnce();
  });

  it("retains values and allows correction after a failed result", () => {
    submit();
    calls[0].success?.({
      status: "failed",
      message: "Creation may be incomplete; review both sheets.",
    });

    expect(elements.status.textContent).toBe("Creation may be incomplete; review both sheets.");
    expect(elements.status.className).toBe("error");
    expect(elements.submitButton.disabled).toBe(false);
    expect(elements.name.value).toBe("Paycheck");
    expect(elements.accountNumber.value).toBe("00001234");
  });

  it("does not submit when native validation fails", () => {
    form.reportValidity.mockReturnValue(false);
    submit();

    expect(calls).toHaveLength(0);
  });

  it("reports transport failures as potentially incomplete and retains values", () => {
    submit();
    calls[0].failure?.(new Error("transport error"));

    expect(elements.status.className).toBe("error");
    expect(elements.status.textContent).toContain("may be incomplete");
    expect(elements.status.textContent).toContain("Accounts");
    expect(elements.status.textContent).toContain("Paycheck Setup");
    expect(elements.submitButton.disabled).toBe(false);
  });

  it("closes only when Cancel or post-success Close is activated", () => {
    elements.cancelButton.listeners.click?.();
    expect(close).toHaveBeenCalledOnce();
  });
});
