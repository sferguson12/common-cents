import { describe, expect, it } from "vitest";
import { makeSpreadsheetBootstrapEngineEnvironment } from "../shared/testing/testHarness";

const { serverGlobals } = makeSpreadsheetBootstrapEngineEnvironment();
const allWarningDefinitions = serverGlobals.allWarningDefinitions_ as (definition: {
  tabs: Array<{ id: string; name: string; columns: Array<{ id: string }> }>;
  warnings?: Array<{ id: string; target: { tabId: string }; description: string }>;
}) => Array<{ id: string; target: { tabId: string }; description: string }>;

describe("bootstrap Warnings operation", () => {
  it("combines managed-header warnings with configured workbook warnings", () => {
    const warnings = allWarningDefinitions({
      tabs: [
        {
          id: "transactions",
          name: "Transactions",
          columns: [{ id: "date" }, { id: "amount" }],
        },
        { id: "tab-layout", name: "Tab Layout", columns: [{ id: "tab" }] },
      ],
      warnings: [
        { id: "custom-rule", target: { tabId: "transactions" }, description: "Keep this cell." },
      ],
    });

    expect(warnings.map(({ id }) => id)).toEqual([
      "header-transactions-date",
      "header-transactions-amount",
      "custom-rule",
    ]);
  });
});
