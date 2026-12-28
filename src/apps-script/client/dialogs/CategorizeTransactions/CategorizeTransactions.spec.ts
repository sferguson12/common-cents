import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type FakeElement = {
  value: string;
  disabled: boolean;
  textContent: string | null;
  className: string;
  type: string;
  onclick: (() => void) | null;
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
    type: "submit",
    onclick: null,
    listeners: {},
    addEventListener(type, listener) {
      this.listeners[type] = listener;
    },
  };
}

describe("Categorize Transactions dialog", () => {
  let form: FakeElement & { reportValidity: ReturnType<typeof vi.fn> };
  let elements: Record<string, FakeElement>;
  let calls: ScriptCall[];
  let close: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    vi.resetModules();
    elements = {
      rows: makeElement("100"),
      runButton: makeElement(),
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
      categorizeTransactions(rowCount: number) {
        calls[calls.length - 1].method = "categorizeTransactions";
        calls[calls.length - 1].args = [rowCount];
      },
    };
    vi.stubGlobal("document", {
      getElementById: (id: string) => (id === "categorizeForm" ? form : (elements[id] ?? null)),
    });
    vi.stubGlobal("google", { script: { host: { close }, run: runner } });

    await import("./CategorizeTransactions");
  });

  afterEach(() => vi.unstubAllGlobals());

  function submit(): void {
    form.listeners.submit?.({ preventDefault: vi.fn() });
  }

  it("submits the requested row count and prevents repeat submissions while running", () => {
    submit();

    expect(calls[0].method).toBe("categorizeTransactions");
    expect(calls[0].args).toEqual([100]);
    expect(elements.runButton.disabled).toBe(true);
    expect(elements.cancelButton.disabled).toBe(true);
    expect(elements.status.textContent).toBe("Scanning transactions…");
  });

  it("changes Run to Done after completion and closes the dialog", () => {
    submit();
    calls[0].success?.({
      status: "completed",
      message: "Scanned 100 rows. Categorized 2 transactions; replaced 1 description.",
      scannedRows: 100,
      categorizedTransactions: 2,
      descriptionsReplaced: 1,
    });

    expect(elements.status.textContent).toContain("Categorized 2 transactions");
    expect(elements.status.className).toBe("success");
    expect(elements.runButton.disabled).toBe(false);
    expect(elements.runButton.textContent).toBe("Done");
    expect(elements.runButton.type).toBe("button");
    expect(elements.cancelButton.disabled).toBe(true);

    elements.runButton.onclick?.();

    expect(close).toHaveBeenCalledOnce();
    expect(calls).toHaveLength(1);
  });

  it("changes Run to Done after a failed request and closes the dialog", () => {
    submit();
    calls[0].failure?.(new Error("request failed"));

    expect(elements.status.className).toBe("error");
    expect(elements.runButton.textContent).toBe("Done");
    expect(elements.runButton.type).toBe("button");
    expect(elements.cancelButton.disabled).toBe(true);

    elements.runButton.onclick?.();

    expect(close).toHaveBeenCalledOnce();
    expect(calls).toHaveLength(1);
  });

  it("does not submit when native validation fails", () => {
    form.reportValidity.mockReturnValue(false);
    submit();
    expect(calls).toHaveLength(0);
  });

  it("closes on Cancel without submitting", () => {
    elements.cancelButton.listeners.click?.();
    expect(close).toHaveBeenCalledOnce();
    expect(calls).toHaveLength(0);
  });
});
