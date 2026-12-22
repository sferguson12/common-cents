type ManualBalanceEntryInput = {
  accountId: string;
  date: string;
  balance: string;
};

type ManualBalanceEntryAccountRow = {
  accountId: string | number | boolean | Date | null;
  name: string | number | boolean | Date | null;
  accountNumber: string | number | boolean | Date | null;
  institution: string | number | boolean | Date | null;
  type: string | number | boolean | Date | null;
  class: string | number | boolean | Date | null;
  source: string | number | boolean | Date | null;
  visibility: string | number | boolean | Date | null;
};

type ManualBalanceEntryAccountOption = {
  accountId: string;
  label: string;
  name: string;
  accountNumber: string;
  institution: string;
  class: string;
  type: string;
};

type ManualBalanceEntryOptions = {
  today: string;
  accounts: ManualBalanceEntryAccountOption[];
};

type ManualBalanceEntryResult =
  | { status: "created"; message: string; id: string; today: string }
  | { status: "failed" | "uncertain"; message: string };

const MANUAL_BALANCE_ENTRY_ACCOUNT_COLUMNS = [
  "accountId",
  "name",
  "accountNumber",
  "institution",
  "type",
  "class",
  "source",
  "visibility",
];

const MANUAL_BALANCE_ENTRY_AMOUNT_PATTERN = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/;

// oxlint-disable-next-line no-unused-vars -- Called by the spreadsheet menu.
function showManualBalanceDialog(): void {
  if (!hasSpreadsheetInitializationRecord_()) {
    showDialogOrInitializationRequired_("ManualBalanceUpdateDialog", "Update Balance", 420, 620);
    return;
  }
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const template = HtmlService.createTemplateFromFile("ManualBalanceUpdateDialog");
  template.today = Utilities.formatDate(
    new Date(),
    spreadsheet.getSpreadsheetTimeZone(),
    "yyyy-MM-dd",
  );
  const dialog = template.evaluate().setWidth(420).setHeight(620);
  SpreadsheetApp.getUi().showModalDialog(dialog, "Update Balance");
}

// oxlint-disable-next-line no-unused-vars -- Called from the manual balance dialog.
function getManualBalanceEntryOptions(): ManualBalanceEntryOptions {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const tabs = resolveTabLayout_(spreadsheet, [
    { id: "accounts", columns: MANUAL_BALANCE_ENTRY_ACCOUNT_COLUMNS },
    { id: "account-types", columns: ["type", "managed"] },
  ]);
  const managedTypes = readManagedAccountTypes_(tabs["account-types"]);
  const rows = readTabColumns_(
    tabs.accounts,
    MANUAL_BALANCE_ENTRY_ACCOUNT_COLUMNS,
  ) as ManualBalanceEntryAccountRow[];
  const accounts = rows
    .filter(
      (row) =>
        row.visibility === "Show" &&
        managedTypes.has(manualBalanceEntryText_(row.type)) &&
        (row.source === "Manual" || row.source === "CSV") &&
        manualBalanceEntryText_(row.accountId).trim() !== "" &&
        manualBalanceEntryText_(row.name).trim() !== "",
    )
    .map((row): ManualBalanceEntryAccountOption => {
      const name = manualBalanceEntryText_(row.name);
      const accountNumber = manualBalanceEntryText_(row.accountNumber);
      const institution = manualBalanceEntryText_(row.institution);
      const accountLabel = accountNumber ? `${name} (${accountNumber})` : name;
      return {
        accountId: manualBalanceEntryText_(row.accountId),
        label: institution ? `${accountLabel} - ${institution}` : accountLabel,
        name,
        accountNumber,
        institution,
        class: manualBalanceEntryText_(row.class),
        type: manualBalanceEntryText_(row.type),
      };
    })
    .sort((left, right) => left.name.localeCompare(right.name));
  const timezone = spreadsheet.getSpreadsheetTimeZone();
  return {
    today: Utilities.formatDate(new Date(), timezone, "yyyy-MM-dd"),
    accounts,
  };
}

// oxlint-disable-next-line no-unused-vars -- Called from the manual balance dialog.
function createManualBalanceEntry(data: ManualBalanceEntryInput): ManualBalanceEntryResult {
  const submittedAt = new Date();
  try {
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    const timezone = spreadsheet.getSpreadsheetTimeZone();
    const today = Utilities.formatDate(submittedAt, timezone, "yyyy-MM-dd");
    const input = validateManualBalanceEntry_(data, today);
    const result = recordBalanceHistory_(
      {
        kind: "manual",
        accountId: input.accountId,
        date: input.date,
        balance: input.balance,
      },
      submittedAt,
    );
    if (result.status !== "created") return result;
    return {
      ...result,
      today: Utilities.formatDate(new Date(), timezone, "yyyy-MM-dd"),
    };
  } catch (error) {
    return {
      status: "failed",
      message: error instanceof Error ? error.message : "Balance could not be added.",
    };
  }
}

function validateManualBalanceEntry_(
  data: ManualBalanceEntryInput,
  today: string,
): { accountId: string; date: string; balance: number } {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("The balance entry could not be prepared.");
  }
  const accountId = typeof data.accountId === "string" ? data.accountId.trim() : "";
  if (!accountId) throw new Error("Select an account.");
  const date = validateManualBalanceEntryDate_(data.date, today);
  return {
    accountId,
    date,
    balance: parseManualBalanceEntryAmount_(data.balance),
  };
}

function validateManualBalanceEntryDate_(date: string, today: string): string {
  if (typeof date !== "string") throw new Error("Enter a valid balance date.");
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!parts) throw new Error("Enter a valid balance date.");
  const year = Number(parts[1]);
  const month = Number(parts[2]);
  const day = Number(parts[3]);
  const calendarDate = new Date(0);
  calendarDate.setUTCHours(0, 0, 0, 0);
  calendarDate.setUTCFullYear(year, month - 1, day);
  if (
    calendarDate.getUTCFullYear() !== year ||
    calendarDate.getUTCMonth() !== month - 1 ||
    calendarDate.getUTCDate() !== day
  ) {
    throw new Error("Enter a valid balance date.");
  }
  if (date > today) throw new Error("Balance date cannot be in the future.");
  return date;
}

function parseManualBalanceEntryAmount_(balance: string): number {
  if (typeof balance !== "string" || !MANUAL_BALANCE_ENTRY_AMOUNT_PATTERN.test(balance.trim())) {
    throw new Error("Enter a valid balance amount.");
  }
  const amount = Number(balance);
  if (!isFiniteNumber_(amount)) throw new Error("Enter a valid balance amount.");
  return amount;
}

function manualBalanceEntryText_(value: string | number | boolean | Date | null): string {
  return value === null ? "" : String(value);
}
