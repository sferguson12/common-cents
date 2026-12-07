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
    vi.stubGlobal("WORKBOOK_DEFINITION_JSON", "invalid json");
    vi.stubGlobal("BOOTSTRAP_RECORD_PROPERTY", "BOOTSTRAP_RECORD_V1");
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

    expect(result.status).toBe("failed");
    expect(result.message).toBe("Spreadsheet initialization failed before completion.");
    expect(JSON.parse(properties.get("BOOTSTRAP_STATUS_V1")!)).toEqual({
      runId: "run-1",
      message: "Initialization failed before completion.",
    });
    expect(released).toHaveBeenCalledOnce();
  });

  it("generates a run ID when the supplied ID is too long and filters status by ID", () => {
    initialize("x".repeat(129));

    expect(getStatus("generated-run-id")).toEqual({
      runId: "generated-run-id",
      message: "Initialization failed before completion.",
    });
    expect(getStatus("different-run")).toBeNull();
    expect(getStatus("")).toBeNull();
  });

  it("returns null for malformed saved status JSON", () => {
    properties.set("BOOTSTRAP_STATUS_V1", "{");

    expect(getStatus("run-1")).toBeNull();
  });

});
