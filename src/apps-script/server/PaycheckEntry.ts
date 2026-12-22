type PaycheckEntryInput = {
  accountId: string;
  values: Array<{ setupRow: number; value: string }>;
};
type PaycheckEntryResult =
  | { status: "created"; message: string; inserted: number }
  | { status: "failed"; message: string };
type PaycheckSetupField = {
  setupRow: number;
  lineItem: string;
  type: "" | "Income" | "Deduction";
  valueType: "Number" | "Date" | "Currency";
  required: boolean;
};
type PaycheckAccount = {
  id: string;
  name: string;
  institution: string;
  accountNumber: string;
};

// oxlint-disable-next-line no-unused-vars -- Called from the paycheck dialog.
function getPaycheckEntryOptions(): { accounts: Array<{ id: string; label: string }> } {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const tab = resolveTabLayout_(spreadsheet, [
    { id: "accounts", columns: ["accountId", "name", "institution", "type", "visibility"] },
  ]).accounts;
  const accounts = readTabColumns_(tab, ["accountId", "name", "institution", "type", "visibility"])
    .filter(
      (row) =>
        row.type === "Paycheck" &&
        row.visibility === "Show" &&
        typeof row.accountId === "string" &&
        row.accountId.trim() !== "" &&
        typeof row.name === "string" &&
        row.name.trim() !== "",
    )
    .map((row) => ({
      id: String(row.accountId),
      name: String(row.name),
      institution: String(row.institution ?? ""),
    }))
    .sort((a, b) => a.name.localeCompare(b.name) || a.institution.localeCompare(b.institution));
  return {
    accounts: accounts.map((account) => ({
      id: account.id,
      label: account.institution ? `${account.name} — ${account.institution}` : account.name,
    })),
  };
}

// oxlint-disable-next-line no-unused-vars -- Called from the paycheck dialog.
function getPaycheckSetup(accountId: string): PaycheckSetupField[] {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const tabs = resolveTabLayout_(spreadsheet, [
    {
      id: "accounts",
      columns: ["accountId", "name", "institution", "accountNumber", "type", "visibility"],
    },
    {
      id: "paycheck-setup",
      columns: ["accountId", "lineItem", "type", "value", "required", "visibility"],
    },
  ]);
  findPaycheckAccount_(tabs.accounts, accountId);
  const shown = readPaycheckSetup_(tabs["paycheck-setup"], accountId).filter(
    (row) => row.visibility === "Show",
  );
  validatePaycheckSetup_(shown);
  return shown.map(({ setupRow, lineItem, type, valueType, required }) => ({
    setupRow,
    lineItem,
    type,
    valueType,
    required,
  }));
}

