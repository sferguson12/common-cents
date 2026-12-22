// oxlint-disable-next-line no-unused-vars -- Used by account workflows that resolve managed types.
function readManagedAccountTypes_(tab: ResolvedTabLayoutTab): Set<string> {
  return new Set(
    readTabColumns_(tab, ["type", "managed"])
      .filter(
        (row) => row.managed === true && typeof row.type === "string" && row.type.trim() !== "",
      )
      .map((row) => row.type as string),
  );
}
