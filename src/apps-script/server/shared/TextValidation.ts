// oxlint-disable-next-line no-unused-vars -- Called from other Apps Script global scripts.
function requiredText_(value: unknown, errorMessage: string): string {
  if (typeof value !== "string" || value.trim() === "") throw new Error(errorMessage);
  return value.trim();
}

// oxlint-disable-next-line no-unused-vars -- Called from other Apps Script global scripts.
function optionalText_(value: unknown, errorMessage: string): string {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") throw new Error(errorMessage);
  return value;
}
