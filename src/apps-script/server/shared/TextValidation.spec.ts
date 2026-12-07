import { describe, expect, it } from "vitest";
import { loadAppsScriptGlobals } from "./testing/testHarness";

type TextValidationApi = {
  requiredText_(value: unknown, errorMessage: string): string;
  optionalText_(value: unknown, errorMessage: string): string;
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
});
