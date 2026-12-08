import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { transformSync } from "esbuild";
import { describe, expect, it } from "vitest";

type TestSheet = {
  getLastRow: () => number;
  getRange: (
    row: number,
    column: number,
    rows?: number,
    columns?: number,
  ) => {
    getValues: () => unknown[][];
  };
};

function makeEnvironment(mappings: unknown[][]) {
  const layout: TestSheet = {
    getLastRow: () => mappings.length + 1,
    getRange: (_row, _column, rows = 1, columns = 1) => ({
      getValues: () =>
        Array.from({ length: rows }, (_, rowIndex) =>
          Array.from(
            { length: columns },
            (_, columnIndex) => mappings[rowIndex]?.[columnIndex] ?? "",
          ),
        ),
    }),
  };
  const configuredSheet = {};
  const names: string[] = [];
  const spreadsheet = {
    getSheetByName(name: string) {
      names.push(name);
      return name === "Tab Layout" ? layout : name === "Owner Accounts" ? configuredSheet : null;
    },
  };
  const context = createContext({});
  const source = readFileSync(new URL("TabLayout.ts", import.meta.url), "utf8");
  runInContext(transformSync(source, { loader: "ts", target: "es2020" }).code, context);
  return { context, spreadsheet, configuredSheet, names };
}

describe("Tab Layout resolution", () => {
  it("resolves requested logical columns using the mapped tab name and position", () => {
    const app = makeEnvironment([["accounts", "Owner Accounts", "name", "Owner header", 7]]);
    const resolved = (app.context.resolveTabLayout_ as Function)(app.spreadsheet, [
      { id: "accounts", columns: ["name"] },
    ]);

    expect(resolved.accounts).toMatchObject({
      sheet: app.configuredSheet,
      columns: { name: 7 },
    });
    expect(app.names).toEqual(["Tab Layout", "Owner Accounts"]);
  });

  it("reports a missing requested logical mapping", () => {
    const app = makeEnvironment([]);

    expect(() =>
      (app.context.resolveTabLayout_ as Function)(app.spreadsheet, [
        { id: "accounts", columns: ["name"] },
      ]),
    ).toThrow("A required Tab Layout mapping is missing for accounts.name.");
  });
});
