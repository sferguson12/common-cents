import { beforeEach, describe, expect, it, vi } from "vitest";
import "./SpreadsheetBootstrapEngine";
import "./SpreadsheetBootstrap";

const bootstrapGlobals = globalThis as Record<string, unknown>;
const initialize = bootstrapGlobals.initializeSpreadsheet as (runId?: string) => {
  status: string;
  message: string;
};
const getStatus = bootstrapGlobals.getSpreadsheetInitializationStatus as (
  runId: string,
) => { runId: string; message: string } | null;
const clearState = bootstrapGlobals.clearCommonCentsBootstrapStateForTesting as () => string;

describe("SpreadsheetBootstrap entry points", () => {
  let properties: Map<string, string>;
  let released: ReturnType<typeof vi.fn>;
  let tryLock: ReturnType<typeof vi.fn>;
  let setProperty: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    properties = new Map();
    released = vi.fn();
    tryLock = vi.fn(() => true);
    setProperty = vi.fn((key: string, value: string) => properties.set(key, value));
    vi.stubGlobal("LockService", {
      getDocumentLock: () => ({ tryLock, releaseLock: released }),
    });
    vi.stubGlobal("PropertiesService", {
      getDocumentProperties: () => ({
        getProperty: (key: string) => properties.get(key) ?? null,
        setProperty,
        deleteProperty: (key: string) => properties.delete(key),
      }),
    });
    vi.stubGlobal("Utilities", { getUuid: () => "generated-run-id" });
    vi.stubGlobal("Logger", { log: vi.fn() });
    vi.stubGlobal("COMMON_CENTS_WORKBOOK_DEFINITION_JSON", "invalid json");
    vi.stubGlobal("COMMON_CENTS_BOOTSTRAP_PROPERTY", "COMMON_CENTS_BOOTSTRAP_RECORD_V1");
  });

  it("returns blocked when the document lock is held", () => {
    tryLock.mockReturnValue(false);

    expect(initialize("run-1")).toEqual({
      status: "blocked",
      message: "Spreadsheet initialization is already running.",
    });
    expect(released).not.toHaveBeenCalled();
    expect(setProperty).not.toHaveBeenCalled();
  });

  it("runs under the lock, records the failure status, and releases the lock", () => {
    const result = initialize("run-1");

    expect(result.status).toBe("blocked");
    expect(result.message).toBe("The packaged workbook definition is not valid JSON.");
    expect(JSON.parse(properties.get("COMMON_CENTS_BOOTSTRAP_STATUS_V1")!)).toEqual({
      runId: "run-1",
      message: result.message,
    });
    expect(released).toHaveBeenCalledOnce();
  });

  it("generates a run ID when the supplied ID is too long and filters status by ID", () => {
    initialize("x".repeat(129));

    expect(getStatus("generated-run-id")).toEqual({
      runId: "generated-run-id",
      message: "The packaged workbook definition is not valid JSON.",
    });
    expect(getStatus("different-run")).toBeNull();
    expect(getStatus("")).toBeNull();
  });

  it("returns null for malformed saved status JSON", () => {
    properties.set("COMMON_CENTS_BOOTSTRAP_STATUS_V1", "{");

    expect(getStatus("run-1")).toBeNull();
  });

  it("clears only bootstrap state and releases the document lock", () => {
    properties.set("COMMON_CENTS_BOOTSTRAP_RECORD_V1", "record");
    properties.set("COMMON_CENTS_BOOTSTRAP_STATUS_V1", "status");
    properties.set("unrelated", "keep");

    expect(clearState()).toBe("Bootstrap state cleared. Managed sheets were not changed.");
    expect(properties.has("COMMON_CENTS_BOOTSTRAP_RECORD_V1")).toBe(false);
    expect(properties.has("COMMON_CENTS_BOOTSTRAP_STATUS_V1")).toBe(false);
    expect(properties.get("unrelated")).toBe("keep");
    expect(released).toHaveBeenCalledOnce();
  });

  it("refuses to clear state when another initialization holds the lock", () => {
    tryLock.mockReturnValue(false);

    expect(clearState).toThrow(
      "Cannot clear bootstrap state while spreadsheet initialization is running.",
    );
    expect(released).not.toHaveBeenCalled();
  });
});
