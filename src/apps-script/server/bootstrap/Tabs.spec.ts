import { describe, expect, it, vi } from "vitest";
import { makeSpreadsheetBootstrapEngineEnvironment } from "../shared/testing/testHarness";

const { serverGlobals } = makeSpreadsheetBootstrapEngineEnvironment();
const applyInitialTabOrder = serverGlobals.applyInitialTabOrder_ as (
  definition: { tabOrder: string[] },
  plan: { fresh: boolean; sheets: Record<string, { activate: () => void }> },
  spreadsheet: {
    moveActiveSheet: (index: number) => void;
    setActiveSheet: (sheet: object) => void;
  },
) => void;

describe("bootstrap Tabs operation", () => {
  it("applies configured tab order only to a fresh workbook", () => {
    const first = { activate: vi.fn() };
    const second = { activate: vi.fn() };
    const spreadsheet = { moveActiveSheet: vi.fn(), setActiveSheet: vi.fn() };

    applyInitialTabOrder(
      { tabOrder: ["transactions", "categories"] },
      { fresh: true, sheets: { transactions: first, categories: second } },
      spreadsheet,
    );

    expect(first.activate).toHaveBeenCalledOnce();
    expect(second.activate).toHaveBeenCalledOnce();
    expect(spreadsheet.moveActiveSheet.mock.calls).toEqual([[1], [2]]);
    expect(spreadsheet.setActiveSheet).toHaveBeenCalledWith(first);
  });
});
