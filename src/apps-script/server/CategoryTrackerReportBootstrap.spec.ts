import { describe, expect, it } from "vitest";
import { loadAppsScriptGlobals } from "./shared/testing/testHarness";

describe("Category Tracker report bootstrap", () => {
  it("installs its independent chart controls, detail filters, and pie chart", () => {
    const reportWrites: Array<[string, string, unknown[]]> = [];
    const helperWrites: Array<[string, string, unknown[]]> = [];
    const validations: Array<[string, unknown[]]> = [];
    const chartCalls: Array<[string, unknown[]]> = [];
    const imageCalls: unknown[][] = [];
    const operations: string[] = [];
    const makeRange = (
      address: string,
      writes: Array<[string, string, unknown[]]>,
    ): Record<string, unknown> =>
      new Proxy(
        { address },
        {
          get: (target, property) => {
            if (property === "address") return target.address;
            return (...args: unknown[]) => {
              writes.push([String(property), address, args]);
              if (property === "applyRowBanding") return makeRange(address, writes);
              return makeRange(address, writes);
            };
          },
        },
      );
    const chartBuilder = new Proxy(
      {},
      {
        get:
          (_target, property) =>
          (...args: unknown[]) => {
            chartCalls.push([String(property), args]);
            return property === "build" ? { kind: "pie-chart" } : chartBuilder;
          },
      },
    );
    const makeSheet = (writes: Array<[string, string, unknown[]]>) => ({
      getMaxRows: () => 5000,
      getMaxColumns: () => 12,
      getRange: (address: string | number) => makeRange(String(address), writes),
      setColumnWidth: () => undefined,
      setRowHeight: () => undefined,
      setFrozenRows: (rows: number) => operations.push(`freeze:${rows}`),
      setFrozenColumns: () => undefined,
      setHiddenGridlines: () => undefined,
      insertRowsAfter: (after: number, count: number) => operations.push(`rows:${after}:${count}`),
      insertImage: (...args: unknown[]) => {
        imageCalls.push(args);
        const image = {
          setWidth: () => image,
          setHeight: () => image,
          setAltTextTitle: () => image,
          setAltTextDescription: () => image,
        };
        return image;
      },
      newChart: () => chartBuilder,
      insertChart: (chart: unknown) => operations.push(`insert-chart:${String(chart)}`),
      autoResizeRows: () => undefined,
    });
    const reportSheet = makeSheet(reportWrites);
    const helperSheet = makeSheet(helperWrites);
    const validationBuilder = new Proxy(
      {},
      {
        get:
          (_target, property) =>
          (...args: unknown[]) => {
            if (property === "requireValueInList") validations.push(["list", args]);
            if (property === "requireValueInRange") validations.push(["range", args]);
            return property === "build" ? {} : validationBuilder;
          },
      },
    );
    const scriptGlobals = loadAppsScriptGlobals(
      {
        literalValue_: (value: string) => value,
        SpreadsheetApp: {
          BandingTheme: { LIGHT_GREY: "LIGHT_GREY" },
          newDataValidation: () => validationBuilder,
        },
        Charts: { ChartHiddenDimensionStrategy: { SHOW_BOTH: "SHOW_BOTH" } },
        Utilities: { base64Decode: () => new Uint8Array([1]), newBlob: () => ({}) },
      },
      [
        "bootstrap/Presentation.ts",
        "ReportDateRangeFormulas.ts",
        "CategoryTrackerReportBootstrap.ts",
      ],
    );
    scriptGlobals.LOGO_PNG_BASE64 = "cG5n";
    const install = scriptGlobals.installCategoryTrackerReport_ as (
      definition: Record<string, unknown>,
      plan: Record<string, unknown>,
    ) => void;

    install(
      {
        presentation: {
          fontFamily: "Overpass",
          fontSize: 10,
          textColor: "#1F2937",
          accentBackground: "#166534",
          secondaryAccentBackground: "#1F7A45",
          headerBackground: "#164E63",
          headerTextColor: "#FFFFFF",
          rowColors: ["#FFFFFF", "#F1F5F9"],
          tabColors: { activity: "#2563EB" },
        },
        reports: [
          {
            id: "category-tracker",
            name: "Category Tracker",
            columns: Array.from({ length: 12 }, (_, index) => ({
              id: `column-${index + 1}`,
              widthPixels: 100,
              header: [
                "Category",
                "Group",
                "Total",
                undefined,
                undefined,
                undefined,
                undefined,
                undefined,
                "Description",
                undefined,
                undefined,
                "Total",
              ][index],
            })),
            headerRow: 9,
            dataRows: { start: 10 },
            presentation: {
              frozenHeaderRows: 9,
              frozenColumns: 0,
              hiddenGridlines: true,
              banding: { range: "A9:C", header: true },
              rowHeights: [],
              rangeStyles: [{ ranges: ["A1:L2"], background: "accentBackground" }],
            },
            internalSheets: [
              {
                id: "calc-category-tracker",
                name: "Calc:Category Tracker",
                columns: Array.from({ length: 13 }, (_, index) => ({
                  id: `column-${index + 1}`,
                  widthPixels: 100,
                })),
                headerRow: 1,
                presentation: { frozenHeaderRows: 0, frozenColumns: 0, hiddenGridlines: true },
              },
            ],
          },
        ],
      },
      {
        createdTabs: ["category-tracker", "calc-category-tracker"],
        sheets: {
          "category-tracker": reportSheet,
          "calc-category-tracker": helperSheet,
          transactions: makeSheet([]),
          categories: makeSheet([]),
        },
      },
    );

    expect(reportWrites).toContainEqual(["setValue", "B5", ["Expense"]]);
    expect(reportWrites).toContainEqual(["setValue", "E5", ["Chart by"]]);
    expect(reportWrites).toContainEqual(["setValue", "F5", ["Group"]]);
    expect(reportWrites).toContainEqual(["setValue", "I5", ["Group"]]);
    expect(reportWrites).toContainEqual(["setValue", "I6", ["Category"]]);
    expect(reportWrites).toContainEqual(["setValue", "F6", [25]]);
    expect(reportWrites).toContainEqual(["setValue", "E6", ["Count"]]);
    expect(
      reportWrites.some(([method, address]) => method === "setDataValidation" && address === "J5"),
    ).toBe(true);
    expect(
      reportWrites.some(([method, address]) => method === "setDataValidation" && address === "J6"),
    ).toBe(true);
    expect(validations).toContainEqual(["list", [["5", "10", "15", "20", "25"]]]);
    expect(chartCalls.some(([method]) => method === "asPieChart")).toBe(true);
    expect(
      chartCalls.some(
        ([method, args]) =>
          method === "addRange" && (args[0] as { address: string }).address === "J2:K26",
      ),
    ).toBe(true);
    expect(chartCalls).toContainEqual(["setOption", ["sliceVisibilityThreshold", 0]]);
    const slicesOption = chartCalls.find(
      ([method, args]) => method === "setOption" && args[0] === "slices",
    );
    const pieSlices = slicesOption?.[1][1] as Record<string, { color: string }> | undefined;
    expect(Object.keys(pieSlices ?? {})).toHaveLength(25);
    expect(pieSlices?.["0"]?.color).toBe("#164E63");
    expect(pieSlices?.["1"]?.color).toBe("#166534");
    expect(Object.values(pieSlices ?? {}).map((slice) => slice.color)).not.toContain("#4285F4");
    expect(reportWrites).toContainEqual(["merge", "F5:H5", []]);
    expect(chartCalls).toContainEqual([
      "setOption",
      ["legend", { position: "right", textStyle: { fontName: "Overpass" } }],
    ]);
    expect(chartCalls).toContainEqual(["setHiddenDimensionStrategy", ["SHOW_BOTH"]]);
    expect(chartCalls).toContainEqual(["setPosition", [10, 5, 0, 0]]);
    expect(reportWrites).toContainEqual(["merge", "B4:D4", []]);
    expect(reportWrites).toContainEqual(["merge", "F4:H4", []]);
    expect(reportWrites).toContainEqual(["merge", "J4:L4", []]);
    expect(reportWrites).toContainEqual(["merge", "F5:H5", []]);
    expect(reportWrites).toContainEqual(["merge", "J5:L5", []]);
    expect(reportWrites).toContainEqual(["merge", "J6:L6", []]);
    expect(reportWrites).toContainEqual(["merge", "A6:C6", []]);
    expect(reportWrites).toContainEqual(["merge", "A7:L7", []]);
    expect(reportWrites).toContainEqual(["merge", "A8:B8", []]);
    expect(reportWrites).toContainEqual(["merge", "I8:K8", []]);
    expect(reportWrites).toContainEqual(["merge", "I9:K9", []]);
    expect(reportWrites).not.toContainEqual(["setValue", "A6:C6", ["Period totals"]]);
    expect(reportWrites).toContainEqual(["setValue", "A8:B8", ["Period total"]]);
    expect(reportWrites).toContainEqual(["setValue", "I8:K8", ["Selected total"]]);
    expect(reportWrites).not.toContainEqual(["merge", "F6", []]);
    expect(reportWrites).toContainEqual(["setBackground", "A1:L2", ["#166534"]]);
    expect(imageCalls).toContainEqual([{}, 12, 1, 72, 9]);
    expect(reportWrites).toContainEqual(["applyRowBanding", "A9:C", ["LIGHT_GREY", true, false]]);
    expect(
      reportWrites.filter(
        ([method, address]) => method === "applyRowBanding" && address === "A9:C",
      ),
    ).toHaveLength(1);
    expect(reportWrites).toContainEqual(["applyRowBanding", "I9:L", ["LIGHT_GREY", true, false]]);
    expect(operations).toContain("freeze:9");
    expect(
      reportWrites.some(([method, address]) => method === "setFormula" && address === "A10"),
    ).toBe(true);
    expect(
      reportWrites.some(([method, address]) => method === "setFormula" && address === "A6"),
    ).toBe(true);
    expect(
      reportWrites.some(([method, address]) => method === "setFormula" && address === "A7"),
    ).toBe(true);
    expect(
      helperWrites.some(([method, address]) => method === "setFormula" && address === "B2"),
    ).toBe(true);
    expect(
      helperWrites.some(([method, address]) => method === "setFormula" && address === "G2"),
    ).toBe(true);
    expect(
      helperWrites.some(([method, address]) => method === "setFormula" && address === "J2"),
    ).toBe(true);
    expect(
      helperWrites.some(([method, address]) => method === "setFormula" && address === "L2"),
    ).toBe(true);
  });
});
