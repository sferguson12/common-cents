import { describe, expect, it, vi } from "vitest";
import { makeSpreadsheetBootstrapEngineEnvironment } from "../shared/testing/testHarness";

const { serverGlobals } = makeSpreadsheetBootstrapEngineEnvironment();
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
});