// oxlint-disable-next-line no-unused-vars -- Called from the paycheck dialog.
function createPaycheck(input: PaycheckEntryInput): PaycheckEntryResult {
  let writeStarted = false;
  let sheetName = "Transactions";
  let rowRange = "";
  try {
    if (
      !input ||
      typeof input.accountId !== "string" ||
      !input.accountId.trim() ||
      !Array.isArray(input.values)
    ) {
      throw new Error("Select an available paycheck account and enter its configured fields.");
    }
    if (
      input.values.some(
        (entry) =>
          !entry ||
          !Number.isInteger(entry.setupRow) ||
          entry.setupRow < 2 ||
          typeof entry.value !== "string",
      )
    ) {
      throw new Error("Paycheck fields are invalid. Review the entered values.");
    }
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    const tabs = resolveTabLayout_(spreadsheet, [
      {
        id: "accounts",
        columns: ["accountId", "name", "institution", "accountNumber", "type", "visibility"],
      },
      {
        id: "paycheck-setup",
        columns: [
          "accountId",
          "lineItem",
          "type",
          "value",
          "required",
          "visibility",
          "category",
          "tags",
        ],
      },
      {
        id: "transactions",
        columns: [
          "date",
          "description",
          "note",
          "category",
          "amount",
          "tags",
          "account",
          "accountNumber",
          "accountId",
          "transactionId",
          "source",
          "sourceTransactionId",
          "institution",
          "month",
          "week",
          "checkNumber",
          "fullDescription",
          "statementDate",
          "transferId",
          "dateAdded",
          "metadata",
        ],
      },
    ]);
    const account = findPaycheckAccount_(tabs.accounts, input.accountId);
    const setupTab = tabs["paycheck-setup"];
    const setup = readPaycheckSetup_(setupTab, input.accountId);
    const shown = setup.filter((row) => row.visibility === "Show");
    const {
      payDate: payDateField,
      grossPay: grossField,
      netPay: netField,
    } = validatePaycheckSetup_(shown);
    const submitted = new Map<number, string>();
    for (const entry of input.values) {
      if (submitted.has(entry.setupRow))
        throw new Error("A paycheck field was submitted more than once.");
      const row = shown.find((candidate) => candidate.setupRow === entry.setupRow);
      if (
        !row ||
        row.setupRow === netField.setupRow ||
        (row.valueType === "Currency" && row.lineItem === "Net Pay")
      )
        throw new Error("A submitted paycheck field is not editable.");
      submitted.set(entry.setupRow, entry.value.trim());
    }
    const parsed = new Map<number, string | number>();
    let cents = 0;
    for (const row of shown) {
      if (row.setupRow === netField.setupRow) continue;
      const value = submitted.get(row.setupRow) ?? "";
      if (!value) {
        if (row.required) throw new Error(`${row.lineItem} is required.`);
        continue;
      }
      if (row.valueType === "Currency") {
        const amount = parsePaycheckCurrency_(value, row.type);
        const signed = row.type === "Deduction" ? -amount : amount;
        cents += signed;
        if (!Number.isSafeInteger(cents))
          throw new Error(`${row.lineItem} is outside the supported amount range.`);
        parsed.set(row.setupRow, signed / 100);
      } else if (row.valueType === "Number") {
        if (!/^[+-]?(?:(?:\d+\.?\d*)|(?:\.\d+))(?:[eE][+-]?\d+)?$/.test(value)) {
          throw new Error(`${row.lineItem} must be a decimal number.`);
        }
        const number = Number(value);
        if (!Number.isFinite(number)) throw new Error(`${row.lineItem} must be a number.`);
        if (row.lineItem === "Pay Period" && (!Number.isInteger(number) || number <= 0))
          throw new Error("Pay Period must be a positive whole number.");
        parsed.set(row.setupRow, number);
      } else {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(value))
          throw new Error(`${row.lineItem} must be a date in YYYY-MM-DD format.`);
        const [year, month, day] = value.split("-").map(Number);
        const check = new Date(Date.UTC(year, month - 1, day));
        if (
          check.getUTCFullYear() !== year ||
          check.getUTCMonth() !== month - 1 ||
          check.getUTCDate() !== day
        )
          throw new Error(`${row.lineItem} must be a real calendar date.`);
        parsed.set(row.setupRow, value);
      }
    }
    if (!parsed.has(payDateField.setupRow)) throw new Error("Pay Date is required.");
    if (!parsed.has(grossField.setupRow)) throw new Error("Gross Pay is required.");
    if (cents < 0) throw new Error("Deductions exceed income. Check the paycheck amounts.");
    const netCents = cents;
    const monetaryRows = shown.filter((row) => row.valueType === "Currency");
    for (const row of monetaryRows) {
      if (
        !String(
          setupTab.sheet.getRange(row.setupRow, setupTab.columns.category).getValues()[0][0] ?? "",
        ).trim()
      ) {
        if (row.setupRow === netField.setupRow || parsed.has(row.setupRow))
          throw new Error(`Choose a category for ${row.lineItem} in Paycheck Setup.`);
      }
    }
    const timezone = spreadsheet.getSpreadsheetTimeZone();
    const payDateText = String(parsed.get(payDateField.setupRow));
    const transactionDate = Utilities.parseDate(payDateText, timezone, "yyyy-MM-dd");
    const dateAdded = Utilities.parseDate(
      Utilities.formatDate(new Date(), timezone, "yyyy-MM-dd"),
      timezone,
      "yyyy-MM-dd",
    );
    const contextFields = shown
      .filter(
        (row) =>
          row.valueType !== "Currency" &&
          row.setupRow !== payDateField.setupRow &&
          parsed.has(row.setupRow),
      )
      .map((row) => ({
        lineItem: row.lineItem,
        valueType: row.valueType,
        value: parsed.get(row.setupRow),
      }));
    const rows = shown
      .filter(
        (row) =>
          row.valueType === "Currency" &&
          (row.setupRow === netField.setupRow || parsed.has(row.setupRow)),
      )
      .map((row) => {
        const category = String(
          setupTab.sheet.getRange(row.setupRow, setupTab.columns.category).getValues()[0][0] ?? "",
        );
        const tags = String(
          setupTab.sheet.getRange(row.setupRow, setupTab.columns.tags).getValues()[0][0] ?? "",
        );
        const amount =
          row.setupRow === netField.setupRow
            ? netCents === 0
              ? 0
              : -netCents / 100
            : Number(parsed.get(row.setupRow));
        return createTransactionRow_({
          date: transactionDate,
          dateAdded,
          description: `${account.institution} - ${row.lineItem}`,
          note: "",
          category,
          amount,
          tags,
          account,
          checkNumber: "",
          transferId: "",
          sourceTransactionId: "",
          transactionId: Utilities.getUuid(),
          metadata:
            row.setupRow === grossField.setupRow
              ? JSON.stringify({ paycheck: { fields: contextFields } })
              : "",
        });
      });
    const transactionTab = tabs.transactions;
    sheetName = transactionTab.sheet.getName();
    const insertionRow = findTransactionInsertionRow_(transactionTab, transactionDate);
    rowRange = `${insertionRow}:${insertionRow + rows.length - 1}`;
    const preparedWrites = prepareTransactionRows_(transactionTab, rows);
    writeStarted = true;
    insertTransactionRows_(transactionTab, insertionRow, rows.length);
    writePreparedTransactionRows_(transactionTab, insertionRow, preparedWrites);
    SpreadsheetApp.flush();
    return { status: "created", message: "Paycheck added.", inserted: rows.length };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Paycheck could not be added.";
    return {
      status: "failed",
      message: writeStarted
        ? `${message} The paycheck may be incomplete on ${sheetName}${rowRange ? `, rows ${rowRange}` : ""}. Review those rows before submitting again.`
        : message,
    };
  }
}

