import { describe, expect, it } from "vitest";
import { loadAppsScriptGlobals } from "./testing/testHarness";

describe("awaiting matching flags", () => {
  it("returns one exact matching flag per transaction row", () => {
    const globals = loadAppsScriptGlobals({}, [
      "shared/TextValidation.ts",
      "shared/TransactionMatchingFlags.ts",
    ]);
    const awaiting = globals.AWAITING_MATCHING as (
      sources: Array<Array<string | number | boolean | Date>>,
      metadata: Array<Array<string | number | boolean | Date>>,
    ) => boolean[][];

    expect(
      awaiting(
        [["Manual"], ["Manual"], ["Plaid"], ["Manual"], ["Manual"]],
        [
          ['{"flaggedForMatching":true}'],
          ['{"flaggedForMatching":"true"}'],
          ['{"flaggedForMatching":true}'],
          ['{"other":{"flaggedForMatching":true}}'],
          ["not json"],
        ],
      ),
    ).toEqual([[true], [false], [false], [false], [false]]);
  });
});
