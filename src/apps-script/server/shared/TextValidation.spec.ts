import { describe, expect, it } from "vitest";
import { loadAppsScriptGlobals } from "./testing/testHarness";

type TextValidationApi = {
  requiredText_(value: unknown, errorMessage: string): string;
  optionalText_(value: unknown, errorMessage: string): string;
  isNonEmptyString_(value: unknown): value is string;
  isFiniteNumber_(value: unknown): value is number;
  isBlank_(value: unknown): boolean;
};

const textValidation = loadAppsScriptGlobals({}, [
  "shared/TextValidation.ts",
]) as unknown as TextValidationApi;

describe("shared text validation", () => {
  it("trims required text and rejects missing or blank values", () => {
    expect(textValidation.requiredText_("  Account  ", "Name required.")).toBe("Account");
    expect(() => textValidation.requiredText_("  ", "Name required.")).toThrow("Name required.");
    expect(() => textValidation.requiredText_(undefined, "Name required.")).toThrow(
      "Name required.",
    );
  });

  it("returns blank for absent optional text and preserves entered text", () => {
    expect(textValidation.optionalText_(undefined, "Text required.")).toBe("");
    expect(textValidation.optionalText_(null, "Text required.")).toBe("");
    expect(textValidation.optionalText_("  value  ", "Text required.")).toBe("  value  ");
  });

  it("rejects non-text values for optional text", () => {
    expect(() => textValidation.optionalText_(42, "Text must be text.")).toThrow(
      "Text must be text.",
    );
  });

  it("accepts nonempty strings without trimming or coercion", () => {
    expect(textValidation.isNonEmptyString_("0")).toBe(true);
    expect(textValidation.isNonEmptyString_(" ")).toBe(true);
    expect(textValidation.isNonEmptyString_("  value  ")).toBe(true);
    expect(textValidation.isNonEmptyString_("")).toBe(false);
    expect(textValidation.isNonEmptyString_(0)).toBe(false);
    expect(textValidation.isNonEmptyString_(null)).toBe(false);
    expect(textValidation.isNonEmptyString_(undefined)).toBe(false);
    expect(textValidation.isNonEmptyString_({})).toBe(false);
  });

  it("accepts only finite number values", () => {
    expect(textValidation.isFiniteNumber_(0)).toBe(true);
    expect(textValidation.isFiniteNumber_(-1.25)).toBe(true);
    expect(textValidation.isFiniteNumber_("1.25")).toBe(false);
    expect(textValidation.isFiniteNumber_(Number.NaN)).toBe(false);
    expect(textValidation.isFiniteNumber_(Number.POSITIVE_INFINITY)).toBe(false);
    expect(textValidation.isFiniteNumber_(Number.NEGATIVE_INFINITY)).toBe(false);
    expect(textValidation.isFiniteNumber_(null)).toBe(false);
    expect(textValidation.isFiniteNumber_(undefined)).toBe(false);
    expect(textValidation.isFiniteNumber_([])).toBe(false);
  });

  it("treats only null, undefined, and empty strings as blank", () => {
    expect(textValidation.isBlank_(null)).toBe(true);
    expect(textValidation.isBlank_(undefined)).toBe(true);
    expect(textValidation.isBlank_("")).toBe(true);
    expect(textValidation.isBlank_(" ")).toBe(false);
    expect(textValidation.isBlank_(0)).toBe(false);
    expect(textValidation.isBlank_(false)).toBe(false);
  });
});
