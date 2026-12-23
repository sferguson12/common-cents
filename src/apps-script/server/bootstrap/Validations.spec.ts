import { describe, expect, it, vi } from "vitest";
import { makeSpreadsheetBootstrapEngineEnvironment } from "../shared/testing/testHarness";

const { serverGlobals } = makeSpreadsheetBootstrapEngineEnvironment();
const installValidations = serverGlobals.installValidations_ as (
  definition: {
    tabs: Array<{ id: string; columns: Array<{ id: string; header: string }> }>;
    validations: Array<{
      id: string;
      target: { tabId: string; columnId?: string; rows?: string; a1?: string };
      criteria: "list" | "range" | "openRange" | "customFormula" | "checkbox";
      values?: unknown[];
      arguments?: unknown[];
      allowInvalid: boolean;
      helpText?: string;
    }>;
    settings: Array<{
      validation?: {
        criteria: "list" | "range" | "openRange" | "customFormula" | "checkbox";
        values?: unknown[];
        arguments?: unknown[];
        allowInvalid: boolean;
      };
    }>;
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
            id: "accounts-type-range",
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
    expect(builder.setAllowInvalid).toHaveBeenCalledWith(false);
    expect(builder.build).toHaveBeenCalledOnce();
    expect(targetRange.setDataValidation).toHaveBeenCalledOnce();
    expect(targetRange.setDataValidation).toHaveBeenCalledWith({ sourceRange: "D2:D" });
  });

  it("applies other criteria to open-ended mapped and fixed targets and keeps setting validation single-cell", () => {
    const builder = {
      requireCheckbox: vi.fn(() => builder),
      requireValueInList: vi.fn(() => builder),
      requireValueInRange: vi.fn(() => builder),
      requireFormulaSatisfied: vi.fn(() => builder),
      setAllowInvalid: vi.fn(() => builder),
      build: vi.fn(() => ({ built: true })),
    };
    serverGlobals.SpreadsheetApp = { newDataValidation: () => builder };
    const makeSheet = (name: string, headers: string[]) => ({
      getName: () => name,
      getLastColumn: () => headers.length,
      getLastRow: () => 3,
      getMaxRows: () => 50,
      getRange: vi.fn((...args: unknown[]) => {
        if (typeof args[0] === "string") {
          return {
            a1: args[0],
            getValues: () => [[headers[0]]],
            setDataValidation: vi.fn(),
          };
        }
        if (args[0] === 1) return { getValues: () => [headers] };
        const range = `${args[0]}:${args[1]}`;
        return {
          a1: range,
          getValues: () => [["Choice"]],
          setDataValidation: vi.fn(),
        };
      }),
    });
    const sheet = makeSheet("Example", ["Name", "Flag", "Choice"]);
    const settings = makeSheet("Settings", ["Setting", "Value"]);
    const catalog = makeSheet("Catalog", ["Item"]);
    const layout = {
      getLastRow: () => 4,
      getRange: vi.fn(() => ({
        getValues: () => [
          ["example", "Example", "choice", "Choice"],
          ["example", "Example", "flag", "Flag"],
          ["example", "Example", "name", "Name"],
          ["catalog", "Catalog", "item", "Item"],
        ],
        setDataValidation: vi.fn(),
      })),
    };
    serverGlobals.columnNumberToLetters_ = (columnNumber: number) =>
      String.fromCharCode(64 + columnNumber);

    installValidations(
      {
        tabs: [
          {
            id: "example",
            columns: [
              { id: "choice", header: "Choice" },
              { id: "flag", header: "Flag" },
              { id: "name", header: "Name" },
            ],
          },
          { id: "catalog", columns: [{ id: "item", header: "Item" }] },
          { id: "settings", columns: [{ id: "value", header: "Value" }] },
        ],
        validations: [
          {
            id: "list",
            target: { tabId: "example", columnId: "choice", rows: "openDataRows" },
            criteria: "list",
            values: ["A", "B"],
            allowInvalid: false,
          },
          {
            id: "checkbox",
            target: { tabId: "example", columnId: "flag", rows: "openDataRows" },
            criteria: "checkbox",
            allowInvalid: false,
          },
          {
            id: "range",
            target: { tabId: "example", columnId: "name", rows: "openDataRows" },
            criteria: "range",
            arguments: ["catalog", "item"],
            allowInvalid: true,
          },
          {
            id: "mapped-custom-formula",
            target: { tabId: "example", columnId: "name", rows: "openDataRows" },
            criteria: "customFormula",
            arguments: ['=A2<>""'],
            allowInvalid: false,
          },
          {
            id: "tab-layout-tab-rule",
            target: { tabId: "tab-layout", a1: "A2:A" },
            criteria: "customFormula",
            arguments: ['=A2<>""'],
            allowInvalid: false,
          },
          {
            id: "tab-layout-fixed",
            target: { tabId: "tab-layout", a1: "C2:C" },
            criteria: "customFormula",
            arguments: ['=C2<>""'],
            allowInvalid: false,
          },
          {
            id: "tab-layout-header-rule",
            target: { tabId: "tab-layout", a1: "D2:D" },
            criteria: "customFormula",
            arguments: ['=D2<>""'],
            allowInvalid: false,
          },
        ],
        settings: [
          {
            validation: {
              criteria: "customFormula",
              arguments: ["=AND(ISNUMBER(B2),B2>=0)"],
              allowInvalid: false,
            },
          },
        ],
      },
      {
        createdTabs: ["example", "settings", "tab-layout"],
        addedColumns: {},
        sheets: { example: sheet, settings, catalog, "tab-layout": layout },
      },
    );

    expect(sheet.getRange).toHaveBeenCalledWith("B2:B");
    expect(sheet.getRange).toHaveBeenCalledWith("C2:C");
    expect(sheet.getRange).toHaveBeenCalledWith("A2:A");
    expect(layout.getRange).toHaveBeenCalledWith("A2:A");
    expect(layout.getRange).toHaveBeenCalledWith("C2:C");
    expect(layout.getRange).toHaveBeenCalledWith("D2:D");
    expect(builder.requireValueInList).toHaveBeenCalledWith(["A", "B"], true);
    expect(builder.requireCheckbox).toHaveBeenCalledOnce();
    expect(catalog.getRange).toHaveBeenCalledWith(2, 1, 49, 1);
    expect(builder.requireValueInRange).toHaveBeenCalledWith(
      expect.objectContaining({ a1: "2:1" }),
      true,
    );
    expect(builder.requireFormulaSatisfied).toHaveBeenCalledWith('=C2<>""');
    expect(builder.requireFormulaSatisfied).toHaveBeenCalledWith('=A2<>""');
    expect(builder.requireFormulaSatisfied).toHaveBeenCalledWith('=D2<>""');
    expect(settings.getRange).toHaveBeenCalledWith(2, 2);
    expect(builder.requireFormulaSatisfied).toHaveBeenCalledWith("=AND(ISNUMBER(B2),B2>=0)");
  });
});
