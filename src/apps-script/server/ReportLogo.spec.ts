import { describe, expect, it } from "vitest";
import { loadAppsScriptGlobals } from "./shared/testing/testHarness";

describe("report logo", () => {
  it("creates an image blob from the asset selected by the report path", () => {
    const globals = loadAppsScriptGlobals({}, ["ReportLogo.ts"]);
    globals.LOGO_PNG_BASE64 = "cG5n";
    globals.Utilities = {
      base64Decode: (value: string) => value,
      newBlob: (_bytes: string, contentType: string, name: string) => ({ contentType, name }),
    };

    const createReportLogoBlob = globals.createReportLogoBlob_ as (path: string) => {
      contentType: string;
      name: string;
    };
    const result = createReportLogoBlob("assets/images/brand.png");

    expect(result).toEqual({ contentType: "image/png", name: "brand.png" });
  });
});
