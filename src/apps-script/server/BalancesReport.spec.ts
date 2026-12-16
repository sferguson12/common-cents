import { describe, expect, it } from "vitest";
import { loadAppsScriptGlobals } from "./shared/testing/testHarness";

describe("flagged balance adjustments", () => {
  it("sums only rows with a top-level true matching flag by account", () => {
    const globals = loadAppsScriptGlobals({}, ["BalancesReport.ts"]);
    const sum = globals.BALANCE_ADJUSTMENTS as (
      rows: Array<Array<string | number | boolean | Date>>,
    ) => Array<[string, number]>;

    expect(
      sum([
        ["a", 10, '{"flaggedForMatching":true}'],
        ["a", -3, '{"flaggedForMatching":true,"note":"x"}'],
        ["a", 100, '{"flaggedForMatching":false}'],
        ["b", 25, '{"other":{"flaggedForMatching":true}}'],
        ["b", 5, ""],
      ]),
    ).toEqual([["a", 7]]);
    expect(sum([["", "", ""]])).toEqual([["", 0]]);
  });
});
