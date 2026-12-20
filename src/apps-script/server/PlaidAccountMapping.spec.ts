import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { transformSync } from "esbuild";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HttpStatus } from "../../cloud-run/shared/http-status.js";

const smokeSource = readFileSync(new URL("./PrivateApiSmokeTest.ts", import.meta.url), "utf8");
const httpStatusSource = readFileSync(new URL("./shared/HttpStatus.ts", import.meta.url), "utf8");
const spreadsheetValuesSource = readFileSync(
  new URL("./shared/SpreadsheetValues.ts", import.meta.url),
  "utf8",
);
const connectionSource = readFileSync(
  new URL("./PlaidInstitutionConnection.ts", import.meta.url),
  "utf8",
);
const textValidationSource = readFileSync(
  new URL("./shared/TextValidation.ts", import.meta.url),
  "utf8",
);
const mappingSource = readFileSync(new URL("./PlaidAccountMapping.ts", import.meta.url), "utf8");
const script = [
  httpStatusSource,
  smokeSource,
  spreadsheetValuesSource,
  textValidationSource,
  connectionSource,
  mappingSource,
]
  .map((source) => transformSync(source, { loader: "ts", target: "es2020" }).code)
  .join("\n");

type AccountRow = Record<string, string | null>;

function makeContext(accountRows: AccountRow[], plaidAccounts = [plaidAccount]) {
  const setValues = vi.fn();
  const getRange = vi.fn(() => ({ setValues }));
  const flush = vi.fn();
  const accountTab = {
    sheet: { getRange },
    columns: { source: 4, sourceConnectionId: 5, sourceAccountId: 6, sourceAccountType: 7 },
  };
  const resolveTabLayout = vi.fn(() => ({ accounts: accountTab }));
  const readTabColumns = vi.fn(() => accountRows);
  const fetch = vi.fn(() => ({
    getResponseCode: () => HttpStatus.Ok,
    getContentText: () => JSON.stringify({ accounts: plaidAccounts }),
  }));
  const context = createContext({
    PropertiesService: {
      getScriptProperties: () => ({ getProperty: () => "https://private-api-abc.a.run.app" }),
    },
    ScriptApp: { getIdentityToken: () => "owner-identity-token" },
    UrlFetchApp: { fetch },
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ({}),
      flush,
    },
    resolveTabLayout_: resolveTabLayout,
    readTabColumns_: readTabColumns,
  });
  runInContext(script, context);
  return { context, fetch, flush, getRange, setValues };
}

const plaidAccount = {
  accountId: "plaid-account-1",
  name: "Checking",
  officialName: null,
  mask: "1234",
  type: "depository",
  subtype: "checking",
};

function unmappedAccount(accountId: string, name: string): AccountRow {
  return {
    accountId,
    name,
    institution: "Common Cents Bank",
    source: "",
    sourceConnectionId: "",
    sourceAccountId: "",
  };
}