function findPaycheckAccount_(tab: ResolvedTabLayoutTab, id: string): PaycheckAccount {
  const rows = readTabColumns_(tab, [
    "accountId",
    "name",
    "institution",
    "accountNumber",
    "type",
    "visibility",
  ]);
  const row = rows.find(
    (entry) =>
      entry.accountId === id &&
      entry.type === "Paycheck" &&
      entry.visibility === "Show" &&
      typeof entry.name === "string" &&
      entry.name.trim() !== "",
  );
  if (!row) throw new Error("Select an available paycheck account.");
  return {
    id,
    name: String(row.name ?? ""),
    institution: String(row.institution ?? ""),
    accountNumber: String(row.accountNumber ?? ""),
  };
}

function readPaycheckSetup_(
  tab: ResolvedTabLayoutTab,
  id: string,
): Array<PaycheckSetupField & { visibility: string }> {
  const lastRow = tab.sheet.getLastRow();
  if (lastRow < 2) return [];
  const values = tab.sheet.getRange(2, 1, lastRow - 1, tab.sheet.getLastColumn()).getValues();
  return values.flatMap((values, index) => {
    const cell = (key: string) => values[tab.columns[key] - 1];
    if (cell("accountId") !== id) return [];
    if (cell("visibility") !== "Show") return [];
    const type = String(cell("type") ?? "");
    const valueType = String(cell("value") ?? "");
    if (
      !["", "Income", "Deduction"].includes(type) ||
      !["Number", "Date", "Currency"].includes(valueType)
    )
      throw new Error(`Paycheck Setup row ${index + 2} has an unsupported field definition.`);
    return [
      {
        setupRow: index + 2,
        lineItem: String(cell("lineItem") ?? ""),
        type: type as PaycheckSetupField["type"],
        valueType: valueType as PaycheckSetupField["valueType"],
        required: cell("required") === true,
        visibility: String(cell("visibility") ?? ""),
      },
    ];
  });
}

function validatePaycheckSetup_(shown: Array<PaycheckSetupField & { visibility: string }>): {
  payDate: PaycheckSetupField;
  grossPay: PaycheckSetupField;
  netPay: PaycheckSetupField;
} {
  const requiredRole = (
    lineItem: string,
    type: PaycheckSetupField["type"],
    valueType: PaycheckSetupField["valueType"],
    required: boolean,
  ): PaycheckSetupField => {
    const matches = shown.filter((row) => row.lineItem === lineItem);
    if (
      matches.length !== 1 ||
      matches[0].type !== type ||
      matches[0].valueType !== valueType ||
      (required && !matches[0].required)
    ) {
      throw new Error(
        `Paycheck Setup must contain one shown ${lineItem} field configured as ${type || "informational"} ${valueType}${required ? " and required" : ""}.`,
      );
    }
    return matches[0];
  };
  const payDate = requiredRole("Pay Date", "", "Date", true);
  const grossPay = requiredRole("Gross Pay", "Income", "Currency", true);
  const netPay = requiredRole("Net Pay", "Deduction", "Currency", false);
  if (shown.some((row) => !row.lineItem)) {
    throw new Error("Paycheck Setup contains a shown field without a line item name.");
  }
  if (
    shown.some(
      (row) =>
        (row.valueType === "Currency" && row.setupRow !== netPay.setupRow && !row.type) ||
        (row.valueType !== "Currency" && row.type !== ""),
    )
  ) {
    throw new Error(
      "Paycheck Setup must assign Income or Deduction to currency fields and leave informational fields blank.",
    );
  }
  return { payDate, grossPay, netPay };
}

function parsePaycheckCurrency_(input: string, type: string): number {
  const parenthesized = input.startsWith("(") || input.endsWith(")");
  if (parenthesized && !/^\([^()]+\)$/.test(input)) {
    throw new Error("Enter a valid currency amount with balanced parentheses.");
  }
  const body = parenthesized ? input.slice(1, -1) : input;
  if (parenthesized && body.startsWith("-")) {
    throw new Error("Do not combine deduction parentheses with a minus sign.");
  }
  const negative = parenthesized || body.startsWith("-");
  const raw = body.replace(/^-/, "").replace(/^\$/, "");
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$|^\.\d{1,2}$/.test(raw))
    throw new Error("Enter a valid currency amount with no more than two decimal places.");
  if (negative && type !== "Deduction") throw new Error("Income amounts cannot be negative.");
  const [dollars, fraction = ""] = raw.replace(/,/g, "").split(".");
  const cents = Number(dollars || 0) * 100 + Number(fraction.padEnd(2, "0") || 0);
  if (!Number.isSafeInteger(cents)) throw new Error("Enter a smaller currency amount.");
  return cents;
}
