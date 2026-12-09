import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type FakeElement = {
  id: string;
  value: string;
  textContent: string | null;
  disabled: boolean;
  files?: Array<{ text: () => Promise<string> }> | null;
  children: FakeElement[];
  listeners: Record<string, () => unknown>;
  addEventListener: (type: string, listener: () => unknown) => void;
  appendChild: (child: FakeElement) => FakeElement;
  replaceChildren: () => void;
};

type ScriptCall = {
  method?: string;
  args?: unknown[];
  success?: (result: unknown) => void;
  failure?: (error: Error) => void;
};
type FakeRunner = {
  withSuccessHandler: (handler: (result: unknown) => void) => FakeRunner;
  withFailureHandler: (handler: (error: Error) => void) => FakeRunner;
  getCsvImportOptions: () => void;
  previewCsvImport: (...args: unknown[]) => void;
  importCsvTransactions: (...args: unknown[]) => void;
};

function makeElement(id: string): FakeElement {
  return {
    id,
    value: "",
    textContent: "",
    disabled: false,
    files: null,
    children: [],
    listeners: {},
    addEventListener(type, listener) {
      this.listeners[type] = listener;
    },
    appendChild(child) {
      this.children.push(child);
      return child;
    },
    replaceChildren() {
      this.children = [];
    },
  };
}