describe("Plaid account mapping Apps Script", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("writes the selected mapping and Plaid type to four contiguous cells and flushes once", () => {
    const { context, getRange, setValues, flush } = makeContext([
      unmappedAccount("cc-1", "Checking"),
    ]);

    const result = runInContext(
      'savePlaidAccountMapping("item-1", "plaid-account-1", "cc-1", "depository")',
      context,
    );

    expect(result.status).toBe("saved");
    expect(getRange).toHaveBeenCalledWith(2, 4, 1, 4);
    expect(setValues).toHaveBeenCalledWith([["Plaid", "item-1", "plaid-account-1", "depository"]]);
    expect(flush).toHaveBeenCalledOnce();
  });

  it("keeps whitespace-only registered account text in the picker", () => {
    const { context, setValues, flush } = makeContext([
      unmappedAccount(" ", " "),
      unmappedAccount("", "Missing ID"),
      unmappedAccount("missing-name", ""),
    ]);

    const result = runInContext('getPlaidMappingAccounts("item-1")', context);

    expect(result.commonCentsAccountCount).toBe(1);
    expect(result.accountChoices).toEqual([
      { id: " ", name: " ", institution: "Common Cents Bank" },
    ]);
    expect(setValues).not.toHaveBeenCalled();
    expect(flush).not.toHaveBeenCalled();
  });

  it("writes a whitespace-only provider type verbatim", () => {
    const { context, setValues, flush } = makeContext([unmappedAccount("cc-1", "Checking")]);
    const saveResult = runInContext(
      'savePlaidAccountMapping("item-1", "plaid-account-1", "cc-1", " ")',
      context,
    );

    expect(saveResult.status).toBe("saved");
    expect(setValues).toHaveBeenCalledWith([["Plaid", "item-1", "plaid-account-1", " "]]);
    expect(flush).toHaveBeenCalledOnce();
  });

  it("rejects an empty provider type before writing", () => {
    const { context, setValues, flush } = makeContext([unmappedAccount("cc-1", "Checking")]);

    const result = runInContext(
      'savePlaidAccountMapping("item-1", "plaid-account-1", "cc-1", "")',
      context,
    );

    expect(result.status).toBe("failed");
    expect(setValues).not.toHaveBeenCalled();
    expect(flush).not.toHaveBeenCalled();
  });

  it("preserves a Plaid account already mapped to another Common Cents account", () => {
    const existingMapping: AccountRow = {
      ...unmappedAccount("cc-existing", "Existing"),
      source: "Plaid",
      sourceConnectionId: "item-1",
      sourceAccountId: "plaid-account-1",
    };
    const { context, setValues, flush } = makeContext([
      existingMapping,
      unmappedAccount("cc-target", "Target"),
    ]);

    const result = runInContext(
      'savePlaidAccountMapping("item-1", "plaid-account-1", "cc-target", "depository")',
      context,
    );

    expect(result.status).toBe("failed");
    expect(setValues).not.toHaveBeenCalled();
    expect(flush).not.toHaveBeenCalled();
  });

  it("reports an uncertain result when the spreadsheet write fails", () => {
    const { context, setValues, flush } = makeContext([unmappedAccount("cc-1", "Checking")]);
    setValues.mockImplementation(() => {
      throw new Error("Sheet write failed");
    });

    const result = runInContext(
      'savePlaidAccountMapping("item-1", "plaid-account-1", "cc-1", "depository")',
      context,
    );

    expect(result.status).toBe("uncertain");
    expect(flush).not.toHaveBeenCalled();
  });

  it("shows an existing mapping when the dialog reloads the saved account snapshot", () => {
    const mappedAccount: AccountRow = {
      ...unmappedAccount("cc-1", "Checking"),
      source: "Plaid",
      sourceConnectionId: "item-1",
      sourceAccountId: "plaid-account-1",
    };
    const { context, fetch } = makeContext([mappedAccount]);

    const result = runInContext('getPlaidMappingAccounts("item-1")', context);

    expect(fetch).toHaveBeenCalledWith(
      "https://private-api-abc.a.run.app/plaid/items/accounts",
      expect.objectContaining({ method: "post", payload: '{"itemId":"item-1"}' }),
    );
    expect(result.commonCentsAccountCount).toBe(1);
    expect(result.accountChoices).toEqual([]);
    expect(result.accounts[0].mappedCommonCentsAccount).toEqual({
      id: "cc-1",
      name: "Checking",
      institution: "Common Cents Bank",
    });
  });

  it("returns Plaid accounts sorted by name, ignoring case and ties by account ID", () => {
    const { context } = makeContext(
      [],
      [
        { ...plaidAccount, accountId: "account-z", name: "Savings" },
        { ...plaidAccount, accountId: "account-b", name: "checking" },
        { ...plaidAccount, accountId: "account-a", name: "Checking" },
      ],
    );

    const result = runInContext('getPlaidMappingAccounts("item-1")', context);

    expect(
      result.accounts.map((account: { name: string; accountId: string }) => account.accountId),
    ).toEqual(["account-a", "account-b", "account-z"]);
  });
});
