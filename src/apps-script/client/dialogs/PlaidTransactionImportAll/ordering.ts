type AccountGroupLabel = {
  institutionName: string;
  accountLabel: string;
};

export function sortAccountGroups<T extends AccountGroupLabel>(groups: T[]): T[] {
  const institutions = [...new Set(groups.map((group) => group.institutionName))];
  institutions.sort((left, right) => left.localeCompare(right, undefined, { sensitivity: "base" }));
  return institutions.flatMap((institutionName) =>
    groups
      .filter((group) => group.institutionName === institutionName)
      .sort((left, right) =>
        left.accountLabel.localeCompare(right.accountLabel, undefined, { sensitivity: "base" }),
      ),
  );
}
