type PlaidMappingItem = {
  itemId: string;
  institutionName: string | null;
};

type PlaidMappingAccount = {
  accountId: string;
  name: string;
  officialName: string | null;
  mask: string | null;
  type: string;
  subtype: string | null;
  mappedCommonCentsAccount: { id: string; name: string; institution: string } | null;
};

type PlaidMappingAccountChoice = { id: string; name: string; institution: string };

type PlaidMappingAccountsResult = {
  accounts: PlaidMappingAccount[];
  accountChoices: PlaidMappingAccountChoice[];
  commonCentsAccountCount: number;
};

type PlaidMappingSaveResult = {
  status: "saved" | "failed" | "uncertain";
  message: string;
};

const PLAID_MAPPING_ACCOUNTS_COLUMNS = [
  "accountId",
  "name",
  "institution",
  "type",
  "source",
  "sourceConnectionId",
  "sourceAccountId",
  "sourceAccountType",
];

// oxlint-disable-next-line no-unused-vars -- Called by the spreadsheet menu.
function showPlaidAccountMappingDialog(): void {
  if (!hasSpreadsheetInitializationRecord_()) {
    showDialogOrInitializationRequired_("PlaidAccountMapping", "Map Plaid Accounts", 700, 680);
    return;
  }
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  if (!spreadsheet) throw new Error("The active spreadsheet is unavailable.");
  const template = HtmlService.createTemplateFromFile("PlaidAccountMapping");
  template.today = Utilities.formatDate(
    new Date(),
    spreadsheet.getSpreadsheetTimeZone(),
    "yyyy-MM-dd",
  );
  SpreadsheetApp.getUi().showModalDialog(
    template.evaluate().setWidth(700).setHeight(760),
    "Map Plaid Accounts",
  );
}

// oxlint-disable-next-line no-unused-vars -- Called from the dialog through google.script.run.
function getPlaidMappingItems(): PlaidMappingItem[] {
  const response = plaidMappingApiFetch_("GET", "/plaid/items");
  if (response.getResponseCode() !== HttpStatus.Ok) {
    throw new Error("Could not load connected institutions. Try again.");
  }
  return (JSON.parse(response.getContentText()) as { items: PlaidMappingItem[] }).items;
}

// oxlint-disable-next-line no-unused-vars -- Called from the dialog through google.script.run.
function getPlaidMappingAccounts(itemId: string): PlaidMappingAccountsResult {
  const response = plaidMappingApiFetch_("POST", "/plaid/items/accounts", { itemId });
  if (response.getResponseCode() !== HttpStatus.Ok) {
    throw new Error("Could not load the accounts for this institution. Try again.");
  }
  const accounts = (
    JSON.parse(response.getContentText()) as {
      accounts: Array<Omit<PlaidMappingAccount, "mappedCommonCentsAccount">>;
    }
  ).accounts;

  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  if (!spreadsheet) throw new Error("The active spreadsheet is unavailable.");
  const tabs = resolveTabLayout_(spreadsheet, [
    { id: "accounts", columns: PLAID_MAPPING_ACCOUNTS_COLUMNS },
    { id: "account-types", columns: ["type", "managed"] },
  ]);
  const accountsTab = tabs.accounts;
  const managedTypes = readManagedAccountTypes_(tabs["account-types"]);
  const accountRows = readTabColumns_(accountsTab, PLAID_MAPPING_ACCOUNTS_COLUMNS);
  const registeredAccounts = accountRows.filter(
    (row) => isNonEmptyString_(row.accountId) && isNonEmptyString_(row.name),
  );
  const accountChoices = registeredAccounts
    .filter(
      (row) =>
        managedTypes.has(String(row.type ?? "")) &&
        isBlank_(row.sourceConnectionId) &&
        isBlank_(row.sourceAccountId),
    )
    .map((row) => ({
      id: row.accountId as string,
      name: row.name as string,
      institution: typeof row.institution === "string" ? row.institution : "",
    }));

  return {
    commonCentsAccountCount: registeredAccounts.length,
    accountChoices,
    accounts: accounts
      .map((account) => {
        const mappedRow = accountRows.find(
          (row) =>
            row.source === "Plaid" &&
            row.sourceConnectionId === itemId &&
            row.sourceAccountId === account.accountId,
        );
        const mappedCommonCentsAccount = mappedRow
          ? {
              id: typeof mappedRow.accountId === "string" ? mappedRow.accountId : "",
              name: typeof mappedRow.name === "string" ? mappedRow.name : "",
              institution: typeof mappedRow.institution === "string" ? mappedRow.institution : "",
            }
          : null;
        return { ...account, mappedCommonCentsAccount };
      })
      .sort(
        (left, right) =>
          left.name.localeCompare(right.name, "en", { sensitivity: "base" }) ||
          left.accountId.localeCompare(right.accountId, "en"),
      ),
  };
}

