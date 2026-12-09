import { describe, expect, it, vi } from "vitest";
import { makeSpreadsheetBootstrapEngineEnvironment } from "../shared/testing/testHarness";

const { serverGlobals } = makeSpreadsheetBootstrapEngineEnvironment();
const installFormulas = serverGlobals.installFormulas_ as (
  definition: {
    tabs: Array<{
      id: string;
      initialDataRows?: number;
      columns: Array<{ id: string; header: string }>;
    }>;
    formulas: Array<{
      id: string;
      target: {
        tabId: string;
        columnId?: string;
        rows?: "header" | "setting" | "seedRows" | "allocatedDataRows";
        a1?: string;
      };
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

  it("fills a row-relative formula across the allocated data rows", () => {
    const setFormulasR1C1 = vi.fn();
    const setFormulaR1C1 = vi.fn();
    const formulaRange = {
      getNumRows: () => 3,
      setFormulaR1C1,
      setFormulasR1C1,
    };
    const sheet = {
      getMaxRows: () => 1001,
      getLastColumn: () => 2,
      getRange: vi.fn((row: number, ..._args: number[]) =>
        row === 1 ? { getValues: () => [["Account", "Account ID"]] } : formulaRange,
      ),
    };
    const layout = {
      getLastRow: () => 2,
      getRange: vi.fn(() => ({
        getValues: () => [["csv-imports", "CSV Imports", "accountId", "Account ID"]],
      })),
    };
    const rowFormula =
      '=IF(RC[-1]="","",XLOOKUP(RC[-1],COLUMN_REF("accounts","name"),COLUMN_REF("accounts","accountId"),""))';

    installFormulas(
      {
        tabs: [
          { id: "tab-layout", columns: [] },
          {
            id: "csv-imports",
            initialDataRows: 1000,
            columns: [{ id: "accountId", header: "Account ID" }],
          },
        ],
        formulas: [
          {
            id: "csv-import-account-id",
            target: { tabId: "csv-imports", columnId: "accountId", rows: "allocatedDataRows" },
            formula: rowFormula,
            notation: "R1C1",
            coverage: "allocatedDataRows",
          },
        ],
      },
      {
        createdTabs: ["csv-imports"],
        addedColumns: {},
        sheets: { "tab-layout": layout, "csv-imports": sheet },
      },
    );

    expect(sheet.getRange).toHaveBeenCalledWith(2, 2, 1000, 1);
    expect(setFormulasR1C1).toHaveBeenCalledWith([[rowFormula], [rowFormula], [rowFormula]]);
    expect(setFormulaR1C1).not.toHaveBeenCalled();
  });
});
