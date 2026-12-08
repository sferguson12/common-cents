import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import {
  makeAccountCreationEnvironment,
  physicalOrder,
  writeAccount,
  type FakeSheet,
  type CreateAccount,
} from "./shared/testing/testHarness";

describe("manual Account creation", () => {
  let accounts: FakeSheet;
  let layout: FakeSheet;
  let uuid: Mock<() => string>;
  let formatDate: Mock<(date: Date, timezone: string, format: string) => string>;
  let flush: Mock<() => void>;
  let createAccount: CreateAccount;

  beforeEach(() => {
    vi.restoreAllMocks();
    uuid = vi.fn(() => "new-account-id");
    formatDate = vi.fn(() => "2026-12-06");
    flush = vi.fn();
    ({ accounts, layout, createAccount } = makeAccountCreationEnvironment({
      uuid,
      formatDate,
      flush,
    }));
  });

  it("appends a manual account without reordering existing rows", () => {
    writeAccount(accounts, 2, { name: "Checking", accountId: "checking-id" }, "checking data");
    writeAccount(accounts, 3, { name: "Savings", accountId: "savings-id" }, "savings data");

    const result = createAccount({
      name: "  Brokerage  ",
      accountNumber: " full account number ",
      institution: "  ",
      type: "  Brokerage  ",
      source: "Manual",
      accountClass: "Asset",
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

  it("leaves existing account rows, formulas, and unmapped cells in place", () => {
    writeAccount(accounts, 2, { name: "Zulu", accountId: "zulu-id" }, "zulu data");
    accounts.formulas[1][15] = "=RC[-1]";
    writeAccount(accounts, 3, { name: "Alpha", accountId: "alpha-id" }, "alpha data");

    createAccount({ name: "Middle", type: "Other", source: "Manual", accountClass: "Liability" });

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

    createAccount({ name: "Checking", type: "Checking", source: "Manual", accountClass: "Asset" });

    const idColumn = physicalOrder.indexOf("accountId");
    expect([2, 3, 4].map((row) => accounts.values[row - 1][idColumn])).toEqual([
      "first-id",
      "second-id",
      "third-id",
    ]);
  });

  it("stores CSV as the selected account source", () => {
    const result = createAccount({
      name: "Imported checking",
      type: "Checking",
      source: "CSV",
      accountClass: "Asset",
    });

    expect(result.status).toBe("created");
    expect(accounts.values[1][physicalOrder.indexOf("source")]).toBe("CSV");
  });

  it("stores the generated Account ID and formula-looking account text literally", () => {
    writeAccount(accounts, 2, { name: "Existing", accountId: "existing-id" });
    uuid.mockReturnValue("generated-id");

    const result = createAccount({
      name: "New",
      accountNumber: '=IMPORTDATA("private")',
      type: "Other",
      source: "Manual",
      accountClass: "Asset",
    });

    const accountNumberColumn = physicalOrder.indexOf("accountNumber");
    expect(result.id).toBe("generated-id");
    expect(uuid).toHaveBeenCalledOnce();
    expect(accounts.values[2][physicalOrder.indexOf("accountId")]).toBe("generated-id");
    expect(accounts.values[2][accountNumberColumn]).toBe('=IMPORTDATA("private")');
    expect(accounts.formulas[2][accountNumberColumn]).toBe("");
  });

  it("does not write when the Accounts sheet has no row after the last populated row", () => {
    for (let row = 2; row <= 6; row += 1) {
      writeAccount(accounts, row, { name: `Account ${row}`, accountId: `id-${row}` });
    }
    const before = JSON.stringify(accounts.values);

    expect(
      createAccount({ name: "One more", type: "Other", source: "Manual", accountClass: "Asset" }),
    ).toMatchObject({
      status: "failed",
      message: "The Accounts tab has no empty row available.",
    });
    expect(JSON.stringify(accounts.values)).toBe(before);
    expect(accounts.writeCount).toBe(0);
  });

  it("validates required values and class before writing", () => {
    expect(
      createAccount({ name: "  ", type: "Checking", source: "Manual", accountClass: "Asset" }),
    ).toMatchObject({
      status: "failed",
      message: "Account name is required.",
    });
    expect(
      createAccount({ name: "A", type: "Checking", source: "Plaid", accountClass: "Asset" }),
    ).toMatchObject({
      status: "failed",
      message: "Select Manual or CSV as the account source.",
    });
    expect(
      createAccount({ name: "A", type: "Checking", source: "Manual", accountClass: "Cash" }),
    ).toMatchObject({
      status: "failed",
      message: "Select Asset or Liability.",
    });
    expect(accounts.writeCount).toBe(0);
  });

  it("does not write when a Tab Layout mapping is missing", () => {
    layout.values[1][2] = "unknown-column";

    expect(
      createAccount({ name: "A", type: "Checking", source: "Manual", accountClass: "Asset" }),
    ).toMatchObject({
      status: "failed",
      message: "A required Tab Layout mapping is missing for accounts.name.",
    });
    expect(accounts.writeCount).toBe(0);
  });

  it("uses the mapped logical column without validating its physical header", () => {
    accounts.values[0][15] = "Name";

    expect(
      createAccount({ name: "New", type: "Other", source: "Manual", accountClass: "Asset" }),
    ).toMatchObject({ status: "created" });
    expect(accounts.values[1][physicalOrder.indexOf("name")]).toBe("New");
  });

  it("skips an occupied partial row and writes to the next blank row", () => {
    writeAccount(accounts, 2, { name: "Missing ID", accountId: "" });

    const result = createAccount({
      name: "A",
      type: "Checking",
      source: "Manual",
      accountClass: "Asset",
    });

    expect(result.status).toBe("created");
    expect(accounts.values[1][physicalOrder.indexOf("name")]).toBe("Missing ID");
    expect(accounts.values[2][physicalOrder.indexOf("name")]).toBe("A");
  });

  it("appends after the last populated row and preserves unrelated data in blank-key rows", () => {
    accounts.values[1][physicalOrder.indexOf("accountNumber")] = "orphaned number";
    accounts.values[1][15] = "Unrelated note";

    const result = createAccount({
      name: "A",
      type: "Checking",
      source: "Manual",
      accountClass: "Asset",
    });

    expect(result.status).toBe("created");
    expect(accounts.values[1][physicalOrder.indexOf("name")]).toBe("");
    expect(accounts.values[1][physicalOrder.indexOf("accountId")]).toBe("");
    expect(accounts.values[1][physicalOrder.indexOf("accountNumber")]).toBe("orphaned number");
    expect(accounts.values[1][15]).toBe("Unrelated note");
    expect(accounts.values[2][physicalOrder.indexOf("name")]).toBe("A");
  });
});
