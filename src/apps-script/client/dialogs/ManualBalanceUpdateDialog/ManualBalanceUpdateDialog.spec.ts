import { existsSync, readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { transformSync } from "esbuild";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type ElementStub = {
  id: string;
  value: string;
  max: string;
  textContent: string | null;
  className: string;
  disabled: boolean;
  options: ElementStub[];
  listeners: Record<string, (event: { preventDefault: () => void }) => void>;
  appendChild: (child: ElementStub) => ElementStub;
  addEventListener: (
    type: string,
    listener: (event: { preventDefault: () => void }) => void,
  ) => void;
  reportValidity: () => boolean;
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
    max: "",
    textContent: "",
    className: "",
    disabled: false,
    options: [],
    listeners: {},
    appendChild(child) {
      this.options.push(child);
      return child;
    },
    addEventListener(type, listener) {
      this.listeners[type] = listener;
    },
    reportValidity: () => true,
  };
}

describe("ManualBalanceUpdateDialog", () => {
  let elements: Record<string, ElementStub>;
  let calls: ScriptCall[];
  let close: ReturnType<typeof vi.fn>;

  afterEach(() => vi.unstubAllGlobals());

  function loadDialog(): void {
    const runner = {
      withSuccessHandler(handler: (value: unknown) => void) {
        calls.push({ success: handler });
        return runner;
      },
      withFailureHandler(handler: (error: Error) => void) {
        calls[calls.length - 1].failure = handler;
        return runner;
      },
      getManualBalanceEntryOptions() {
        calls[calls.length - 1].method = "getManualBalanceEntryOptions";
      },
      createManualBalanceEntry(...args: unknown[]) {
        calls[calls.length - 1].method = "createManualBalanceEntry";
        calls[calls.length - 1].args = args;
      },
    };
    const documentStub = {
      getElementById: (id: string) => elements[id] ?? null,
      createElement: (tagName: string) => makeElement(tagName),
    };
    const context = createContext({
      document: documentStub,
      google: { script: { host: { close }, run: runner } },
    });
    const sourceFile = new URL("./ManualBalanceUpdateDialog.ts", import.meta.url);
    const source = existsSync(sourceFile)
      ? readFileSync(sourceFile, "utf8").replace(/^export \{\};?\r?\n/, "")
      : "";
    runInContext(transformSync(source, { loader: "ts", target: "es2020" }).code, context, {
      filename: "ManualBalanceUpdateDialog.ts",
    });
  }

  beforeEach(() => {
    calls = [];
    close = vi.fn();
    elements = {
      balanceForm: makeElement("balanceForm"),
      status: makeElement("status"),
      updateButton: makeElement("updateButton"),
      account: makeElement("account"),
      date: makeElement("date", "2026-12-15"),
      balance: makeElement("balance"),
      accountName: makeElement("accountName"),
      accountNumber: makeElement("accountNumber"),
      institution: makeElement("institution"),
      accountClass: makeElement("accountClass"),
      accountType: makeElement("accountType"),
      closeButton: makeElement("closeButton"),
    };
    elements.balanceForm.reportValidity = vi.fn(() => true);
    elements.updateButton.disabled = true;
    elements.date.max = "2026-12-15";
    loadDialog();
  });

  it("loads the options and date once, shows account details, and prevents future dates", () => {
    expect(calls[0].method).toBe("getManualBalanceEntryOptions");
    expect(elements.updateButton.disabled).toBe(true);
    expect(elements.date.value).toBe("2026-12-15");
    expect(elements.date.max).toBe("2026-12-15");
    calls[0].success?.({
      today: "2026-12-15",
      accounts: [
        {
          accountId: "checking-id",
          label: "Checking (0042) - Bank",
          name: "Checking",
          accountNumber: "0042",
          institution: "Bank",
          class: "Asset",
          type: "Checking",
        },
      ],
    });

    expect(elements.date.value).toBe("2026-12-15");
    expect(elements.date.max).toBe("2026-12-15");
    expect(
      elements.account.options.map((option) => [option.value, option.textContent]),
    ).toContainEqual(["checking-id", "Checking (0042) - Bank"]);
    elements.account.value = "checking-id";
    elements.account.listeners.change({ preventDefault: vi.fn() });
    expect(elements.accountName.textContent).toBe("Checking");
    expect(elements.accountNumber.textContent).toBe("0042");
    expect(elements.institution.textContent).toBe("Bank");
    expect(elements.accountClass.textContent).toBe("Asset");
    expect(elements.accountType.textContent).toBe("Checking");
    expect(elements.updateButton.disabled).toBe(false);
  });

  it("preserves a valid date selected before account options finish loading", () => {
    elements.date.value = "2026-12-10";

    calls[0].success?.({
      today: "2026-12-15",
      accounts: [],
    });

    expect(elements.date.value).toBe("2026-12-10");
    expect(elements.date.max).toBe("2026-12-15");
  });

  it("submits the selected account, date, and balance and clears only the balance on success", () => {
    calls[0].success?.({
      today: "2026-12-15",
      accounts: [
        {
          accountId: "checking-id",
          label: "Checking (0042) - Bank",
          name: "Checking",
          accountNumber: "0042",
          institution: "Bank",
          class: "Asset",
          type: "Checking",
        },
      ],
    });
    elements.account.value = "checking-id";
    elements.account.listeners.change({ preventDefault: vi.fn() });
    elements.date.value = "2026-12-10";
    elements.balance.value = "-42.50";

    elements.balanceForm.listeners.submit({ preventDefault: vi.fn() });

    expect(elements.updateButton.disabled).toBe(true);
    expect(calls[1]).toMatchObject({
      method: "createManualBalanceEntry",
      args: [{ accountId: "checking-id", date: "2026-12-10", balance: "-42.50" }],
    });
    calls[1].success?.({
      status: "created",
      message: "Balance recorded.",
      id: "balance-id",
      today: "2026-12-16",
    });
    expect(elements.status.textContent).toBe("Balance recorded.");
    expect(elements.account.value).toBe("");
    expect(elements.accountName.textContent).toBe("");
    expect(elements.accountNumber.textContent).toBe("");
    expect(elements.institution.textContent).toBe("");
    expect(elements.accountClass.textContent).toBe("");
    expect(elements.accountType.textContent).toBe("");
    expect(elements.date.value).toBe("2026-12-16");
    expect(elements.date.max).toBe("2026-12-16");
    expect(elements.balance.value).toBe("");
    expect(elements.updateButton.disabled).toBe(true);
  });

  it("keeps submission disabled when no eligible accounts are available", () => {
    calls[0].success?.({ today: "2026-12-15", accounts: [] });

    expect(elements.status.textContent).toBe("No visible Manual or CSV accounts are available.");
    expect(elements.status.className).toBe("error");
    expect(elements.updateButton.disabled).toBe(true);
  });

  it("shows an option-loading error and leaves the close action available", () => {
    calls[0].failure?.(new Error("Accounts could not be loaded."));

    expect(elements.status.textContent).toBe("Accounts could not be loaded.");
    expect(elements.status.className).toBe("error");
    expect(elements.updateButton.disabled).toBe(true);
    elements.closeButton.listeners.click({ preventDefault: vi.fn() });
    expect(close).toHaveBeenCalledOnce();
  });

  it("keeps submitted values after a write error and can close the dialog", () => {
    calls[0].success?.({
      today: "2026-12-15",
      accounts: [
        {
          accountId: "checking-id",
          label: "Checking",
          name: "Checking",
          accountNumber: "",
          institution: "",
          class: "Asset",
          type: "Checking",
        },
      ],
    });
    elements.account.value = "checking-id";
    elements.account.listeners.change({ preventDefault: vi.fn() });
    elements.date.value = "2026-12-10";
    elements.balance.value = "123.45";
    elements.balanceForm.listeners.submit({ preventDefault: vi.fn() });
    calls[1].success?.({ status: "uncertain", message: "Check Balance History." });

    expect(elements.status.textContent).toBe("Check Balance History.");
    expect(elements.account.value).toBe("checking-id");
    expect(elements.date.value).toBe("2026-12-10");
    expect(elements.balance.value).toBe("123.45");
    expect(elements.updateButton.disabled).toBe(false);
    elements.closeButton.listeners.click({ preventDefault: vi.fn() });
    expect(close).toHaveBeenCalledOnce();
  });

  it("warns the owner to check Balance History when the save call fails", () => {
    calls[0].success?.({
      today: "2026-12-15",
      accounts: [
        {
          accountId: "checking-id",
          label: "Checking",
          name: "Checking",
          accountNumber: "",
          institution: "",
          class: "Asset",
          type: "Checking",
        },
      ],
    });
    elements.account.value = "checking-id";
    elements.account.listeners.change({ preventDefault: vi.fn() });
    elements.date.value = "2026-12-10";
    elements.balance.value = "123.45";
    elements.balanceForm.listeners.submit({ preventDefault: vi.fn() });
    calls[1].failure?.(new Error("Transport failed."));

    expect(elements.status.textContent).toBe(
      "Transport failed. The save may have completed. Check the Balance History tab before submitting again.",
    );
    expect(elements.account.value).toBe("checking-id");
    expect(elements.date.value).toBe("2026-12-10");
    expect(elements.balance.value).toBe("123.45");
    expect(elements.updateButton.disabled).toBe(false);
  });
});
