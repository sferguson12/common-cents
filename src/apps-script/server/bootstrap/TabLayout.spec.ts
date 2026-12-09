import { describe, expect, it, vi } from "vitest";
import { makeSpreadsheetBootstrapEngineEnvironment } from "../shared/testing/testHarness";

const { serverGlobals } = makeSpreadsheetBootstrapEngineEnvironment();
const installMappings = serverGlobals.installMappings_ as (
  definition: {
    tabs: Array<{ id: string; name: string; columns: Array<{ id: string; header: string }> }>;
  },
  plan: {
    sheets: Record<
      string,
      {
        getLastRow?: () => number;
        getName?: () => string;
        getRange?: (...args: number[]) => { setValues: (rows: string[][]) => void };
      }
    >;
  },
) => void;

describe("bootstrap Tab Layout operation", () => {
  it("writes mappings for configured columns in one range", () => {
    const setValues = vi.fn();
    const layout = {
      getLastRow: () => 1,
      getRange: vi.fn(() => ({ setValues })),
    };
    const transactionSheet = { getName: () => "Transactions" };

    installMappings(
      {
        tabs: [
          { id: "tab-layout", name: "Tab Layout", columns: [] },
          {
            id: "transactions",
            name: "Transactions",
            columns: [
              { id: "date", header: "Date" },
              { id: "amount", header: "Amount" },
            ],
          },
        ],
      },
      { sheets: { "tab-layout": layout, transactions: transactionSheet } },
    );

    expect(layout.getRange).toHaveBeenCalledOnce();
    expect(layout.getRange).toHaveBeenCalledWith(2, 1, 2, 4);
    expect(setValues).toHaveBeenCalledWith([
      ["transactions", "Transactions", "date", "Date"],
      ["transactions", "Transactions", "amount", "Amount"],
    ]);
  });
});
