import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { transformSync } from "esbuild";
import { describe, expect, it, vi } from "vitest";

const source = readFileSync(new URL("./PrivateApiSmokeTest.ts", import.meta.url), "utf8");
const script = transformSync(source, { loader: "ts", target: "es2020" }).code;

describe("private API hello smoke test", () => {
  it("accepts a Cloud Run origin without relying on the URL constructor", () => {
    const fetch = vi.fn(() => ({
      getResponseCode: () => 200,
      getContentText: () => "Hello from Common Cents",
    }));
    const context = createContext({
      PropertiesService: {
        getScriptProperties: () => ({ getProperty: () => "https://private-api-abc-ue.a.run.app" }),
      },
      ScriptApp: { getIdentityToken: () => "identity-token" },
      UrlFetchApp: { fetch },
      Logger: { log: vi.fn() },
      URL: undefined,
    });

    runInContext(script, context);
    runInContext("testPrivateApiHello()", context);

    expect(fetch).toHaveBeenCalledWith(
      "https://private-api-abc-ue.a.run.app/hello",
      expect.objectContaining({ followRedirects: false, validateHttpsCertificates: true }),
    );
  });

  it("rejects a value that is not a Cloud Run service origin", () => {
    const fetch = vi.fn();
    const context = createContext({
      PropertiesService: {
        getScriptProperties: () => ({
          getProperty: () => "https://private-api-abc-ue.a.run.app/path",
        }),
      },
      ScriptApp: { getIdentityToken: () => "identity-token" },
      UrlFetchApp: { fetch },
      Logger: { log: vi.fn() },
      URL: undefined,
    });

    runInContext(script, context);

    expect(() => runInContext("testPrivateApiHello()", context)).toThrow("Setup error");
    expect(fetch).not.toHaveBeenCalled();
  });
});
