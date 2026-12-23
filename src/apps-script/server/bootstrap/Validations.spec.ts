import { describe, expect, it, vi } from "vitest";
import { makeSpreadsheetBootstrapEngineEnvironment } from "../shared/testing/testHarness";

const { serverGlobals } = makeSpreadsheetBootstrapEngineEnvironment();
const installValidations = serverGlobals.installValidations_ as (
  definition: {
    tabs: Array<{ id: string; columns: Array<{ id: string; header: string }> }>;
    validations: Array<{
      target: { tabId: string; columnId: string; rows: "openDataRows" };
      criteria: "openRange";
      arguments: [string, string];
      allowInvalid: boolean;
    }>;
    settings: [];
  },
  plan: {
    createdTabs: string[];
    addedColumns: Record<string, Array<{ id: string; number: number }>>;
    sheets: Record<string, object>;
  },
) => void;
const buildValidation = serverGlobals.buildValidation_ as (
  rule: {
    criteria: "list" | "range" | "customFormula" | "checkbox";
    values?: unknown[];
    arguments?: unknown[];
    allowInvalid: boolean;
    helpText?: string;
  },
  definition: object,
  sheets: object,
  layout: object,
) => { build: () => object };

describe("bootstrap Validations operation", () => {
  it("builds a list rule with its configured invalid-input behavior and help text", () => {
    const validation = { build: vi.fn(() => ({ built: true })) };
    const builder = {
      requireValueInList: vi.fn(() => builder),
      setAllowInvalid: vi.fn(() => builder),
      setHelpText: vi.fn(() => builder),
      build: validation.build,
    };
    serverGlobals.SpreadsheetApp = { newDataValidation: () => builder };

    const result = buildValidation(
      {
        criteria: "list",
        values: ["Asset", "Liability"],
        allowInvalid: false,
        helpText: "Choose an account class.",
      },
      {},
      {},
      {},
    );
    result.build();

    expect(builder.requireValueInList).toHaveBeenCalledWith(["Asset", "Liability"], true);
    expect(builder.setAllowInvalid).toHaveBeenCalledWith(false);
    expect(builder.setHelpText).toHaveBeenCalledWith("Choose an account class.");
    expect(validation.build).toHaveBeenCalledOnce();
  });

  it("builds a checkbox validation", () => {
    const builder = {
      requireCheckbox: vi.fn(() => builder),
      requireValueInList: vi.fn(() => builder),
      requireValueInRange: vi.fn(() => builder),
      requireFormulaSatisfied: vi.fn(() => builder),
      setAllowInvalid: vi.fn(() => builder),
      build: vi.fn(() => ({})),
    };
    serverGlobals.SpreadsheetApp = { newDataValidation: () => builder };

    buildValidation({ criteria: "checkbox", allowInvalid: false }, {}, {}, {}).build();

    expect(builder.requireCheckbox).toHaveBeenCalledOnce();
  });

  it("installs an open-ended Type rule against the mapped sorted source", () => {
    let sourceRange = "";
    const builder = {
      requireValueInRange: vi.fn((range: { a1: string }) => {
        sourceRange = range.a1;
        return builder;
      }),
      setAllowInvalid: vi.fn(() => builder),
      build: vi.fn(() => ({ sourceRange })),
    };
    serverGlobals.SpreadsheetApp = { newDataValidation: () => builder };
    const targetRange = { setDataValidation: vi.fn() };
    const accounts = {
      getLastColumn: () => 6,
      getMaxRows: () => 51,
      getRange: vi.fn((...args: unknown[]) =>
        args[0] === 1
          ? {
              getValues: () => [["Name", "Account #", "Account ID", "Institution", "Note", "Type"]],
            }
          : targetRange,
      ),
    };
    const accountTypes = {
      getLastColumn: () => 4,
      getMaxRows: () => 51,
      getRange: vi.fn((...args: unknown[]) =>
        args[0] === 1
          ? { getValues: () => [["Type", "Class", "Managed", "Sorted"]] }
          : { a1: args[0] },
      ),
    };
    const layout = {
      getLastRow: () => 3,
      getRange: vi.fn(() => ({
        getValues: () => [
          ["accounts", "Accounts", "type", "Type"],
          ["account-types", "Account Types", "sortedType", "Sorted"],
        ],
      })),
    };
    serverGlobals.columnNumberToLetters_ = (columnNumber: number) =>
      String.fromCharCode(64 + columnNumber);

    installValidations(
      {
        tabs: [
          { id: "accounts", columns: [{ id: "type", header: "Type" }] },
          { id: "account-types", columns: [{ id: "sortedType", header: "Sorted" }] },
          { id: "settings", columns: [] },
        ],
        validations: [
          {
            target: { tabId: "accounts", columnId: "type", rows: "openDataRows" },
            criteria: "openRange",
            arguments: ["account-types", "sortedType"],
            allowInvalid: false,
          },
        ],
        settings: [],
      },
      {
        createdTabs: ["accounts"],
        addedColumns: {},
        sheets: { accounts, "account-types": accountTypes, settings: {}, "tab-layout": layout },
      },
    );

    expect(accounts.getRange).toHaveBeenCalledWith("F2:F");
    expect(accountTypes.getRange).toHaveBeenCalledWith("D2:D");
    expect(builder.requireValueInRange).toHaveBeenCalledWith({ a1: "D2:D" }, true);
    expect(targetRange.setDataValidation).toHaveBeenCalledWith({ sourceRange: "D2:D" });
  });
});
