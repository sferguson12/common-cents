import { describe, expect, it, vi } from "vitest";
import { makeSpreadsheetBootstrapEngineEnvironment } from "../shared/testing/testHarness";

const { serverGlobals } = makeSpreadsheetBootstrapEngineEnvironment();
const installFormulas = serverGlobals.installFormulas_ as (
  definition: {
    tabs: Array<{ id: string; columns: Array<{ id: string; header: string }> }>;
    formulas: Array<{
      id: string;
      target: { tabId: string; a1: string };
      formula: string;
      notation: "A1" | "R1C1";
      coverage: "cell" | "seedRows" | "allocatedDataRows";
    }>;
  },
  plan: {
    createdTabs: string[];
    addedColumns: Record<string, Array<{ id: string; number: number }>>;
    sheets: Record<string, object>;
  },
) => void;

describe("bootstrap Formulas operation", () => {
  it("installs a configured A1 formula on a newly created tab", () => {
    const setFormula = vi.fn();
    const sheet = { getRange: vi.fn(() => ({ setFormula })) };
    const layout = { getLastRow: () => 1 };

    installFormulas(
      {
        tabs: [
          { id: "tab-layout", columns: [] },
          { id: "transactions", columns: [] },
        ],
        formulas: [
          {
            id: "first-cell",
            target: { tabId: "transactions", a1: "B2" },
            formula: "=1+1",
            notation: "A1",
            coverage: "cell",
          },
        ],
      },
      {
        createdTabs: ["transactions"],
        addedColumns: {},
        sheets: { "tab-layout": layout, transactions: sheet },
      },
    );

    expect(sheet.getRange).toHaveBeenCalledWith("B2");
    expect(setFormula).toHaveBeenCalledWith("=1+1");
  });
});
