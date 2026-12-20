type PlaidConnectionStart = { hostedLinkUrl: string; sessionRef: string };

type PlaidConnectionStatus =
  | { status: "waiting_for_link" | "processing" | "succeeded" | "cancelled" | "unconfirmed" }
  | {
      status: "failed";
      reason: "link_error" | "invalid_completion" | "exchange_failed" | "processing_failed";
    }
  | { status: "check_error"; message: string };

const PRIVATE_API_ORIGIN_PROPERTY = "PRIVATE_API_ORIGIN";
const PLAID_CONNECTION_API_PATH = "/plaid/link-sessions";
const PLAID_CONNECTION_CHECK_ERROR = "Could not check the connection. Try again.";

// oxlint-disable-next-line no-unused-vars -- Called by the spreadsheet menu.
function showPlaidInstitutionConnectionDialog(): void {
  const dialog = HtmlService.createHtmlOutputFromFile("PlaidInstitutionConnection")
    .setWidth(480)
    .setHeight(300);
  SpreadsheetApp.getUi().showModalDialog(dialog, "Connect Plaid Institution");
}

// oxlint-disable-next-line no-unused-vars -- Called from the dialog through google.script.run.
function startPlaidInstitutionConnection(): PlaidConnectionStart {
  const origin = plaidPrivateApiOrigin_();
  const identityToken = plaidOwnerIdentityToken_();
  let response: GoogleAppsScript.URL_Fetch.HTTPResponse;
  try {
    response = UrlFetchApp.fetch(`${origin}${PLAID_CONNECTION_API_PATH}`, {
      method: "post",
      headers: { Authorization: `Bearer ${identityToken}` },
      followRedirects: false,
      validateHttpsCertificates: true,
      muteHttpExceptions: true,
    });
  } catch {
    throw new Error("Could not start a connection. Check setup and try again.");
  }

  if (response.getResponseCode() !== HttpStatus.Ok) {
    throw new Error("Could not start a connection. Check setup and try again.");
  }
  const result = parsePlaidConnectionStart_(response.getContentText());
  if (result === null) throw new Error("Could not start a connection. Check setup and try again.");
  return result;
}

// oxlint-disable-next-line no-unused-vars -- Called from the dialog through google.script.run.
function getPlaidInstitutionConnectionStatus(sessionRef: string): PlaidConnectionStatus {
  if (typeof sessionRef !== "string" || !/^[0-9a-f]{64}$/.test(sessionRef)) {
    return { status: "check_error", message: PLAID_CONNECTION_CHECK_ERROR };
  }

  try {
    const origin = plaidPrivateApiOrigin_();
    const identityToken = plaidOwnerIdentityToken_();
    const response = UrlFetchApp.fetch(`${origin}${PLAID_CONNECTION_API_PATH}/${sessionRef}`, {
      method: "get",
      headers: { Authorization: `Bearer ${identityToken}` },
      followRedirects: false,
      validateHttpsCertificates: true,
      muteHttpExceptions: true,
    });
    if (response.getResponseCode() === HttpStatus.NotFound) return { status: "unconfirmed" };
    const statusCode = response.getResponseCode();
    if (statusCode !== HttpStatus.Ok) {
      return {
        status: "check_error",
        message: `Status check failed (HTTP ${statusCode}). Try again.`,
      };
    }
    return (
      parsePlaidConnectionStatus_(response.getContentText()) ?? {
        status: "check_error",
        message: PLAID_CONNECTION_CHECK_ERROR,
      }
    );
  } catch (error) {
    return {
      status: "check_error",
      message: `Could not check the connection: ${String(error)}`,
    };
  }
}

function plaidPrivateApiOrigin_(): string {
  const origin = PropertiesService.getScriptProperties().getProperty(PRIVATE_API_ORIGIN_PROPERTY);
  if (!isPrivateApiOrigin_(origin)) {
    throw new Error(
      "Setup error: Set PRIVATE_API_ORIGIN to the HTTPS private Cloud Run service origin.",
    );
  }
  return origin;
}

function plaidOwnerIdentityToken_(): string {
  try {
    const token = ScriptApp.getIdentityToken();
    if (token) return token;
  } catch {
    // Return a fixed authorization message without exposing token errors.
  }
  throw new Error("Authorization error: Apps Script could not provide an identity token.");
}

function parsePlaidConnectionStart_(body: string): PlaidConnectionStart | null {
  let value: unknown;
  try {
    value = JSON.parse(body);
  } catch {
    return null;
  }
  if (!isPlaidConnectionObject_(value)) return null;
  const hostedLinkUrl = value.hostedLinkUrl;
  const sessionRef = value.sessionRef;
  if (
    typeof hostedLinkUrl !== "string" ||
    !/^https:\/\/secure\.plaid\.com\/hl\/[A-Za-z0-9_-]+$/.test(hostedLinkUrl) ||
    typeof sessionRef !== "string" ||
    !/^[0-9a-f]{64}$/.test(sessionRef)
  ) {
    return null;
  }
  return { hostedLinkUrl, sessionRef };
}

function parsePlaidConnectionStatus_(body: string): PlaidConnectionStatus | null {
  let value: unknown;
  try {
    value = JSON.parse(body);
  } catch {
    return null;
  }
  if (!isPlaidConnectionObject_(value) || typeof value.status !== "string") return null;
  if (
    value.status === "waiting_for_link" ||
    value.status === "processing" ||
    value.status === "succeeded" ||
    value.status === "cancelled" ||
    value.status === "unconfirmed"
  ) {
    return { status: value.status };
  }
  if (
    value.status === "failed" &&
    (value.reason === "link_error" ||
      value.reason === "invalid_completion" ||
      value.reason === "exchange_failed" ||
      value.reason === "processing_failed")
  ) {
    return { status: "failed", reason: value.reason };
  }
  return null;
}

function isPlaidConnectionObject_(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isPrivateApiOrigin_(value: string | null): value is string {
  return (
    value !== null && /^https:\/\/(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+run\.app$/i.test(value)
  );
}
