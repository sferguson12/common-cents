import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { transformSync } from "esbuild";
import { describe, expect, it, vi } from "vitest";
import { HttpStatus } from "../../cloud-run/shared/http-status.js";

const smokeSource = readFileSync(new URL("./PrivateApiSmokeTest.ts", import.meta.url), "utf8");
const httpStatusSource = readFileSync(new URL("./shared/HttpStatus.ts", import.meta.url), "utf8");
const connectionSource = readFileSync(
  new URL("./PlaidInstitutionConnection.ts", import.meta.url),
  "utf8",
);
const script = [httpStatusSource, smokeSource, connectionSource]
  .map((source) => transformSync(source, { loader: "ts", target: "es2020" }).code)
  .join("\n");

describe("Plaid institution connection Apps Script", () => {
  it("starts a session with the owner identity token and returns only URL and reference", () => {
    const fetch = vi.fn(() => ({
      getResponseCode: () => HttpStatus.Ok,
      getContentText: () =>
        JSON.stringify({
          hostedLinkUrl: "https://secure.plaid.com/hl/link-session",
          sessionRef: "a".repeat(64),
        }),
    }));
    const context = createContext({
      PropertiesService: {
        getScriptProperties: () => ({ getProperty: () => "https://private-api-abc.a.run.app" }),
      },
      ScriptApp: { getIdentityToken: () => "owner-identity-token" },
      UrlFetchApp: { fetch },
    });

    runInContext(script, context);
    const result = runInContext("startPlaidInstitutionConnection()", context);

    expect(fetch).toHaveBeenCalledWith(
      "https://private-api-abc.a.run.app/plaid/link-sessions",
      expect.objectContaining({
        method: "post",
        followRedirects: false,
        validateHttpsCertificates: true,
        headers: { Authorization: "Bearer owner-identity-token" },
      }),
    );
    expect(result).toEqual({
      hostedLinkUrl: "https://secure.plaid.com/hl/link-session",
      sessionRef: "a".repeat(64),
    });
  });

  it("rejects Hosted Link URLs outside Plaid's secure /hl origin and path", () => {
    const fetch = vi.fn(() => ({
      getResponseCode: () => HttpStatus.Ok,
      getContentText: () =>
        JSON.stringify({
          hostedLinkUrl: "https://secure.plaid.com.evil.test/hl/link-session",
          sessionRef: "a".repeat(64),
        }),
    }));
    const context = createContext({
      PropertiesService: {
        getScriptProperties: () => ({ getProperty: () => "https://private-api-abc.a.run.app" }),
      },
      ScriptApp: { getIdentityToken: () => "owner-identity-token" },
      UrlFetchApp: { fetch },
    });

    runInContext(script, context);

    expect(() => runInContext("startPlaidInstitutionConnection()", context)).toThrow(
      "Could not start a connection. Check setup and try again.",
    );
  });

  it("maps a missing session to unconfirmed and keeps the reference available for another check", () => {
    const fetch = vi.fn(() => ({
      getResponseCode: () => HttpStatus.NotFound,
      getContentText: () => "",
    }));
    const context = createContext({
      PropertiesService: {
        getScriptProperties: () => ({ getProperty: () => "https://private-api-abc.a.run.app" }),
      },
      ScriptApp: { getIdentityToken: () => "owner-identity-token" },
      UrlFetchApp: { fetch },
    });

    runInContext(script, context);
    const result = runInContext(
      `getPlaidInstitutionConnectionStatus("${"a".repeat(64)}")`,
      context,
    );

    expect(result).toEqual({ status: "unconfirmed" });
    expect(fetch).toHaveBeenCalledWith(
      `https://private-api-abc.a.run.app/plaid/link-sessions/${"a".repeat(64)}`,
      expect.objectContaining({ followRedirects: false }),
    );
  });

  it("returns the transport failure message", () => {
    const fetch = vi.fn(() => {
      throw new Error("Network connection refused");
    });
    const context = createContext({
      PropertiesService: {
        getScriptProperties: () => ({ getProperty: () => "https://private-api-abc.a.run.app" }),
      },
      ScriptApp: { getIdentityToken: () => "owner-identity-token" },
      UrlFetchApp: { fetch },
    });

    runInContext(script, context);
    const result = runInContext(
      `getPlaidInstitutionConnectionStatus("${"a".repeat(64)}")`,
      context,
    );

    expect(result).toEqual({
      status: "check_error",
      message: "Could not check the connection: Error: Network connection refused",
    });
  });

  it("reports the HTTP status when the private API rejects a status check", () => {
    const fetch = vi.fn(() => ({
      getResponseCode: () => HttpStatus.ServiceUnavailable,
      getContentText: () => JSON.stringify({ error: "service_unavailable" }),
    }));
    const context = createContext({
      PropertiesService: {
        getScriptProperties: () => ({ getProperty: () => "https://private-api-abc.a.run.app" }),
      },
      ScriptApp: { getIdentityToken: () => "owner-identity-token" },
      UrlFetchApp: { fetch },
    });

    runInContext(script, context);
    const result = runInContext(
      `getPlaidInstitutionConnectionStatus("${"a".repeat(64)}")`,
      context,
    );

    expect(result).toEqual({
      status: "check_error",
      message: `Status check failed (HTTP ${HttpStatus.ServiceUnavailable}). Try again.`,
    });
  });
});
