import { describe, expect, it } from "vitest";
import { loadAppsScriptGlobals } from "./shared/testing/testHarness";

describe("flagged balance adjustments", () => {
  it("sums only rows with a top-level true matching flag by account", () => {
    const globals = loadAppsScriptGlobals({}, [
      "shared/TextValidation.ts",
      "shared/TransactionMatchingFlags.ts",
      "BalancesReport.ts",
    ]);
    const sum = globals.BALANCE_ADJUSTMENTS as (
      transactionAccountIds: Array<Array<string | number | boolean | Date>>,
      transactionSources: Array<Array<string | number | boolean | Date>>,
      amounts: Array<Array<string | number | boolean | Date>>,
      metadata: Array<Array<string | number | boolean | Date>>,
      accountIds: Array<Array<string | number | boolean | Date>>,
      accountSources: Array<Array<string | number | boolean | Date>>,
      visibility: Array<Array<string | number | boolean | Date>>,
    ) => Array<[string, number]>;
    const column = (values: Array<string | number | boolean | Date>) =>
      values.map((value) => [value]);

    expect(
      sum(
        column(["a", "a", "a", "b", "b", "manual", "hidden", "a", "a"]),
        column([
          "Manual",
          "Manual",
          "Manual",
          "Manual",
          "Manual",
          "Manual",
          "Manual",
          "Plaid",
          "Manual",
        ]),
        column([10, -3, 100, 25, 5, 4, 50, 20, Number.POSITIVE_INFINITY]),
        column([
          '{"flaggedForMatching":true}',
          '{"flaggedForMatching":true,"note":"x"}',
          '{"flaggedForMatching":false}',
          '{"other":{"flaggedForMatching":true}}',
          "",
          '{"flaggedForMatching":true}',
          '{"flaggedForMatching":true}',
          '{"flaggedForMatching":true}',
          '{"flaggedForMatching":true}',
        ]),
        column(["a", "b", "manual", "hidden"]),
        column(["Plaid", "Plaid", "Manual", "Plaid"]),
        column(["Show", "Show", "Show", "Hide"]),
      ),
    ).toEqual([["a", 7]]);
    expect(sum([[""]], [[""]], [[0]], [[""]], [[""]], [[""]], [[""]])).toEqual([["", 0]]);
  });
});
