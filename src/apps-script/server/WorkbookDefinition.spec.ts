import { readFileSync } from "node:fs";
import Ajv from "ajv";
import { describe, expect, it } from "vitest";

const schema = JSON.parse(
  readFileSync(new URL("./schema/workbook-definition.schema.json", import.meta.url), "utf8"),
);

describe("workbook definition reports", () => {
  it("accepts only hex colors and supported palette references for range styles", () => {
    const ajv = new Ajv({ allErrors: true, strict: false });
    ajv.addSchema(schema, "workbook-definition.schema.json");
    const validateColor = ajv.compile({
      $ref: "workbook-definition.schema.json#/$defs/presentationColor",
    });

    expect(validateColor("#AABBCC")).toBe(true);
    expect(validateColor("headerBackground")).toBe(true);
    expect(validateColor("secondaryAccentBackground")).toBe(true);
    expect(validateColor("secondaryHeaderBackground")).toBe(true);
    expect(validateColor("accentBorderColor")).toBe(true);
    expect(validateColor("red")).toBe(false);
  });

  it("requires a width for every report and internal column", () => {
    const validateColumn = new Ajv({ allErrors: true, strict: false }).compile(
      schema.$defs.reportColumn,
    );

    expect(validateColumn({ id: "spacer" })).toBe(false);
    expect(validateColumn({ id: "spacer", widthPixels: 100 })).toBe(true);
  });

  it("accepts a report with an internal helper sheet and no Tab Layout columns", () => {
    const definition = {
      formatVersion: 1,
      revision: "report-1",
      logoPath: "assets/images/common-cents-logo-small.png",
      presentation: {
        fontFamily: "Overpass",
        fontSize: 10,
        textColor: "#1F2937",
        accentBackground: "#166534",
        secondaryAccentBackground: "#1F7A45",
        secondaryHeaderBackground: "#D9E8EC",
        accentBorderColor: "#D9AA47",
        headerBackground: "#164E63",
        headerTextColor: "#FFFFFF",
        rowColors: ["#FFFFFF", "#F1F5F9"],
        frozenHeaderRows: 0,
        frozenColumns: 0,
        bandedRows: false,
        tabColors: {
          report: "#166534",
          activity: "#2563EB",
          reference: "#B45309",
          configuration: "#64748B",
          internal: "#9CA3AF",
        },
        transactionColors: {
          futureDatedText: "#94A3B8",
          positiveAmountText: "#15803D",
          negativeAmountText: "#DC2626",
          missingCategoryBackground: "#F4CCCC",
        },
        transactionConditionalFormattingRows: 100,
      },
      tabOrder: ["balances", "balance-history"],
      tabs: [
        {
          id: "balance-history",
          name: "Balance History",
          initialDataRows: 10,
          tabColorGroup: "activity",
          columns: [],
        },
      ],
      reports: [
        {
          id: "balances",
          name: "Balances",
          rows: 100,
          columns: Array.from({ length: 9 }, (_, index) => ({
            id: `column${index}`,
            widthPixels: 100,
          })),
          presentation: { frozenHeaderRows: 0, frozenColumns: 0, hiddenGridlines: true },
          tabColorGroup: "report",
          internalSheets: [
            {
              id: "calc-balances",
              name: "Calc:Balances",
              rows: 51,
              columns: Array.from({ length: 11 }, (_, index) => ({
                id: `column${index}`,
                widthPixels: 100,
              })),
              presentation: { frozenHeaderRows: 0, frozenColumns: 0, hiddenGridlines: true },
              tabColorGroup: "internal",
            },
          ],
        },
      ],
      settings: [],
    };

    const validate = new Ajv({ allErrors: true, strict: false }).compile(schema);
    expect(validate(definition), JSON.stringify(validate.errors)).toBe(true);
  });
});
