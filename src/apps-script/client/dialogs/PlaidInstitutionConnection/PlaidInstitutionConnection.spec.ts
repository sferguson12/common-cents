import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type FakeElement = {
  value: string;
  disabled: boolean;
  hidden: boolean;
  textContent: string | null;
  className: string;
  href: string;
  listeners: Record<string, (...args: unknown[]) => void>;
  addEventListener: (type: string, listener: (...args: unknown[]) => void) => void;
  removeAttribute: (name: string) => void;
  click: ReturnType<typeof vi.fn>;
};
type ScriptCall = {
  success?: (value: unknown) => void;
  failure?: (error: Error) => void;
  method?: string;
  args?: unknown[];
};

function makeElement(): FakeElement {
  return {
    value: "",
    disabled: false,
    hidden: false,
    textContent: "",
    className: "",
    href: "",
    listeners: {},
    addEventListener(type, listener) {
      this.listeners[type] = listener;
    },
    removeAttribute(name) {
      if (name === "href") this.href = "";
    },
    click: vi.fn(),
  };
}

describe("PlaidInstitutionConnection dialog", () => {
  let elements: Record<string, FakeElement>;
  let calls: ScriptCall[];
  let close: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    vi.resetModules();
    elements = Object.fromEntries(
      ["startButton", "hostedLink", "checkButton", "newSessionButton", "doneButton", "status"].map(
        (id) => [id, makeElement()],
      ),
    );
    elements.hostedLink.hidden = true;
    elements.checkButton.hidden = true;
    elements.newSessionButton.hidden = true;
    elements.doneButton.hidden = true;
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
      startPlaidInstitutionConnection() {
        calls[calls.length - 1].method = "startPlaidInstitutionConnection";
      },
      getPlaidInstitutionConnectionStatus(sessionRef: string) {
        calls[calls.length - 1].method = "getPlaidInstitutionConnectionStatus";
        calls[calls.length - 1].args = [sessionRef];
      },
    };
    vi.stubGlobal("document", { getElementById: (id: string) => elements[id] ?? null });
    vi.stubGlobal("google", { script: { host: { close }, run: runner } });
    await import("./PlaidInstitutionConnection");
  });

  afterEach(() => vi.unstubAllGlobals());

  it("opens Hosted Link only after the owner clicks and checks status only on request", () => {
    elements.startButton.listeners.click?.();
    expect(calls[0].method).toBe("startPlaidInstitutionConnection");
    expect(elements.hostedLink.click).not.toHaveBeenCalled();
    calls[0].success?.({
      hostedLinkUrl: "https://secure.plaid.com/hl/link-session",
      sessionRef: "a".repeat(64),
    });

    expect(elements.hostedLink.href).toBe("https://secure.plaid.com/hl/link-session");
    expect(elements.hostedLink.hidden).toBe(false);
    expect(elements.checkButton.hidden).toBe(false);
    expect(calls).toHaveLength(1);

    elements.checkButton.listeners.click?.();
    expect(calls).toHaveLength(2);
    expect(calls[1].method).toBe("getPlaidInstitutionConnectionStatus");
    expect(calls[1].args).toEqual(["a".repeat(64)]);
  });

  it("keeps the session available after a check error and shows a safe message", () => {
    elements.startButton.listeners.click?.();
    calls[0].success?.({
      hostedLinkUrl: "https://secure.plaid.com/hl/link-session",
      sessionRef: "b".repeat(64),
    });
    elements.checkButton.listeners.click?.();
    calls[1].success?.({
      status: "check_error",
      message: "Could not check the connection. Try again.",
    });

    expect(elements.status.textContent).toBe("Could not check the connection. Try again.");
    expect(elements.checkButton.hidden).toBe(false);
    expect(elements.hostedLink.hidden).toBe(false);
  });

  it("shows the Apps Script failure message and allows the owner to retry", () => {
    elements.startButton.listeners.click?.();
    calls[0].success?.({
      hostedLinkUrl: "https://secure.plaid.com/hl/link-session",
      sessionRef: "f".repeat(64),
    });
    elements.checkButton.listeners.click?.();

    calls[1].failure?.(new Error("Apps Script could not reach the private API."));

    expect(elements.status.textContent).toBe("Apps Script could not reach the private API.");
    expect(elements.status.className).toBe("error");
    expect(elements.checkButton.disabled).toBe(false);
    expect(elements.checkButton.hidden).toBe(false);
  });

  it("shows a completion message and closes only when Done is clicked", () => {
    elements.startButton.listeners.click?.();
    calls[0].success?.({
      hostedLinkUrl: "https://secure.plaid.com/hl/link-session",
      sessionRef: "c".repeat(64),
    });
    elements.checkButton.listeners.click?.();
    calls[1].success?.({ status: "succeeded" });

    expect(elements.status.textContent).toBe("The connection is saved.");
    expect(elements.doneButton.hidden).toBe(false);
    expect(close).not.toHaveBeenCalled();
    elements.doneButton.listeners.click?.();
    expect(close).toHaveBeenCalledOnce();
  });

  it("offers a new session after cancellation or failure", () => {
    elements.startButton.listeners.click?.();
    calls[0].success?.({
      hostedLinkUrl: "https://secure.plaid.com/hl/link-session",
      sessionRef: "d".repeat(64),
    });
    elements.checkButton.listeners.click?.();
    calls[1].success?.({ status: "cancelled" });

    expect(elements.status.textContent).toBe("The connection was cancelled.");
    expect(elements.newSessionButton.hidden).toBe(false);
    expect(elements.checkButton.hidden).toBe(false);

    elements.checkButton.listeners.click?.();
    expect(calls).toHaveLength(3);
    expect(calls[2].method).toBe("getPlaidInstitutionConnectionStatus");
    expect(calls[2].args).toEqual(["d".repeat(64)]);
    calls[2].success?.({ status: "processing" });
    expect(elements.status.textContent).toBe(
      "Plaid reported success. Common Cents is saving the connection. Check again later.",
    );
    expect(elements.checkButton.hidden).toBe(false);
    expect(elements.newSessionButton.hidden).toBe(true);
  });
});
