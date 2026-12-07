import { describe, expect, it } from "vitest";
import { makeSpreadsheetBootstrapEngineEnvironment } from "../shared/testing/testHarness";

const { serverGlobals } = makeSpreadsheetBootstrapEngineEnvironment();
const preflightWorkbook = serverGlobals.preflightWorkbook_ as (
  definition: { revision: string },
  spreadsheet: { getId: () => string },
  properties: { getProperty: () => string | null },
) => { changed: boolean; fresh: boolean; revisionChanged: boolean };

describe("bootstrap Preflight operation", () => {
  it("skips workbook reads when the recorded revision is current", () => {
    const getSheetById = () => {
      throw new Error("Preflight should not resolve sheets for an unchanged revision.");
    };
    const result = preflightWorkbook(
      { revision: "current" },
      { getId: () => "spreadsheet-1", getSheetById } as { getId: () => string },
      {
        getProperty: () =>
          JSON.stringify({
            spreadsheetId: "spreadsheet-1",
            revision: "current",
            tabs: { transactions: { sheetId: 42 } },
          }),
      },
    );

    expect(result).toMatchObject({ changed: false, fresh: false, revisionChanged: false });
  });
});
