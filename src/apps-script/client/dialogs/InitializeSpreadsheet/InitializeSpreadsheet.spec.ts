import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type FakeElement = {
  disabled: boolean;
  textContent: string | null;
  listeners: Record<string, () => void>;
  addEventListener: (type: string, listener: () => void) => void;
};

type ScriptCall = {
  success?: (value: unknown) => void;
  failure?: () => void;
  method?: string;
  args?: unknown[];
};

function makeElement(): FakeElement {
  return {
    disabled: false,
    textContent: "",
    listeners: {},
    addEventListener(type, listener) {
      this.listeners[type] = listener;
    },
  };
}

describe("InitializeSpreadsheet dialog", () => {
  let initializeButton: FakeElement;
  let cancelButton: FakeElement;
  let statusElement: FakeElement;
  let calls: ScriptCall[];
  let intervals: Array<() => void>;
  let close: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    vi.resetModules();
    initializeButton = makeElement();
    cancelButton = makeElement();
    cancelButton.textContent = "Cancel";
    statusElement = makeElement();
    calls = [];
    intervals = [];
    close = vi.fn();

    const elements: Record<string, FakeElement> = {
      "#initialize": initializeButton,
      "#cancel": cancelButton,
      "#status": statusElement,
    };
    const documentStub = {
      querySelector: (selector: string) => elements[selector] ?? null,
    };
    const windowStub = {
      setInterval: (callback: () => void) => {
        intervals.push(callback);
        return intervals.length;
      },
      clearInterval: vi.fn(),
    };
    const runner = {
      withSuccessHandler(handler: (value: unknown) => void) {
        calls.push({ success: handler });
        return runner;
      },
      withFailureHandler(handler: () => void) {
        calls[calls.length - 1].failure = handler;
        return runner;
      },
      initializeSpreadsheet() {
        calls[calls.length - 1].method = "initializeSpreadsheet";
      },
      getSpreadsheetInitializationStatus() {
        calls[calls.length - 1].method = "getSpreadsheetInitializationStatus";
      },
    };
    const googleStub = { script: { host: { close }, run: runner } };
    vi.stubGlobal("document", documentStub as unknown as Document);
    vi.stubGlobal("window", windowStub as unknown as Window & typeof globalThis);
    vi.stubGlobal("google", googleStub);

    await import("./InitializeSpreadsheet");
  });

  afterEach(() => vi.unstubAllGlobals());

  it("starts initialization and polls the current progress", () => {
    initializeButton.listeners.click();

    expect(initializeButton.disabled).toBe(true);
    expect(cancelButton.disabled).toBe(true);
    expect(statusElement.textContent).toBe("Checking the workbook definition…");
    expect(calls[0].method).toBe("initializeSpreadsheet");
    expect(calls[1].method).toBe("getSpreadsheetInitializationStatus");
    expect(calls[0].args).toBeUndefined();
    expect(calls[1].args).toBeUndefined();
    expect(intervals).toHaveLength(1);

    calls[1].success?.("Creating tabs…");
    expect(statusElement.textContent).toBe("Creating tabs…");
  });

  it("allows retry after a blocked result and closes from Cancel", () => {
    initializeButton.listeners.click();
    calls[0].success?.({ status: "blocked", message: "Resolve the workbook conflict." });

    expect(statusElement.textContent).toBe("Resolve the workbook conflict.");
    expect(initializeButton.disabled).toBe(false);
    expect(cancelButton.disabled).toBe(false);
    expect(cancelButton.textContent).toBe("Cancel");

    cancelButton.listeners.click();
    expect(close).toHaveBeenCalledOnce();
  });

  it("shows a safe failure message and re-enables both buttons", () => {
    initializeButton.listeners.click();
    calls[0].failure?.();

    expect(statusElement.textContent).toBe(
      "Initialization failed. No financial values were included in the error details.",
    );
    expect(initializeButton.disabled).toBe(false);
    expect(cancelButton.disabled).toBe(false);
    expect(cancelButton.textContent).toBe("Cancel");
  });

  it("ignores progress returned after initialization completes", () => {
    initializeButton.listeners.click();
    calls[0].success?.({ status: "created", message: "Spreadsheet initialized." });

    expect(cancelButton.textContent).toBe("close");

    calls[1].success?.("Stale progress");

    expect(statusElement.textContent).toBe("Spreadsheet initialized.");
  });
});
