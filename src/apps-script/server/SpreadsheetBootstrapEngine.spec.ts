import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { makeSpreadsheetBootstrapEngineEnvironment } from "./shared/testing/testHarness";

const { serverGlobals, runBootstrap } = makeSpreadsheetBootstrapEngineEnvironment();

function packagedDefinition(): { revision: string } {
  const root = new URL("./config/", import.meta.url);
  return JSON.parse(readFileSync(new URL("workbook-definition.json", root), "utf8")) as {
    revision: string;
  };
}

describe("SpreadsheetBootstrapEngine", () => {
  it("composes preflight into an already-initialized result for the current revision", () => {
    const definition = packagedDefinition();
    const record = {
      spreadsheetId: "spreadsheet-1",
      revision: definition.revision,
      tabs: { transactions: { sheetId: 1 } },
    };
    const properties = {
      getProperty: () => JSON.stringify(record),
      setProperty: vi.fn(),
    };
    const spreadsheet = { getId: () => "spreadsheet-1" };
    serverGlobals.SpreadsheetApp = { getActiveSpreadsheet: () => spreadsheet };
    serverGlobals.PropertiesService = { getDocumentProperties: () => properties };

    const result = runBootstrap(JSON.stringify(definition));

    expect(result.status).toBe("already-initialized");
    expect(properties.setProperty).not.toHaveBeenCalled();
  });
});