// oxlint-disable-next-line no-unused-vars -- Called from the dialog through google.script.run.
function savePlaidAccountMapping(
  itemId: string,
  plaidAccountId: string,
  commonCentsAccountId: string,
  plaidAccountType: string,
): PlaidMappingSaveResult {
  if (!isNonEmptyString_(plaidAccountType)) {
    return {
      status: "failed",
      message: "The Plaid account type is unavailable. Reopen this dialog.",
    };
  }
  let writeStarted = false;
  try {
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    if (!spreadsheet) throw new Error("The active spreadsheet is unavailable.");
    const tabs = resolveTabLayout_(spreadsheet, [
      { id: "accounts", columns: PLAID_MAPPING_ACCOUNTS_COLUMNS },
      { id: "account-types", columns: ["type", "managed"] },
    ]);
    const accountsTab = tabs.accounts;
    const accountRows = readTabColumns_(accountsTab, PLAID_MAPPING_ACCOUNTS_COLUMNS);
    const existingMappingIndex = accountRows.findIndex(
      (row) =>
        row.source === "Plaid" &&
        row.sourceConnectionId === itemId &&
        row.sourceAccountId === plaidAccountId,
    );
    if (existingMappingIndex >= 0) {
      if (accountRows[existingMappingIndex].accountId === commonCentsAccountId) {
        return { status: "saved", message: "This account mapping is already saved." };
      }
      return {
        status: "failed",
        message: "This Plaid account is already mapped to another Common Cents account.",
      };
    }

    const targetIndex = accountRows.findIndex((row) => row.accountId === commonCentsAccountId);
    if (targetIndex < 0) {
      return { status: "failed", message: "The selected Common Cents account is unavailable." };
    }
    const target = accountRows[targetIndex];
    if (!readManagedAccountTypes_(tabs["account-types"]).has(String(target.type ?? ""))) {
      return { status: "failed", message: "Only managed accounts can be mapped to Plaid." };
    }
    if (!isBlank_(target.sourceConnectionId) || !isBlank_(target.sourceAccountId)) {
      return {
        status: "failed",
        message: "The selected Common Cents account already has a provider association.",
      };
    }

    const sourceColumns = [
      accountsTab.columns.source,
      accountsTab.columns.sourceConnectionId,
      accountsTab.columns.sourceAccountId,
      accountsTab.columns.sourceAccountType,
    ];
    if (
      sourceColumns.some((column, index) => index > 0 && column !== sourceColumns[index - 1] + 1)
    ) {
      return {
        status: "failed",
        message:
          "The Accounts source columns are not in the required order. Check setup and try again.",
      };
    }

    writeStarted = true;
    accountsTab.sheet
      .getRange(targetIndex + 2, accountsTab.columns.source, 1, 4)
      .setValues([
        ["Plaid", itemId, plaidAccountId, plaidAccountType].map((value) => literalValue_(value)),
      ]);
    SpreadsheetApp.flush();
    return { status: "saved", message: "Account mapping saved." };
  } catch {
    return writeStarted
      ? {
          status: "uncertain",
          message: "The save result is uncertain. Reopen this dialog to check the saved mapping.",
        }
      : {
          status: "failed",
          message: "Could not prepare the account mapping. Check setup and try again.",
        };
  }
}

function plaidMappingApiFetch_(
  method: "GET" | "POST",
  path: string,
  body?: { itemId: string },
): GoogleAppsScript.URL_Fetch.HTTPResponse {
  const options: GoogleAppsScript.URL_Fetch.URLFetchRequestOptions = {
    method: method === "GET" ? "get" : "post",
    headers: { Authorization: `Bearer ${plaidOwnerIdentityToken_()}` },
    followRedirects: false,
    validateHttpsCertificates: true,
    muteHttpExceptions: true,
  };
  if (body) {
    options.contentType = "application/json";
    options.payload = JSON.stringify(body);
  }
  return UrlFetchApp.fetch(`${plaidPrivateApiOrigin_()}${path}`, options);
}
