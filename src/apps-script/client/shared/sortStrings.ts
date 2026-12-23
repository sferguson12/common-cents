export function sortStringsAlphabetically(values: string[]): string[] {
  return [...values].sort((left, right) =>
    left.localeCompare(right, undefined, { sensitivity: "base" }),
  );
}
