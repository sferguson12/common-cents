import { describe, expect, it } from "vitest";
import { remainingPendingBalanceUpdates, sortAccountGroups } from "./ordering";

describe("Import All Plaid Transactions dialog", () => {
  it("keeps case-equivalent institution groups together before sorting accounts", () => {
    const groups = sortAccountGroups([
      { institutionName: "Bank", accountLabel: "Alpha" },
      { institutionName: "bank", accountLabel: "Beta" },
      { institutionName: "Bank", accountLabel: "Zulu" },
    ]);

    expect(
      groups.map(({ institutionName, accountLabel }) => [institutionName, accountLabel]),
    ).toEqual([
      ["Bank", "Alpha"],
      ["Bank", "Zulu"],
      ["bank", "Beta"],
    ]);
  });

  it.each([
    [3, { status: "imported" as const, unsupportedCurrencyCount: 0 }, 0],
    [3, { status: "imported" as const, unsupportedCurrencyCount: 1 }, 1],
    [3, { status: "failed" as const, message: "acknowledgment uncertain" }, 3],
  ])("shows remaining balance updates after the result %j", (previewCount, result, expected) => {
    expect(remainingPendingBalanceUpdates(previewCount, result)).toBe(expected);
  });
});
