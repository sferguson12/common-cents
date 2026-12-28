import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import {
  makeAccountCreationEnvironment,
  physicalOrder,
  writeAccount,
  type FakeSheet,
  type CreateAccount,
  type CreatePlaidAccount,
  type CreateIncomeSource,
} from "./shared/testing/testHarness";

describe("manual Account creation", () => {
  let accounts: FakeSheet;
  let layout: FakeSheet;
  let uuid: Mock<() => string>;
  let formatDate: Mock<(date: Date, timezone: string, format: string) => string>;
  let flush: Mock<() => void>;
  let createAccount: CreateAccount;
  let createPlaidAccount: CreatePlaidAccount;
  let getAccountTypes: () => string[];
  let createIncomeSource: CreateIncomeSource;
  let paycheckSetup: FakeSheet;

  beforeEach(() => {
    vi.restoreAllMocks();
    uuid = vi.fn(() => "new-account-id");
    formatDate = vi.fn(() => "2026-12-06");
    flush = vi.fn();
    ({
      accounts,
      paycheckSetup,
      layout,
      createAccount,
      createPlaidAccount,
      getAccountTypes,
      createIncomeSource,
    } = makeAccountCreationEnvironment({
      uuid,
      formatDate,
      flush,
    }));
  });

  function createWithOpeningBalance(input: Record<string, unknown>) {
    return createAccount({
      openingBalanceDate: "2026-12-01",
      openingBalance: "0.00",
      ...input,
    });
  }

  it("creates manual and income accounts in row 2 when only reusable list formulas occupy that row", () => {
    const listColumns = ["sortedAccount", "sortedAccountId", "sortedInstitution"];
    for (const id of listColumns) accounts.formulas[1][physicalOrder.indexOf(id)] = "=SORT(...)";

    const account = createWithOpeningBalance({
      name: "Checking",
      accountNumber: "",
      institution: "Bank",
      type: "Checking",
      source: "Manual",
    });
    expect(account.status).toBe("created");
    expect(accounts.values[1][physicalOrder.indexOf("accountId")]).toBe("new-account-id");

    const income = createIncomeSource({
      name: "Paycheck",
      institution: "Employer",
      accountNumber: "",
    });
    expect(income.status).toBe("created");

    const incomeEnvironment = makeAccountCreationEnvironment({ uuid, formatDate, flush });
    for (const id of listColumns)
      incomeEnvironment.accounts.formulas[1][physicalOrder.indexOf(id)] = "=SORT(...)";
    const incomeOnly = incomeEnvironment.createIncomeSource({
      name: "Paycheck",
      institution: "Employer",
      accountNumber: "",
    });
    expect(incomeOnly.status).toBe("created");
    expect(incomeEnvironment.accounts.values[1][physicalOrder.indexOf("name")]).toBe("Paycheck");
  });

  it("rejects an existing Paycheck employer and name pair before writing either sheet", () => {
    const account = physicalOrder;
    accounts.values[1][account.indexOf("name")] = "Paycheck";
    accounts.values[1][account.indexOf("institution")] = "Employer";
    accounts.values[1][account.indexOf("type")] = "Paycheck";
    const result = createIncomeSource({
      name: "Paycheck",
      institution: "Employer",
      accountNumber: "",
    });
    expect(result).toEqual({
      status: "failed",
      message:
        "A paycheck income source already exists for this employer and account name. Choose a different account name.",
    });
    expect(accounts.writeCount).toBe(0);
    expect(paycheckSetup.writeCount).toBe(0);
  });

  it("creates one Paycheck account and all 18 default setup rows", () => {
    const result = createIncomeSource({
      name: " Paycheck ",
      institution: " Employer ",
      accountNumber: "0007",
    });
    expect(result).toEqual({
      status: "created",
      message: "Income source added.",
      id: "new-account-id",
    });
    expect(accounts.values[1][physicalOrder.indexOf("name")]).toBe("Paycheck");
    expect(accounts.values[1][physicalOrder.indexOf("institution")]).toBe("Employer");
    expect(accounts.values[1][physicalOrder.indexOf("accountNumber")]).toBe("0007");
    expect(accounts.values[1][physicalOrder.indexOf("type")]).toBe("Paycheck");
    expect(accounts.values[1][physicalOrder.indexOf("openingBalance")]).toBe("");
    expect(paycheckSetup.values.slice(1, 19).map((row) => row[3])).toEqual([
      "Pay Period",
      "Period Start",
      "Period End",
      "Pay Date",
      "Gross Pay",
      "Social Security",
      "Medicare",
      "Federal Tax",
      "State Tax",
      "City Tax",
      "Retirement",
      "Medical",
      "Dental",
      "Vision",
      "HSA",
      "FSA",
      "ESPP",
      "Net Pay",
    ]);
    expect(paycheckSetup.values[11][4]).toBe("Retirement");
    expect(paycheckSetup.values[11][5]).toBe("Deduction");
    expect(
      paycheckSetup.values
        .slice(1, 19)
        .every((row) => row[2] === "new-account-id" && row[7] === true),
    ).toBe(true);
    expect(flush).toHaveBeenCalledOnce();
    expect(paycheckSetup.bandings[0].getRange().getLastRow()).toBe(19);
    expect(paycheckSetup.protections).toHaveLength(0);
    expect(paycheckSetup.formatCalls).toContain("font:2:1:Overpass");
    expect(paycheckSetup.formatCalls).toContain("align:2:8:center");
    expect(paycheckSetup.formatCalls).toContain("number:2:3:@");
    expect(accounts.formatCalls).toContain(
      `number:2:${physicalOrder.indexOf("accountNumber") + 1}:@`,
    );
    expect(accounts.formatCalls).toContain(
      `number:2:${physicalOrder.indexOf("dateAdded") + 1}:m/d/yyyy`,
    );
  });

  it("preserves existing setup formulas and appends independent blocks", () => {
    paycheckSetup.formulas[1][0] = "existing source formula";
    paycheckSetup.formulas[1][1] = "existing name formula";
    const first = createIncomeSource({
      name: "Paycheck",
      institution: "Employer",
      accountNumber: "",
    });
    const second = createIncomeSource({
      name: "Bonus",
      institution: "Employer",
      accountNumber: "",
    });
    expect(first.status).toBe("created");
    expect(second.status).toBe("created");
    expect(paycheckSetup.formulas[1][0]).toBe("existing source formula");
    expect(paycheckSetup.formulas[1][1]).toBe("existing name formula");
    expect(paycheckSetup.values[1][2]).toBe("new-account-id");
    expect(paycheckSetup.values[19][2]).toBe("new-account-id");
    expect(paycheckSetup.values[19][3]).toBe("Pay Period");
  });

  it("allocates consecutive setup blocks after the last Account ID", () => {
    for (let index = 0; index < 3; index++)
      createIncomeSource({ name: `Paycheck ${index}`, institution: "Employer", accountNumber: "" });
    expect(paycheckSetup.values[1][3]).toBe("Pay Period");
    expect(paycheckSetup.values[19][3]).toBe("Pay Period");
    expect(paycheckSetup.values[37]?.[3]).toBe("Pay Period");
    expect(paycheckSetup.getMaxRows()).toBeGreaterThan(52);
  });

  it.each([
    [
      "note",
      (sheet: FakeSheet) => {
        sheet.values[39][10] = "Owner note";
      },
    ],
    [
      "false",
      (sheet: FakeSheet) => {
        sheet.values[39][11] = false;
      },
    ],
    [
      "zero",
      (sheet: FakeSheet) => {
        sheet.values[39][11] = 0;
      },
    ],
    [
      "formula",
      (sheet: FakeSheet) => {
        sheet.formulas[39][11] = "=1-1";
      },
    ],
    [
      "unmapped text",
      (sheet: FakeSheet) => {
        sheet.values[39][11] = "Owner value";
      },
    ],
  ])("ignores %s when choosing the setup block", (_description, placeContent) => {
    const environment = makeAccountCreationEnvironment({ uuid, formatDate, flush });
    placeContent(environment.paycheckSetup);
    const result = environment.createIncomeSource({
      name: "Paycheck",
      institution: "Employer",
      accountNumber: "",
    });
    expect(result.status).toBe("created");
    expect(environment.paycheckSetup.values[1][3]).toBe("Pay Period");
  });

  it("allocates after the last populated Account ID regardless of other blank-row content", () => {
    const environment = makeAccountCreationEnvironment({ uuid, formatDate, flush });
    environment.paycheckSetup.values[39][2] = "existing-account-id";
    environment.paycheckSetup.values[40][11] = "unmapped text";
    environment.paycheckSetup.values[40][7] = false;
    const result = environment.createIncomeSource({
      name: "Paycheck",
      institution: "Employer",
      accountNumber: "",
    });
    expect(result.status).toBe("created");
    expect(environment.paycheckSetup.values[40][3]).toBe("Pay Period");
  });

  it("preserves literal labels in Source and Name cells when initializing an available row", () => {
    paycheckSetup.values[1][0] = "Owner Source Label";
    paycheckSetup.values[1][1] = "Owner Name Label";
    const result = createIncomeSource({
      name: "Paycheck",
      institution: "Employer",
      accountNumber: "",
    });
    expect(result.status).toBe("created");
    expect(paycheckSetup.values[1][0]).toBe("Owner Source Label");
    expect(paycheckSetup.values[1][1]).toBe("Owner Name Label");
  });

  it("extends banding without extending warning ranges or replacing validations", () => {
    paycheckSetup.values[44][2] = "existing-account-id";
    paycheckSetup.values[44][10] = "Owner note";
    const banding = paycheckSetup.getRange(1, 1, 52, 12).applyRowBanding("LIGHT_GREY", true, false);
    banding
      .setHeaderRowColor("original-header")
      .setFirstRowColor("original-first")
      .setSecondRowColor("original-second");
    const colorsBefore = banding.colorWrites;
    const warningDescriptions = ["source", "name", "accountId"].map(
      (id) =>
        `Bootstrap: paycheck-setup-${id}-warning — Common Cents managed paycheck ${id} values`,
    );
    warningDescriptions.forEach((description, index) =>
      paycheckSetup
        .getRange(2, index + 1, 50, 1)
        .protect()
        .setDescription(description)
        .setWarningOnly(true),
    );
    paycheckSetup.getRange(2, 5, 50, 1).setDataValidation({ kind: "existing" });
    const validationsBefore = paycheckSetup.validationWrites.length;
    createIncomeSource({ name: "Paycheck", institution: "Employer", accountNumber: "" });
    expect(banding.getRange().getLastRow()).toBe(63);
    expect(banding.colorWrites).toBe(colorsBefore);
    expect(paycheckSetup.protections).toHaveLength(3);
    expect(
      paycheckSetup.protections.every((protection) => protection.getRange().getLastRow() === 51),
    ).toBe(true);
    expect(paycheckSetup.validationWrites.slice(0, validationsBefore)).toEqual(["2:5:50:1"]);
  });

  it("reports a pre-write service failure without claiming either sheet changed", () => {
    vi.spyOn(accounts, "getLastRow").mockImplementation(() => {
      throw new Error("Read failed");
    });
    const result = createIncomeSource({
      name: "Paycheck",
      institution: "Employer",
      accountNumber: "",
    });
    expect(result).toMatchObject({
      status: "failed",
      message: expect.stringContaining("Neither Accounts nor Paycheck Setup was changed"),
    });
    expect(accounts.writeCount).toBe(0);
    expect(paycheckSetup.writeCount).toBe(0);
  });

  it("writes setup data by mapped column when setup columns are rearranged", () => {
    const accountIdMapping = layout.values.find(
      (row) => row[0] === "paycheck-setup" && row[2] === "accountId",
    );
    const lineItemMapping = layout.values.find(
      (row) => row[0] === "paycheck-setup" && row[2] === "lineItem",
    );
    if (!accountIdMapping || !lineItemMapping)
      throw new Error("Paycheck Setup mappings are unavailable.");
    accountIdMapping[4] = 4;
    lineItemMapping[4] = 3;
    const result = createIncomeSource({
      name: "Bonus",
      institution: "Employer",
      accountNumber: "",
    });
    expect(result.status).toBe("created");
    expect(paycheckSetup.values[1][3]).toBe("new-account-id");
    expect(paycheckSetup.values[1][2]).toBe("Pay Period");
  });

  it("reports a failed result with both row locations when setup writing fails", () => {
    const originalGetRange = paycheckSetup.getRange.bind(paycheckSetup);
    vi.spyOn(paycheckSetup, "getRange").mockImplementation((...args) => {
      const range = originalGetRange(...args);
      vi.spyOn(range, "setValues").mockImplementation(() => {
        throw new Error("write failed");
      });
      return range;
    });
    const result = createIncomeSource({
      name: "Paycheck",
      institution: "Employer",
      accountNumber: "",
    });
    expect(result).toMatchObject({
      status: "failed",
      message: expect.stringContaining("Accounts row 2 and Paycheck Setup rows 2-19"),
    });
    expect(accounts.values[1][physicalOrder.indexOf("accountId")]).toBe("new-account-id");
  });

  it("reports account-write and flush failures as failed with mapped review locations", () => {
    const originalGetRange = accounts.getRange.bind(accounts);
    vi.spyOn(accounts, "getRange").mockImplementation((...args) => {
      const range = originalGetRange(...args);
      vi.spyOn(range, "setValue").mockImplementation(() => {
        throw new Error("write failed");
      });
      return range;
    });
    const accountFailure = createIncomeSource({
      name: "Paycheck",
      institution: "Employer",
      accountNumber: "",
    });
    expect(accountFailure).toMatchObject({
      status: "failed",
      message: expect.stringContaining("Accounts row 2"),
    });

    vi.restoreAllMocks();
    flush.mockImplementation(() => {
      throw new Error("flush failed");
    });
    const flushFailure = createIncomeSource({
      name: "Paycheck",
      institution: "Employer",
      accountNumber: "",
    });
    expect(flushFailure).toMatchObject({
      status: "failed",
      message: expect.stringContaining("Paycheck Setup rows 2-19"),
    });
  });

  it("offers only financial types and rejects Paycheck in both account creation operations", () => {
    expect(getAccountTypes()).not.toContain("Paycheck");
    expect(getAccountTypes()).not.toContain("Unmanaged Asset");
    expect(getAccountTypes()).toContain("Other");

    const manual = createWithOpeningBalance({
      name: "Paycheck",
      accountNumber: "",
      institution: "Employer",
      type: "Paycheck",
      source: "Manual",
    });
    const plaid = createPlaidAccount({
      name: "Paycheck",
      accountNumber: "",
      institution: "Employer",
      type: "Paycheck",
      openingBalanceDate: "2026-12-01",
      openingBalance: "0",
      itemId: "item-1",
      plaidAccountId: "plaid-account-1",
      plaidAccountType: "depository",
    });
    const unmanagedManual = createWithOpeningBalance({
      name: "Unmanaged Asset",
      accountNumber: "",
      institution: "Test",
      type: "Unmanaged Asset",
      source: "Manual",
    });
    const unmanagedPlaid = createPlaidAccount({
      name: "Unmanaged Asset",
      accountNumber: "",
      institution: "Test",
      type: "Unmanaged Asset",
      openingBalanceDate: "2026-12-01",
      openingBalance: "0",
      itemId: "item-1",
      plaidAccountId: "plaid-account-1",
      plaidAccountType: "depository",
    });
    expect(manual.status).toBe("failed");
    expect(plaid.status).toBe("failed");
    expect(unmanagedManual.status).toBe("failed");
    expect(unmanagedPlaid.status).toBe("failed");
    expect(accounts.writeCount).toBe(0);
    expect(flush).not.toHaveBeenCalled();
  });

  it("appends a manual account without reordering existing rows", () => {
    writeAccount(accounts, 2, { name: "Checking", accountId: "checking-id" }, "checking data");
    writeAccount(accounts, 3, { name: "Savings", accountId: "savings-id" }, "savings data");

    const result = createWithOpeningBalance({
      name: "  Brokerage  ",
      accountNumber: " full account number ",
      institution: "  ",
      type: "Brokerage",
      source: "Manual",
    });

    expect(result).toEqual({ status: "created", message: "Account added.", id: "new-account-id" });
    const column = (id: string) => physicalOrder.indexOf(id);
    expect([2, 3, 4].map((row) => accounts.values[row - 1][column("name")])).toEqual([
      "Checking",
      "Savings",
      "Brokerage",
    ]);
    expect(accounts.values[3][column("accountNumber")]).toBe(" full account number ");
    expect(accounts.values[3][column("source")]).toBe("Manual");
    expect(accounts.values[3][column("sourceConnectionId")]).toBe("");
    expect(accounts.values[3][column("visibility")]).toBe("Show");
    expect(accounts.values[3][column("dateAdded")]).toBeTypeOf("number");
    expect(formatDate).toHaveBeenCalledWith(expect.any(Date), "America/New_York", "yyyy-MM-dd");
    expect(accounts.values[3][column("accountId")]).toBe("new-account-id");
    expect(accounts.values[1][15]).toBe("checking data");
    expect(accounts.values[2][15]).toBe("savings data");
    expect(flush).toHaveBeenCalledOnce();
  });

  it("returns failed with the row to review when a manual account write fails", () => {
    const write = accounts.getRange.bind(accounts);
    vi.spyOn(accounts, "getRange").mockImplementation((...args) => {
      const range = write(...args);
      vi.spyOn(range, "setValue").mockImplementation(() => {
        throw new Error("Sheet write failed");
      });
      return range;
    });

    const result = createWithOpeningBalance({
      name: "Checking",
      type: "Checking",
      source: "Manual",
    });

    expect(result).toEqual({
      status: "failed",
      message: "Account creation failed, please review row 2 in Accounts.",
    });
  });

  it("returns failed with the row to review when a manual account flush fails", () => {
    flush.mockImplementation(() => {
      throw new Error("Flush failed");
    });

    const result = createWithOpeningBalance({
      name: "Checking",
      type: "Checking",
      source: "Manual",
    });

    expect(result).toEqual({
      status: "failed",
      message: "Account creation failed, please review row 2 in Accounts.",
    });
    expect(flush).toHaveBeenCalledOnce();
  });

  it("creates and maps a Plaid account in one account row", () => {
    const result = createPlaidAccount({
      name: "  Plaid checking  ",
      accountNumber: "0000",
      institution: "  Bank  ",
      type: "Checking",
      openingBalanceDate: "2026-12-01",
      openingBalance: "123.45",
      itemId: " item-1 ",
      plaidAccountId: "plaid-account-1",
      plaidAccountType: "depository",
    });

    expect(result).toEqual({
      status: "created",
      message: "Account added and mapped.",
      account: { id: "new-account-id", name: "Plaid checking", institution: "Bank" },
    });
    const column = (id: string) => physicalOrder.indexOf(id);
    expect(accounts.values[1][column("name")]).toBe("Plaid checking");
    expect(accounts.values[1][column("source")]).toBe("Plaid");
    expect(accounts.values[1][column("sourceConnectionId")]).toBe(" item-1 ");
    expect(accounts.values[1][column("sourceAccountId")]).toBe("plaid-account-1");
    expect(accounts.values[1][column("sourceAccountType")]).toBe("depository");
    expect(accounts.values[1][column("accountNumber")]).toBe("0000");
    expect(accounts.values[1][column("institution")]).toBe("Bank");
    expect(flush).toHaveBeenCalledOnce();
  });

  it("leaves Type validation to bootstrap while preserving cell formatting and Class setup", () => {
    const result = createWithOpeningBalance({
      name: "Checking",
      type: "Checking",
      source: "Manual",
    });
    const typeColumn = physicalOrder.indexOf("type") + 1;
    const classColumn = physicalOrder.indexOf("class");

    expect(result.status).toBe("created");
    expect(accounts.validationWrites).toEqual([]);
    expect(accounts.formatCalls).toContain(`number:2:${typeColumn}:@`);
    expect(accounts.formulas[1][classColumn]).toContain('COLUMN_REF("accounts","type")');
  });

  it("does not create a second account for an already mapped Plaid account", () => {
    writeAccount(accounts, 2, {
      name: "Existing",
      accountId: "existing-id",
      source: "Plaid",
      sourceConnectionId: "item-1",
      sourceAccountId: "plaid-account-1",
    });

    const result = createPlaidAccount({
      name: "Plaid checking",
      accountNumber: "",
      institution: "",
      type: "Checking",
      openingBalanceDate: "2026-12-01",
      openingBalance: "0",
      itemId: "item-1",
      plaidAccountId: "plaid-account-1",
      plaidAccountType: "depository",
    });

    expect(result).toMatchObject({ status: "failed" });
    expect(accounts.values[2][physicalOrder.indexOf("accountId")]).toBe("");
    expect(flush).not.toHaveBeenCalled();
  });

  it("rejects noncontiguous source columns before writing account values", () => {
    const sourceAccountId = layout.values.find((row) => row[2] === "sourceAccountId");
    if (!sourceAccountId) throw new Error("Source Account ID mapping is missing in test setup.");
    sourceAccountId[4] = 15;

    const result = createPlaidAccount({
      name: "Plaid checking",
      accountNumber: "",
      institution: "",
      type: "Checking",
      openingBalanceDate: "2026-12-01",
      openingBalance: "0",
      itemId: "item-1",
      plaidAccountId: "plaid-account-1",
      plaidAccountType: "depository",
    });

    expect(result).toMatchObject({ status: "failed" });
    expect(accounts.writeCount).toBe(0);
  });

  it("returns failed and identifies the row when a Plaid account write fails", () => {
    const write = accounts.getRange.bind(accounts);
    vi.spyOn(accounts, "getRange").mockImplementation((...args) => {
      const range = write(...args);
      vi.spyOn(range, "setValue").mockImplementation(() => {
        throw new Error("Sheet write failed");
      });
      return range;
    });

    const result = createPlaidAccount({
      name: "Plaid checking",
      accountNumber: "",
      institution: "",
      type: "Checking",
      openingBalanceDate: "2026-12-01",
      openingBalance: "0",
      itemId: "item-1",
      plaidAccountId: "plaid-account-1",
      plaidAccountType: "depository",
    });

    expect(result).toMatchObject({
      status: "failed",
      message: "Account creation failed, please review row 2 in Accounts.",
    });
  });

  it("returns failed with the row to review when the final flush fails", () => {
    flush.mockImplementation(() => {
      throw new Error("Flush failed");
    });

    const result = createPlaidAccount({
      name: "Plaid checking",
      accountNumber: "",
      institution: "",
      type: "Checking",
      openingBalanceDate: "2026-12-01",
      openingBalance: "0",
      itemId: "item-1",
      plaidAccountId: "plaid-account-1",
      plaidAccountType: "depository",
    });

    expect(result).toMatchObject({
      status: "failed",
      message: "Account creation failed, please review row 2 in Accounts.",
    });
    expect(flush).toHaveBeenCalledOnce();
  });

  it("leaves existing account rows, formulas, and unmapped cells in place", () => {
    writeAccount(accounts, 2, { name: "Zulu", accountId: "zulu-id" }, "zulu data");
    accounts.formulas[1][15] = "=RC[-1]";
    writeAccount(accounts, 3, { name: "Alpha", accountId: "alpha-id" }, "alpha data");

    createWithOpeningBalance({ name: "Middle", type: "Other", source: "Manual" });

    expect(accounts.values[1][physicalOrder.indexOf("name")]).toBe("Zulu");
    expect(accounts.values[2][physicalOrder.indexOf("name")]).toBe("Alpha");
    expect(accounts.values[3][physicalOrder.indexOf("name")]).toBe("Middle");
    expect(accounts.formulas[1][15]).toBe("=RC[-1]");
    expect(accounts.values[1][15]).toBe("zulu data");
    expect(accounts.values[2][15]).toBe("alpha data");
  });

  it("inserts a duplicate name after existing accounts with that name", () => {
    writeAccount(accounts, 2, { name: "Checking", accountId: "first-id" });
    writeAccount(accounts, 3, { name: "Checking", accountId: "second-id" });
    uuid.mockReturnValue("third-id");

    createWithOpeningBalance({ name: "Checking", type: "Checking", source: "Manual" });

    const idColumn = physicalOrder.indexOf("accountId");
    expect([2, 3, 4].map((row) => accounts.values[row - 1][idColumn])).toEqual([
      "first-id",
      "second-id",
      "third-id",
    ]);
  });

  it("stores CSV as the selected account source", () => {
    const result = createWithOpeningBalance({
      name: "Imported checking",
      type: "Checking",
      source: "CSV",
    });

    expect(result.status).toBe("created");
    expect(accounts.values[1][physicalOrder.indexOf("source")]).toBe("CSV");
  });

  it("stores a validated opening balance and its end-of-day date on the account", () => {
    const result = createWithOpeningBalance({
      name: "Opening",
      type: "Checking",
      source: "Manual",
      openingBalanceDate: "2026-12-01",
      openingBalance: "123.45",
    });

    const column = (id: string) => physicalOrder.indexOf(id);
    expect(result.status).toBe("created");
    expect(accounts.values[1][column("openingBalanceDate")]).toBe(46357);
    expect(accounts.values[1][column("openingBalance")]).toBe(123.45);
  });

  it("stores zero and negative opening balances without changing their sign", () => {
    const column = (id: string) => physicalOrder.indexOf(id);
    expect(
      createWithOpeningBalance({
        name: "Zero balance",
        type: "Checking",
        source: "Manual",
        openingBalance: "0",
      }).status,
    ).toBe("created");
    expect(
      createWithOpeningBalance({
        name: "Credit balance",
        type: "Checking",
        source: "Manual",
        openingBalance: "-12.34",
      }).status,
    ).toBe("created");
    expect(accounts.values[1][column("openingBalance")]).toBe(0);
    expect(accounts.values[2][column("openingBalance")]).toBe(-12.34);
  });

  it("rejects an impossible or future opening balance date before writing", () => {
    const impossible = createWithOpeningBalance({
      name: "Invalid date",
      type: "Checking",
      source: "Manual",
      openingBalanceDate: "2026-02-30",
    });
    const future = createWithOpeningBalance({
      name: "Future date",
      type: "Checking",
      source: "Manual",
      openingBalanceDate: "2026-12-07",
    });

    expect(impossible).toMatchObject({ status: "failed" });
    expect(future).toMatchObject({ status: "failed" });
    expect(accounts.writeCount).toBe(0);
  });

  it("truncates excess opening balance decimals toward zero", () => {
    const positive = createWithOpeningBalance({
      name: "Invalid balance",
      type: "Checking",
      source: "Manual",
      openingBalance: "1.239",
    });
    const negative = createWithOpeningBalance({
      name: "Negative balance",
      type: "Checking",
      source: "Manual",
      openingBalance: "-1.239",
    });

    expect(positive.status).toBe("created");
    expect(negative.status).toBe("created");
    const column = (id: string) => physicalOrder.indexOf(id);
    expect(accounts.values[1][column("openingBalance")]).toBe(1.23);
    expect(accounts.values[2][column("openingBalance")]).toBe(-1.23);
  });

  it("rejects malformed or nonfinite opening balances before writing", () => {
    const malformed = createWithOpeningBalance({
      name: "Malformed balance",
      type: "Checking",
      source: "Manual",
      openingBalance: "1.2.3",
    });
    const nonfinite = createWithOpeningBalance({
      name: "Huge balance",
      type: "Checking",
      source: "Manual",
      openingBalance: "9".repeat(400),
    });

    expect(malformed).toMatchObject({ status: "failed" });
    expect(nonfinite).toMatchObject({ status: "failed" });
    expect(accounts.writeCount).toBe(0);
  });

  it("stores the generated Account ID and formula-looking account text literally", () => {
    writeAccount(accounts, 2, { name: "Existing", accountId: "existing-id" });
    uuid.mockReturnValue("generated-id");

    const result = createWithOpeningBalance({
      name: "New",
      accountNumber: '=IMPORTDATA("private")',
      type: "Other",
      source: "Manual",
    });

    const accountNumberColumn = physicalOrder.indexOf("accountNumber");
    expect(result.id).toBe("generated-id");
    expect(uuid).toHaveBeenCalledOnce();
    expect(accounts.values[2][physicalOrder.indexOf("accountId")]).toBe("generated-id");
    expect(accounts.values[2][accountNumberColumn]).toBe('=IMPORTDATA("private")');
    expect(accounts.formulas[2][accountNumberColumn]).toBe("");
  });

  it("adds a row when the Accounts sheet has no blank row left", () => {
    for (let row = 2; row <= 6; row += 1) {
      writeAccount(accounts, row, { name: `Account ${row}`, accountId: `id-${row}` });
    }

    expect(
      createWithOpeningBalance({ name: "One more", type: "Other", source: "Manual" }),
    ).toMatchObject({
      status: "created",
      id: "new-account-id",
    });
    expect(accounts.getMaxRows()).toBe(7);
    expect(accounts.values[6][physicalOrder.indexOf("name")]).toBe("One more");
  });

  it("validates required values and account type before writing", () => {
    expect(
      createWithOpeningBalance({ name: "  ", type: "Checking", source: "Manual" }),
    ).toMatchObject({
      status: "failed",
      message: "Account name is required.",
    });
    expect(
      createWithOpeningBalance({ name: "A", type: "Checking", source: "Plaid" }),
    ).toMatchObject({
      status: "failed",
      message: "Select Manual or CSV as the account source.",
    });
    expect(
      createWithOpeningBalance({ name: "A", type: "Unavailable", source: "Manual" }),
    ).toMatchObject({
      status: "failed",
      message:
        "That account type is no longer available. Reopen this dialog and choose an available type.",
    });
    expect(accounts.writeCount).toBe(0);
  });

  it("does not write when a Tab Layout mapping is missing", () => {
    layout.values[1][2] = "unknown-column";

    expect(
      createWithOpeningBalance({ name: "A", type: "Checking", source: "Manual" }),
    ).toMatchObject({
      status: "failed",
      message: "A required Tab Layout mapping is missing for accounts.name.",
    });
    expect(accounts.writeCount).toBe(0);
  });

  it("uses the mapped logical column without validating its physical header", () => {
    accounts.values[0][15] = "Name";

    expect(
      createWithOpeningBalance({ name: "New", type: "Other", source: "Manual" }),
    ).toMatchObject({
      status: "created",
    });
    expect(accounts.values[1][physicalOrder.indexOf("name")]).toBe("New");
  });

  it("skips an occupied partial row and writes to the next blank row", () => {
    writeAccount(accounts, 2, { name: "Missing ID", accountId: "" });

    const result = createWithOpeningBalance({
      name: "A",
      type: "Checking",
      source: "Manual",
    });

    expect(result.status).toBe("created");
    expect(accounts.values[1][physicalOrder.indexOf("name")]).toBe("Missing ID");
    expect(accounts.values[2][physicalOrder.indexOf("name")]).toBe("A");
  });

  it("appends after the last populated row and preserves unrelated data in blank-key rows", () => {
    accounts.values[1][physicalOrder.indexOf("accountNumber")] = "orphaned number";
    accounts.values[1][15] = "Unrelated note";

    const result = createWithOpeningBalance({
      name: "A",
      type: "Checking",
      source: "Manual",
    });

    expect(result.status).toBe("created");
    expect(accounts.values[1][physicalOrder.indexOf("name")]).toBe("");
    expect(accounts.values[1][physicalOrder.indexOf("accountId")]).toBe("");
    expect(accounts.values[1][physicalOrder.indexOf("accountNumber")]).toBe("orphaned number");
    expect(accounts.values[1][15]).toBe("Unrelated note");
    expect(accounts.values[2][physicalOrder.indexOf("name")]).toBe("A");
  });
});
