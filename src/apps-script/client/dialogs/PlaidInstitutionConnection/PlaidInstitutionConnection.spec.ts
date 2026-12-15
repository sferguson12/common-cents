import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type FakeElement = {
  disabled: boolean;
  hidden: boolean;
  textContent: string | null;
  className: string;
  listeners: Record<string, (...args: unknown[]) => void>;
  addEventListener: (type: string, listener: (...args: unknown[]) => void) => void;
  removeAttribute: (name: string) => void;
};
type ScriptCall = {
  success?: (value: unknown) => void;
  failure?: (error: Error) => void;
  method?: string;
  args?: unknown[];
};

function makeElement(): FakeElement {
  return {
    disabled: false,
    hidden: false,
    textContent: "",
    className: "",
    listeners: {},
    addEventListener(type, listener) {
      this.listeners[type] = listener;
    },
    removeAttribute() {},
  };
}

describe("PlaidInstitutionConnection dialog", () => {
  let elements: Record<string, FakeElement>;
  let calls: ScriptCall[];
  let close: ReturnType<typeof vi.fn>;
  let open: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    vi.resetModules();
    elements = Object.fromEntries(
      [
        "hostedLinkButton",
        "checkButton",
        "newSessionButton",
        "closeButton",
        "doneButton",
        "status",
      ].map((id) => [id, makeElement()]),
    );
    calls = [];
    close = vi.fn();
    open = vi.fn();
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
    vi.stubGlobal("window", { open });
    vi.stubGlobal("google", { script: { host: { close }, run: runner } });
    await import("./PlaidInstitutionConnection");
  });

  afterEach(() => vi.unstubAllGlobals());

  function prepare(index: number, sessionRef = "a".repeat(64)): void {
    calls[index].success?.({
      hostedLinkUrl: `https://secure.plaid.com/hl/session-${index}`,
      sessionRef,
    });
  }

  it("prepares a session on load and keeps actions unavailable until it succeeds", () => {
    expect(calls).toHaveLength(1);
    expect(calls[0].method).toBe("startPlaidInstitutionConnection");
    expect(elements.status.textContent).toBe("Preparing Plaid Hosted Link…");
    expect(elements.hostedLinkButton.disabled).toBe(true);
    expect(elements.checkButton.disabled).toBe(true);
    expect(elements.closeButton.hidden).toBe(false);
    expect(elements.status.hidden).toBe(false);

    prepare(0);

    expect(elements.hostedLinkButton.disabled).toBe(false);
    expect(elements.checkButton.disabled).toBe(true);
    expect(elements.status.textContent).toBe("");
    expect(elements.status.hidden).toBe(true);

    elements.hostedLinkButton.listeners.click?.();
    expect(elements.hostedLinkButton.disabled).toBe(true);
    expect(elements.checkButton.disabled).toBe(false);
  });

  it("opens the active Hosted Link once and disables its button", () => {
    prepare(0);
    elements.hostedLinkButton.listeners.click?.();
    elements.hostedLinkButton.listeners.click?.();

    expect(open).toHaveBeenCalledWith(
      "https://secure.plaid.com/hl/session-0",
      "_blank",
      "noopener,noreferrer",
    );
    expect(open).toHaveBeenCalledOnce();
    expect(elements.hostedLinkButton.disabled).toBe(true);
    expect(elements.checkButton.disabled).toBe(false);
    expect(calls).toHaveLength(1);
  });

  it("retries failed preparation and starts a new session immediately after cancellation", () => {
    calls[0].failure?.(new Error("private API unavailable"));
    expect(elements.status.textContent).toBe(
      "Could not start a connection. Check setup and try again.",
    );
    expect(elements.hostedLinkButton.disabled).toBe(true);
    expect(elements.checkButton.disabled).toBe(true);

    elements.newSessionButton.listeners.click?.();
    expect(calls).toHaveLength(2);
    expect(calls[1].method).toBe("startPlaidInstitutionConnection");
    prepare(1, "b".repeat(64));
    elements.hostedLinkButton.listeners.click?.();
    elements.checkButton.listeners.click?.();
    calls[2].success?.({ status: "cancelled" });
    expect(elements.checkButton.hidden).toBe(false);
    expect(elements.newSessionButton.hidden).toBe(false);

    elements.newSessionButton.listeners.click?.();
    expect(calls).toHaveLength(4);
    expect(calls[3].method).toBe("startPlaidInstitutionConnection");
    expect(elements.hostedLinkButton.disabled).toBe(true);
    open.mockClear();
    elements.hostedLinkButton.listeners.click?.();
    expect(open).not.toHaveBeenCalled();
    prepare(3, "c".repeat(64));
    elements.hostedLinkButton.listeners.click?.();
    expect(open).toHaveBeenCalledWith(
      "https://secure.plaid.com/hl/session-3",
      "_blank",
      "noopener,noreferrer",
    );
  });

  it("shows checking while pending and checks again with the same session reference", () => {
    prepare(0, "d".repeat(64));
    elements.hostedLinkButton.listeners.click?.();
    elements.checkButton.listeners.click?.();
    expect(calls[1].method).toBe("getPlaidInstitutionConnectionStatus");
    expect(calls[1].args).toEqual(["d".repeat(64)]);
    expect(elements.status.textContent).toBe("Checking connection…");
    expect(elements.checkButton.disabled).toBe(true);
    expect(elements.closeButton.hidden).toBe(false);

    calls[1].success?.({ status: "waiting_for_link" });
    expect(elements.status.textContent).toContain("Plaid has not reported a finished session yet");
    expect(elements.checkButton.textContent).toBe("Check again");
    expect(elements.checkButton.disabled).toBe(false);
    elements.checkButton.listeners.click?.();
    expect(calls[2].method).toBe("getPlaidInstitutionConnectionStatus");
    expect(calls[2].args).toEqual(["d".repeat(64)]);
  });

  it("describes processing and allows another manual check", () => {
    prepare(0);
    elements.hostedLinkButton.listeners.click?.();
    elements.checkButton.listeners.click?.();
    calls[1].success?.({ status: "processing" });
    expect(elements.status.textContent).toContain("still saving the connection");
    expect(elements.checkButton.hidden).toBe(false);
  });

  it("confirms success and closes only when Done is clicked", () => {
    prepare(0);
    elements.hostedLinkButton.listeners.click?.();
    elements.checkButton.listeners.click?.();
    calls[1].success?.({ status: "succeeded" });

    expect(elements.status.textContent).toBe("The connection is saved.");
    expect(elements.doneButton.hidden).toBe(false);
    expect(close).not.toHaveBeenCalled();
    elements.doneButton.listeners.click?.();
    expect(close).toHaveBeenCalledOnce();
  });

  it("keeps failed connections available for another check and a new session", () => {
    prepare(0);
    elements.hostedLinkButton.listeners.click?.();
    elements.checkButton.listeners.click?.();
    calls[1].success?.({ status: "failed", reason: "exchange_failed" });

    expect(elements.status.textContent).toContain("could not save the connection");
    expect(elements.checkButton.hidden).toBe(true);
    expect(elements.newSessionButton.hidden).toBe(false);
  });

  it("keeps the session available after unconfirmed, check error, and Apps Script failure", () => {
    prepare(0, "e".repeat(64));
    elements.hostedLinkButton.listeners.click?.();
    elements.checkButton.listeners.click?.();
    calls[1].success?.({ status: "unconfirmed" });
    expect(elements.checkButton.hidden).toBe(false);
    elements.checkButton.listeners.click?.();
    calls[2].success?.({ status: "check_error", message: "Try again later." });
    expect(elements.status.textContent).toBe("Try again later.");
    expect(elements.checkButton.hidden).toBe(false);
    elements.checkButton.listeners.click?.();
    calls[3].failure?.(new Error("Apps Script request failed."));
    expect(elements.status.textContent).toBe("Apps Script request failed.");
    expect(elements.checkButton.disabled).toBe(false);
    expect(elements.checkButton.hidden).toBe(false);
  });

  it("keeps Close available during preparation, checking, and pending states", () => {
    expect(elements.closeButton.hidden).toBe(false);
    elements.closeButton.listeners.click?.();
    expect(close).toHaveBeenCalledOnce();

    close.mockClear();
    prepare(0);
    elements.hostedLinkButton.listeners.click?.();
    elements.checkButton.listeners.click?.();
    expect(elements.closeButton.hidden).toBe(false);
    elements.closeButton.listeners.click?.();
    expect(close).toHaveBeenCalledOnce();
    calls[1].success?.({ status: "waiting_for_link" });
    expect(elements.closeButton.hidden).toBe(false);
  });
});
