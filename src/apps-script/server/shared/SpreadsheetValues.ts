// Keep strings beginning with "=" literal when writing them through Range.setValue(s).
// oxlint-disable-next-line no-unused-vars -- Called by other Apps Script global scripts.
function literalValue_(value: string): string {
  return value.startsWith("=") ? `'${value}` : value;
}
