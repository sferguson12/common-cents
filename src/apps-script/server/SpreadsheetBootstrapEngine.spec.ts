import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import "./SpreadsheetBootstrapEngine";

type BootstrapResult = { status: string; message: string; tabs?: string[] };

const engineGlobals = globalThis as Record<string, unknown>;
const runBootstrap = engineGlobals.runSpreadsheetBootstrap_ as (
  json?: string,
  reportProgress?: (message: string) => void,
) => BootstrapResult;
const writeMappedFormulas = engineGlobals.writeMappedFormulas_ as (
  layout: unknown,
  formula: { target: { a1?: string }; formula: string },
  mappings: Array<{ row: number }>,
) => void;
const writeRowsInBatch = engineGlobals.writeRowsInBatch_ as (
  sheet: unknown,
  firstRow: number,
  firstColumn: number,
  rows: Array<Array<string | number | boolean | null>>,
) => void;
const installSettings = engineGlobals.installSettings_ as (...args: unknown[]) => void;
const installCategorySeeds = engineGlobals.installCategorySeeds_ as (...args: unknown[]) => void;
const installMappings = engineGlobals.installMappings_ as (...args: unknown[]) => void;

function packagedDefinition(): Record<string, unknown> {
  const root = new URL("./config/", import.meta.url);
  const manifest = JSON.parse(readFileSync(new URL("workbook-definition.json", root), "utf8")) as {
    formatVersion: number;
    revision: string;
    presentation: unknown;
    tabOrder: string[];
    tabDefinitions: string[];
  };
  const tabs: unknown[] = [];
  const settings: unknown[] = [];
  const formulas: unknown[] = [];
  const validations: unknown[] = [];
  const warnings: unknown[] = [];

  for (const id of manifest.tabDefinitions) {
    const source = JSON.parse(
      readFileSync(new URL(`tabs/${id}-definition.json`, root), "utf8"),
    ) as {
      tab: unknown;
      settings?: unknown[];
      formulas?: unknown[];
      validations?: unknown[];
      warnings?: unknown[];
    };
    tabs.push(source.tab);
    settings.push(...(source.settings ?? []));
    formulas.push(...(source.formulas ?? []));
    validations.push(...(source.validations ?? []));
    warnings.push(...(source.warnings ?? []));
  }

  return {
    formatVersion: manifest.formatVersion,
    revision: manifest.revision,
    presentation: manifest.presentation,
    tabOrder: manifest.tabOrder,
    tabs,
    settings,
    formulas,
    validations,
    warnings,
  };
}

