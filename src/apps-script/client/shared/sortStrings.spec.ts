import { describe, expect, it } from "vitest";
import { sortStringsAlphabetically } from "./sortStrings";

describe("sortStringsAlphabetically", () => {
  it("sorts case-insensitively without changing values or the input array", () => {
    const values = ["529", "savings", "Checking", "457", "asset"];

    expect(sortStringsAlphabetically(values)).toEqual([
      "457",
      "529",
      "asset",
      "Checking",
      "savings",
    ]);
    expect(values).toEqual(["529", "savings", "Checking", "457", "asset"]);
  });
});
