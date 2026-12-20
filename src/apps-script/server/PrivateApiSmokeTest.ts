const PRIVATE_API_ORIGIN_PROPERTY = "PRIVATE_API_ORIGIN";
const PRIVATE_API_HELLO_BODY = "Hello from Common Cents";

// oxlint-disable-next-line no-unused-vars -- Run manually from the Apps Script editor.
function testPrivateApiHello(): void {
  const origin = PropertiesService.getScriptProperties().getProperty(PRIVATE_API_ORIGIN_PROPERTY);
  if (!isPrivateApiOrigin_(origin)) {
    throw new Error(
      "Setup error: Set PRIVATE_API_ORIGIN to the HTTPS origin of the private Cloud Run service.",
    );
  }

  let identityToken: string | null;
  try {
    identityToken = ScriptApp.getIdentityToken();
  } catch {
    throw new Error("Authorization error: Apps Script could not provide an identity token.");
  }
  if (!identityToken) {
    throw new Error("Authorization error: Apps Script could not provide an identity token.");
  }

  let response: GoogleAppsScript.URL_Fetch.HTTPResponse;
  try {
    response = UrlFetchApp.fetch(`${origin}/hello`, {
      method: "get",
      headers: { Authorization: `Bearer ${identityToken}` },
      followRedirects: false,
      validateHttpsCertificates: true,
      muteHttpExceptions: true,
    });
  } catch {
    throw new Error("Transport error: The private API hello request failed.");
  }

  const status = response.getResponseCode();
  if (status !== HttpStatus.Ok || response.getContentText() !== PRIVATE_API_HELLO_BODY) {
    throw new Error(`Unexpected response from the private API (HTTP ${status}).`);
  }

  Logger.log("Private API hello check passed.");
}

function isPrivateApiOrigin_(value: string | null): value is string {
  return (
    value !== null && /^https:\/\/(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+run\.app$/i.test(value)
  );
}