describe("SpreadsheetBootstrapEngine", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("blocks an unrecorded managed sheet during preflight without writing progress", () => {
    const properties = {
      getProperty: () => null,
      setProperty: vi.fn(),
    };
    const spreadsheet = {
      getId: () => "spreadsheet-1",
      getSheetByName: (name: string) => (name === "Tab Layout" ? {} : null),
    };
    vi.stubGlobal("Utilities", {
      DigestAlgorithm: { SHA_256: "SHA_256" },
      computeDigest: (_algorithm: string, value: string) => new TextEncoder().encode(value),
      base64Encode: (value: Uint8Array) => Array.from(value).join("."),
    });
    vi.stubGlobal("SpreadsheetApp", { getActiveSpreadsheet: () => spreadsheet });
    vi.stubGlobal("PropertiesService", { getDocumentProperties: () => properties });

    const result = runBootstrap(JSON.stringify(packagedDefinition()));

    expect(result.status).toBe("blocked");
    expect(result.message).toContain(
      "An unrecorded sheet named Tab Layout already exists; resolve the name conflict manually.",
    );
    expect(properties.setProperty).not.toHaveBeenCalled();
  });

  it("writes registry formulas in contiguous batches and preserves unmapped gaps", () => {
    const ranges: Array<{
      getFormulas: ReturnType<typeof vi.fn>;
      setFormulas: ReturnType<typeof vi.fn>;
    }> = [];
    const getRange = vi.fn((_row: number, _column: number, rowCount: number) => {
      const range = {
        getFormulas: vi.fn(() => Array.from({ length: rowCount }, () => [""])),
        setFormulas: vi.fn(),
      };
      ranges.push(range);
      return range;
    });

    writeMappedFormulas({ getRange }, { target: { a1: "E2" }, formula: "=A2&ROW()" }, [
      { row: 2 },
      { row: 3 },
      { row: 5 },
    ]);

    expect(getRange.mock.calls).toEqual([
      [2, 5, 2, 1],
      [5, 5, 1, 1],
    ]);
    expect(ranges[0].setFormulas).toHaveBeenCalledWith([["=A2&ROW()"], ["=A3&ROW()"]]);
    expect(ranges[1].setFormulas).toHaveBeenCalledWith([["=A5&ROW()"]]);
  });

  it("writes initialized content as one range instead of individual cell operations", () => {
    const range = { setValues: vi.fn() };
    const getRange = vi.fn(() => range);

    writeRowsInBatch({ getRange }, 2, 1, [
      ["Food", "Expenses"],
      ["Salary", "Income"],
    ]);

    expect(getRange).toHaveBeenCalledOnce();
    expect(getRange).toHaveBeenCalledWith(2, 1, 2, 2);
    expect(range.setValues).toHaveBeenCalledOnce();
    expect(range.setValues).toHaveBeenCalledWith([
      ["Food", "Expenses"],
      ["Salary", "Income"],
    ]);
  });

  it("creates starter categories with one bulk row write and no cell reads", () => {
    const setValues = vi.fn();
    const getRange = vi.fn(() => ({ setValues }));
    const sheet = { getRange };
    const properties = { setProperty: vi.fn() };
    const plan = {
      fresh: true,
      createdTabs: ["categories"],
      record: {
        tabs: { categories: { state: "incomplete", started: {}, complete: {} } },
      },
      sheets: { categories: sheet },
    };
    const definition = {
      tabs: [
        {
          id: "categories",
          columns: [{ id: "category" }, { id: "type" }],
          seedRows: [
            { key: "Food", values: { category: "Food", type: "Expense" } },
            { key: "Salary", values: { category: "Salary", type: "Income" } },
          ],
        },
      ],
    };

    installCategorySeeds(definition, plan, properties);

    expect(getRange).toHaveBeenCalledOnce();
    expect(getRange).toHaveBeenCalledWith(2, 1, 2, 2);
    expect(setValues).toHaveBeenCalledWith([
      ["Food", "Expense"],
      ["Salary", "Income"],
    ]);
  });

  it("creates Settings rows with one bulk write", () => {
    const setValues = vi.fn();
    const getRange = vi.fn(() => ({ setValues }));
    const sheet = { getRange };
    const properties = { setProperty: vi.fn() };
    const plan = {
      fresh: true,
      createdTabs: ["settings"],
      record: {
        tabs: { settings: { state: "incomplete", started: {}, complete: {} } },
      },
      sheets: { settings: sheet },
    };
    const definition = {
      tabs: [
        {
          id: "settings",
          columns: [{ id: "setting" }, { id: "value" }, { id: "description" }],
        },
      ],
      settings: [
        { name: "Currency", description: "Display currency", initialValue: "USD" },
        { name: "Hourly Rate", description: "Hourly amount" },
      ],
    };

    installSettings(definition, plan, undefined, properties);

    expect(getRange).toHaveBeenCalledOnce();
    expect(getRange).toHaveBeenCalledWith(2, 1, 2, 3);
    expect(setValues).toHaveBeenCalledWith([
      ["Currency", "USD", "Display currency"],
      ["Hourly Rate", "", "Hourly amount"],
    ]);
  });

  it("creates the Tab Layout registry with one bulk write", () => {
    const setValues = vi.fn();
    const getRange = vi.fn(() => ({ setValues }));
    const sheet = { getRange };
    const properties = { setProperty: vi.fn() };
    const plan = {
      fresh: true,
      createdTabs: ["tab-layout"],
      record: {
        tabs: { "tab-layout": { state: "incomplete", started: {}, complete: {} } },
      },
      sheets: { "tab-layout": sheet },
    };
    const definition = {
      tabs: [
        {
          id: "tab-layout",
          name: "Tab Layout",
          columns: [{ id: "tab", header: "Tab" }],
        },
        {
          id: "transactions",
          name: "Transactions",
          columns: [
            { id: "date", header: "Date" },
            { id: "amount", header: "Amount" },
          ],
        },
      ],
    };

    installMappings(definition, plan, undefined, properties);

    expect(getRange).toHaveBeenCalledOnce();
    expect(getRange).toHaveBeenCalledWith(2, 1, 2, 4);
    expect(setValues).toHaveBeenCalledWith([
      ["transactions", "Transactions", "date", "Date"],
      ["transactions", "Transactions", "amount", "Amount"],
    ]);
  });

  it("creates starter categories with one bulk row write and no cell reads", () => {
    const setValues = vi.fn();
    const getRange = vi.fn(() => ({ setValues }));
    const sheet = { getRange };
    const properties = { setProperty: vi.fn() };
    const plan = {
      fresh: true,
      createdTabs: ["categories"],
      record: {
        tabs: { categories: { state: "incomplete", started: {}, complete: {} } },
      },
      sheets: { categories: sheet },
    };
    const definition = {
      tabs: [
        {
          id: "categories",
          columns: [{ id: "category" }, { id: "type" }],
          seedRows: [
            { key: "Food", values: { category: "Food", type: "Expense" } },
            { key: "Salary", values: { category: "Salary", type: "Income" } },
          ],
        },
      ],
    };

    installCategorySeeds(definition, plan, properties);

    expect(getRange).toHaveBeenCalledOnce();
    expect(getRange).toHaveBeenCalledWith(2, 1, 2, 2);
    expect(setValues).toHaveBeenCalledWith([
      ["Food", "Expense"],
      ["Salary", "Income"],
    ]);
  });

  it("creates Settings rows with one bulk write", () => {
    const setValues = vi.fn();
    const getRange = vi.fn(() => ({ setValues }));
    const sheet = { getRange };
    const properties = { setProperty: vi.fn() };
    const plan = {
      fresh: true,
      createdTabs: ["settings"],
      record: {
        tabs: { settings: { state: "incomplete", started: {}, complete: {} } },
      },
      sheets: { settings: sheet },
    };
    const definition = {
      tabs: [
        {
          id: "settings",
          columns: [{ id: "setting" }, { id: "value" }, { id: "description" }],
        },
      ],
      settings: [
        { name: "Currency", description: "Display currency", initialValue: "USD" },
        { name: "Hourly Rate", description: "Hourly amount" },
      ],
    };

    installSettings(definition, plan, undefined, properties);

    expect(getRange).toHaveBeenCalledOnce();
    expect(getRange).toHaveBeenCalledWith(2, 1, 2, 3);
    expect(setValues).toHaveBeenCalledWith([
      ["Currency", "USD", "Display currency"],
      ["Hourly Rate", "", "Hourly amount"],
    ]);
  });

  it("creates the Tab Layout registry with one bulk write", () => {
    const setValues = vi.fn();
    const getRange = vi.fn(() => ({ setValues }));
    const sheet = { getRange };
    const properties = { setProperty: vi.fn() };
    const plan = {
      fresh: true,
      createdTabs: ["tab-layout"],
      record: {
        tabs: { "tab-layout": { state: "incomplete", started: {}, complete: {} } },
      },
      sheets: { "tab-layout": sheet },
    };
    const definition = {
      tabs: [
        {
          id: "tab-layout",
          name: "Tab Layout",
          columns: [{ id: "tab", header: "Tab" }],
        },
        {
          id: "transactions",
          name: "Transactions",
          columns: [
            { id: "date", header: "Date" },
            { id: "amount", header: "Amount" },
          ],
        },
      ],
    };

    installMappings(definition, plan, undefined, properties);

    expect(getRange).toHaveBeenCalledOnce();
    expect(getRange).toHaveBeenCalledWith(2, 1, 2, 4);
    expect(setValues).toHaveBeenCalledWith([
      ["transactions", "Transactions", "date", "Date"],
      ["transactions", "Transactions", "amount", "Amount"],
    ]);
  });
});
