// oxlint-disable-next-line no-unused-vars -- Called by report installers.
function createReportLogoBlob_(logoPath: string): GoogleAppsScript.Base.Blob {
  const fileName = logoPath.slice(logoPath.lastIndexOf("/") + 1);
  return Utilities.newBlob(Utilities.base64Decode(LOGO_PNG_BASE64), "image/png", fileName);
}
