import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { transformSync } from "esbuild";
import { describe, expect, it } from "vitest";

type Sheet = {
  values: Array<Array<string | number | boolean | Date>>;
  getLastRow: () => number;
  getRange: (
    row: number,
    column: number,
    rows?: number,
    columns?: number,
  ) => {
    getValues: () => Array<Array<string | number | boolean | Date>>;
    setValue: (value: string | number | boolean | Date) => void;
  };
};

function makeSheet(
  name: string,
  values: Array<Array<string | number | boolean | Date>>,
): Sheet & {
  name: string;
} {
  return {
    name,
    values,
    getLastRow: () => values.length,
    getRange(row, column, rows = 1, columns = 1) {
      return {
        getValues: () =>
          Array.from({ length: rows }, (_, r) =>
            Array.from({ length: columns }, (_, c) => values[row - 1 + r]?.[column - 1 + c] ?? ""),
          ),
        setValue: (value) => {
          values[row - 1][column - 1] = value;
        },
      };
    },
  };
}

function makeEnvironment(settings: Array<Array<string | number | boolean | Date>>) {
  const settingSheet = makeSheet("Owner Settings", [
    ["Setting", "", "", "", "", "Value"],
    ...settings,
  ]);
  const layout = makeSheet("Tab Layout", [
    ["Tab", "Tab Name", "Column", "Header", "Column Index"],
    ["settings", "Owner Settings", "setting", "Setting", 3],
    ["settings", "Owner Settings", "value", "Value", 6],
  ]);
  const context = createContext({
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ({
        getSheetByName: (name: string) =>
          name === "Tab Layout" ? layout : name === "Owner Settings" ? settingSheet : null,
      }),
    },
  });
  for (const file of ["TabLayout.ts", "Settings.ts"]) {
    const source = readFileSync(new URL(file, import.meta.url), "utf8");
    runInContext(transformSync(source, { loader: "ts", target: "es2020" }).code, context);
  }
  return { context, settingSheet };
}

describe("named Settings access", () => {
  it("reads and updates a setting by full name through mapped columns", () => {
    const app = makeEnvironment([
      ["Setting", "Description", "Hourly Rate", "", "", 45],
      ["Setting", "Description", "Matching Date Range", "", "", 30],
    ]);
    const get = app.context.getSettingValue as (name: string) => number;
    const update = app.context.setSettingValue as (name: string, value: number) => void;

    expect(get("Matching Date Range")).toBe(30);
    update("Matching Date Range", 45);
    expect(app.settingSheet.values[2][5]).toBe(45);
    expect(get("Matching Date Range")).toBe(45);
  });

  it("reports missing and ambiguous setting names", () => {
    const app = makeEnvironment([
      ["Setting", "Description", "Matching Date Range", "", "", 30],
      ["Setting", "Description", "matching date range", "", "", 20],
    ]);
    const get = app.context.getSettingValue as (name: string) => number;

    expect(() => get("Hourly Rate")).toThrow('Setting "Hourly Rate" is missing.');
    expect(() => get("Matching Date Range")).toThrow('Setting "Matching Date Range" is ambiguous.');
  });
});