describe("CsvImportDialog", () => {
  let elements: Record<string, FakeElement>;
  let calls: ScriptCall[];
  let close: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    vi.resetModules();
    calls = [];
    close = vi.fn();
    elements = Object.fromEntries(
      [
        "account",
        "file",
        "status",
        "summary",
        "previewRows",
        "previewButton",
        "importButton",
        "closeButton",
      ].map((id) => [id, makeElement(id)]),
    );
    elements.previewButton.disabled = true;
    elements.importButton.disabled = true;
    elements.previewRows.replaceChildren();

    const makeRunner = (
      success?: (result: unknown) => void,
      failure?: (error: Error) => void,
    ): FakeRunner => ({
      withSuccessHandler(handler) {
        return makeRunner(handler, failure);
      },
      withFailureHandler(handler) {
        return makeRunner(success, handler);
      },
      getCsvImportOptions() {
        calls.push({ method: "getCsvImportOptions", success, failure });
      },
      previewCsvImport(...args) {
        calls.push({ method: "previewCsvImport", args, success, failure });
      },
      importCsvTransactions(...args) {
        calls.push({ method: "importCsvTransactions", args, success, failure });
      },
    });
    const runner = makeRunner();

    vi.stubGlobal("document", {
      getElementById: (id: string) => elements[id] ?? null,
      createElement: (id: string) => makeElement(id),
    });
    vi.stubGlobal("google", { script: { host: { close }, run: runner } });

    await import("./CsvImportDialog");
    calls[0].success?.({
      accounts: [
        { id: "checking", label: "Checking" },
        { id: "savings", label: "Savings" },
      ],
      message: "",
    });
  });

  afterEach(() => vi.unstubAllGlobals());

  async function previewCsv(): Promise<void> {
    elements.account.value = "checking";
    elements.account.listeners.change();
    elements.file.files = [
      { text: async () => "Date,Description,Amount\n2026-12-01,Coffee,12.50" },
    ];
    await elements.file.listeners.change();
  }

  it("loads accounts and previews CSV rows before enabling import", async () => {
    expect(calls[0].method).toBe("getCsvImportOptions");
    expect(elements.account.children.map(({ value, textContent }) => [value, textContent])).toEqual(
      [
        ["checking", "Checking"],
        ["savings", "Savings"],
      ],
    );
    expect(elements.status.textContent).toBe("");
    expect(elements.previewButton.disabled).toBe(true);

    await previewCsv();

    expect(elements.account.disabled).toBe(true);
    expect(elements.file.disabled).toBe(true);
    expect(calls[1]).toMatchObject({
      method: "previewCsvImport",
      args: ["Date,Description,Amount\n2026-12-01,Coffee,12.50", "checking"],
    });
    calls[1].success?.({
      accountId: "checking",
      rows: [
        {
          line: 2,
          status: "New",
          date: "2026-12-01",
          description: "Coffee",
          amount: 12.5,
          sourceTransactionId: "",
          reason: "",
        },
      ],
      newCount: 1,
      duplicateCount: 0,
      invalidCount: 0,
      canImport: true,
      message: "Confirm to import New rows only.",
    });

    expect(elements.previewRows.children).toHaveLength(1);
    expect(elements.previewRows.children[0].children.map(({ textContent }) => textContent)).toEqual(
      ["2", "New", "2026-12-01", "Coffee", "$12.50", "", ""],
    );
    expect(elements.summary.textContent).toContain("1 New · 0 Duplicate · 0 Invalid.");
    expect(elements.importButton.disabled).toBe(false);
    expect(elements.account.disabled).toBe(false);
    expect(elements.file.disabled).toBe(false);
  });

  it("disables account and file selection while reading the selected file", async () => {
    let resolveText: (text: string) => void = () => {};
    elements.account.value = "checking";
    elements.file.files = [
      {
        text: () =>
          new Promise((resolve) => {
            resolveText = resolve;
          }),
      },
    ];
    elements.account.listeners.change();
    elements.file.listeners.change();

    const preview = elements.previewButton.listeners.click();
    expect(elements.account.disabled).toBe(true);
    expect(elements.file.disabled).toBe(true);

    resolveText("Date,Description,Amount\n2026-12-01,Coffee,12.50");
    await preview;
    expect(calls[1].method).toBe("previewCsvImport");
    expect(elements.account.disabled).toBe(true);
    expect(elements.file.disabled).toBe(true);

    calls[1].success?.({
      accountId: "checking",
      rows: [],
      newCount: 0,
      duplicateCount: 0,
      invalidCount: 0,
      canImport: false,
      message: "There are no New rows to import.",
    });
    expect(elements.account.disabled).toBe(false);
    expect(elements.file.disabled).toBe(false);
  });

  it("previews again when the account or file changes", async () => {
    await previewCsv();
    calls[1].success?.({
      accountId: "checking",
      rows: [],
      newCount: 0,
      duplicateCount: 0,
      invalidCount: 0,
      canImport: false,
      message: "There are no New rows to import.",
    });

    elements.account.value = "savings";
    await elements.account.listeners.change();
    expect(calls[2]).toMatchObject({
      method: "previewCsvImport",
      args: ["Date,Description,Amount\n2026-12-01,Coffee,12.50", "savings"],
    });
    calls[2].success?.({
      accountId: "savings",
      rows: [],
      newCount: 0,
      duplicateCount: 0,
      invalidCount: 0,
      canImport: false,
      message: "There are no New rows to import.",
    });

    const updatedCsv = "Date,Description,Amount\n2026-12-02,Books,20.00";
    elements.file.files = [{ text: async () => updatedCsv }];
    await elements.file.listeners.change();
    expect(calls[3]).toMatchObject({ method: "previewCsvImport", args: [updatedCsv, "savings"] });
  });

  it("reenables the account and file controls when preview fails", async () => {
    await previewCsv();
    expect(elements.account.disabled).toBe(true);
    expect(elements.file.disabled).toBe(true);

    calls[1].failure?.(new Error("Preview failed."));

    expect(elements.status.textContent).toBe("Preview failed.");
    expect(elements.account.disabled).toBe(false);
    expect(elements.file.disabled).toBe(false);
    expect(elements.previewButton.disabled).toBe(false);
    expect(elements.importButton.disabled).toBe(true);
  });

  it("imports only after preview confirmation and clears selections after success", async () => {
    await previewCsv();
    calls[1].success?.({
      accountId: "checking",
      rows: [],
      newCount: 1,
      duplicateCount: 0,
      invalidCount: 0,
      canImport: true,
      message: "Confirm to import New rows only.",
    });
    elements.importButton.listeners.click();

    expect(calls[2]).toMatchObject({
      method: "importCsvTransactions",
      args: ["Date,Description,Amount\n2026-12-01,Coffee,12.50", "checking"],
    });
    calls[2].success?.({
      status: "failed",
      inserted: 0,
      skipped: 0,
      message: "Import failed.",
    });
    expect(elements.status.textContent).toBe("Import failed.");
    expect(elements.file.value).toBe("");
    expect(elements.account.value).toBe("checking");
    expect(elements.importButton.disabled).toBe(false);

    elements.importButton.listeners.click();
    expect(calls[3]).toMatchObject({
      method: "importCsvTransactions",
      args: ["Date,Description,Amount\n2026-12-01,Coffee,12.50", "checking"],
    });
    calls[3].success?.({
      status: "created",
      inserted: 1,
      skipped: 0,
      message: "Imported 1 transaction.",
    });

    expect(elements.status.textContent).toBe("Imported 1 transaction.");
    expect(elements.file.value).toBe("");
    expect(elements.account.value).toBe("");
    expect(elements.importButton.disabled).toBe(true);
    expect(close).not.toHaveBeenCalled();
  });
});
