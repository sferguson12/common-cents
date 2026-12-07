import { describe, expect, it, vi } from "vitest";
import { makeSpreadsheetBootstrapEngineEnvironment } from "../shared/testing/testHarness";

const { serverGlobals } = makeSpreadsheetBootstrapEngineEnvironment();
const writeRowsInBatch = serverGlobals.writeRowsInBatch_ as (
  sheet: {
    getRange: (
      firstRow: number,
      firstColumn: number,
      rowCount: number,
      columnCount: number,
    ) => { setValues: (rows: Array<Array<string | number | boolean | null>>) => void };
  },
  firstRow: number,
  firstColumn: number,
  rows: Array<Array<string | number | boolean | null>>,
) => void;

describe("bootstrap Utilities", () => {
  it("writes initialized rows through one range", () => {
    const range = { setValues: vi.fn() };
    const getRange = vi.fn(() => range);

    writeRowsInBatch({ getRange }, 2, 1, [
      ["Food", "Expenses"],
      ["Salary", "Income"],
    ]);

    expect(getRange).toHaveBeenCalledOnce();
    expect(getRange).toHaveBeenCalledWith(2, 1, 2, 2);
    expect(range.setValues).toHaveBeenCalledWith([
      ["Food", "Expenses"],
      ["Salary", "Income"],
    ]);
  });
});
