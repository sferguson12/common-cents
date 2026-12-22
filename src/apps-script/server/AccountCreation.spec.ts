import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import {
  makeAccountCreationEnvironment,
  physicalOrder,
  writeAccount,
  type FakeSheet,
  type CreateAccount,
  type CreatePlaidAccount,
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

  beforeEach(() => {
    vi.restoreAllMocks();
    uuid = vi.fn(() => "new-account-id");
    formatDate = vi.fn(() => "2026-12-06");
    flush = vi.fn();
    ({ accounts, layout, createAccount, createPlaidAccount, getAccountTypes } =
      makeAccountCreationEnvironment({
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
