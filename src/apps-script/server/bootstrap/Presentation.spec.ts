import { describe, expect, it, vi } from "vitest";
import { makeSpreadsheetBootstrapEngineEnvironment } from "../shared/testing/testHarness";

const { serverGlobals } = makeSpreadsheetBootstrapEngineEnvironment();
const installPresentation = serverGlobals.installPresentation_ as (
  definition: {
    presentation: {
      fontFamily: string;
      fontSize: number;
      textColor: string;
      accentBackground: string;
      headerBackground: string;
      headerTextColor: string;
      rowColors: [string, string];
      frozenHeaderRows: number;
      frozenColumns: number;
      bandedRows: boolean;
      tabColors: Record<string, string>;
    };
    tabs: Array<{
      id: string;
      initialDataRows: number;
      columns: Array<{ numberFormat?: string; horizontalAlignment: string; widthPixels: number }>;
      presentation?: object;
    }>;
  },
  plan: {
    createdTabs: string[];
    addedColumns: Record<string, Array<{ id: string; number: number }>>;
    sheets: Record<string, object>;
  },
) => void;

describe("bootstrap Presentation operation", () => {
  it("applies the configured initial presentation to a new tab", () => {
    const range = {
      setHorizontalAlignment: vi.fn(() => range),
      setVerticalAlignment: vi.fn(() => range),
      setFontFamily: vi.fn(() => range),
      setFontSize: vi.fn(() => range),
      setFontColor: vi.fn(() => range),
      setFontWeight: vi.fn(() => range),
      setBackground: vi.fn(() => range),
      setWrap: vi.fn(() => range),
    };
    const sheet = {
      getMaxRows: () => 4,
      getRange: vi.fn(() => range),
      setFrozenRows: vi.fn(),
      setFrozenColumns: vi.fn(),
      setColumnWidth: vi.fn(),
    };
    serverGlobals.SpreadsheetApp = {};

    installPresentation(
      {
        presentation: {
          fontFamily: "Overpass",
          fontSize: 10,
          textColor: "#1F2937",
          accentBackground: "#166534",
          headerBackground: "#164E63",
          headerTextColor: "#FFFFFF",
          rowColors: ["#FFFFFF", "#F1F5F9"],
          frozenHeaderRows: 1,
          frozenColumns: 0,
          bandedRows: false,
          tabColors: {
            report: "#166534",
            activity: "#2563EB",
            reference: "#B45309",
            configuration: "#64748B",
            internal: "#9CA3AF",
          },
        },
        tabs: [
          {
            id: "settings",
            initialDataRows: 3,
            columns: [{ horizontalAlignment: "left", widthPixels: 140 }],
            presentation: { frozenColumns: 2 },
          },
        ],
      },
      { createdTabs: ["settings"], addedColumns: {}, sheets: { settings: sheet } },
    );

    expect(sheet.setFrozenRows).toHaveBeenCalledWith(1);
    expect(sheet.setFrozenColumns).toHaveBeenCalledWith(2);
    expect(sheet.setColumnWidth).toHaveBeenCalledWith(1, 140);
    expect(range.setFontFamily).toHaveBeenCalledWith("Overpass");
    expect(range.setFontSize).toHaveBeenCalledWith(11);
    expect(range.setVerticalAlignment).toHaveBeenCalledWith("middle");
  });
});
