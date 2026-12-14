// oxlint-disable-next-line no-unused-vars -- Shared by Apps Script operations that read Settings.
enum SettingName {
  HourlyRate = "Hourly Rate",
  MatchingDateRange = "Matching Date Range",
}

type SettingValue = string | number | boolean | Date;

// oxlint-disable-next-line no-unused-vars -- Called from matching dialogs and Apps Script features.
function getSettingValue(settingName: SettingName): SettingValue {
  const { tab, row } = resolveSettingRow_(settingName);
  return tab.sheet.getRange(row, tab.columns.value).getValues()[0][0] as SettingValue;
}

// oxlint-disable-next-line no-unused-vars -- Called by Apps Script features that save Settings values.
function setSettingValue(settingName: SettingName, value: SettingValue): void {
  const { tab, row } = resolveSettingRow_(settingName);
  tab.sheet.getRange(row, tab.columns.value).setValue(value);
}

function resolveSettingRow_(settingName: SettingName): {
  tab: ResolvedTabLayoutTab;
  row: number;
} {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const { settings } = resolveTabLayout_(spreadsheet, [
    { id: "settings", columns: ["setting", "value"] },
  ]);
  const rowCount = Math.max(0, settings.sheet.getLastRow() - 1);
  const names = rowCount
    ? settings.sheet
        .getRange(2, settings.columns.setting, rowCount, 1)
        .getValues()
        .map(([value]) => value)
    : [];
  const matches = names.flatMap((value, index) =>
    typeof value === "string" && value.toLowerCase() === settingName.toLowerCase()
      ? [index + 2]
      : [],
  );
  if (matches.length === 0) throw new Error(`Setting "${settingName}" is missing.`);
  if (matches.length > 1) throw new Error(`Setting "${settingName}" is ambiguous.`);
  return { tab: settings, row: matches[0] };
}
