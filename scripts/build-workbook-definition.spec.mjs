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

  it("embeds logo bytes so the Apps Script bundle can decode the original PNG", () => {
    const logoBytes = Buffer.from([137, 80, 78, 71, 0, 1, 2, 255]);
    const artifact = validateAndEmbedDefinition(
      '{"formatVersion":1}',
      { type: "object" },
      logoBytes.toString("base64"),
    );
    const appsScriptGlobals = {};

    runInNewContext(artifact, appsScriptGlobals);

    expect(Buffer.from(appsScriptGlobals.BALANCES_LOGO_PNG_BASE64, "base64")).toEqual(logoBytes);
  });
});
