import { describe, expect, it, vi } from "vitest";
import { makeSpreadsheetBootstrapEngineEnvironment } from "../shared/testing/testHarness";

const { serverGlobals } = makeSpreadsheetBootstrapEngineEnvironment();
const installSettings = serverGlobals.installSettings_ as (
  definition: {
    tabs: Array<{ id: string; columns: Array<{ id: string }> }>;
    settings: Array<{
      name: string;
      description: string;
      initialValue?: string | number | boolean;
    }>;
  },
  plan: {
    createdTabs: string[];
    sheets: Record<
      string,
      { getRange: (...args: number[]) => { setValues: (rows: unknown[][]) => void } }
    >;
  },
) => void;
const installCategorySeeds = serverGlobals.installCategorySeeds_ as (
  definition: {
    tabs: Array<{
      id: string;
      columns: Array<{ id: string }>;
      seedRows: Array<{ key: string; values: Record<string, string> }>;
    }>;
  },
  plan: {
    createdTabs: string[];
    sheets: Record<
      string,
      { getRange: (...args: number[]) => { setValues: (rows: unknown[][]) => void } }
    >;
  },
) => void;

describe("bootstrap Settings operation", () => {
  it("creates Settings rows with one bulk write", () => {
    const setValues = vi.fn();
    const getRange = vi.fn(() => ({ setValues }));

    installSettings(
      {
        tabs: [
          { id: "settings", columns: [{ id: "setting" }, { id: "value" }, { id: "description" }] },
        ],
        settings: [
          { name: "Currency", description: "Display currency", initialValue: "USD" },
          { name: "Matching Date Range", description: "Matching window", initialValue: 30 },
          {
            name: "Application Name",
            description: "Displayed app name",
            initialValue: "Owner Finance",
          },
        ],
      },
      { createdTabs: ["settings"], sheets: { settings: { getRange } } },
    );

    expect(getRange).toHaveBeenCalledOnce();
    expect(getRange).toHaveBeenCalledWith(2, 1, 3, 3);
    expect(setValues).toHaveBeenCalledWith([
      ["Currency", "USD", "Display currency"],
      ["Matching Date Range", 30, "Matching window"],
      ["Application Name", "Owner Finance", "Displayed app name"],
    ]);
  });
});

describe("bootstrap Categories operation", () => {
  it("creates starter categories with one bulk write and no cell reads", () => {
    const setValues = vi.fn();
    const getRange = vi.fn(() => ({ setValues }));

    installCategorySeeds(
      {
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
      },
      { createdTabs: ["categories"], sheets: { categories: { getRange } } },
    );

    expect(getRange).toHaveBeenCalledOnce();
    expect(getRange).toHaveBeenCalledWith(2, 1, 2, 2);
    expect(setValues).toHaveBeenCalledWith([
      ["Food", "Expense"],
      ["Salary", "Income"],
    ]);
  });
});
