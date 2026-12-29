import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import {
  seedManifestApplicationName,
  validateAndEmbedDefinition,
} from "./build-workbook-definition.mjs";

describe("Apps Script workbook definition build", () => {
  it("copies the manifest application name into the configured Settings seed", () => {
    const settings = [
      { name: "Matching Date Range", initialValue: 30 },
      { name: "Application Name", description: "Displayed brand name." },
    ];

    expect(seedManifestApplicationName(settings, "Owner Finance")).toEqual([
      { name: "Matching Date Range", initialValue: 30 },
      {
        name: "Application Name",
        description: "Displayed brand name.",
        initialValue: "Owner Finance",
      },
    ]);
  });

  it("embeds the logo bytes separately from the workbook JSON", () => {
    const logoBytes = Buffer.from([137, 80, 78, 71, 0, 1, 2, 255]);
    const artifact = validateAndEmbedDefinition(
      '{"formatVersion":1,"logoPath":"assets/images/report.png"}',
      { type: "object" },
      logoBytes.toString("base64"),
    );
    const appsScriptGlobals = {};

    runInNewContext(artifact, appsScriptGlobals);

    expect(appsScriptGlobals.WORKBOOK_DEFINITION_JSON).toContain(
      '"logoPath":"assets/images/report.png"',
    );
    expect(appsScriptGlobals.WORKBOOK_DEFINITION_JSON).not.toContain(logoBytes.toString("base64"));
    expect(Buffer.from(appsScriptGlobals.LOGO_PNG_BASE64, "base64")).toEqual(logoBytes);
  });
});
