import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import {
  makeSpreadsheetBootstrapEnvironment,
  type GetSpreadsheetInitializationStatus,
  type InitializeSpreadsheet,
} from "./shared/testing/testHarness";

describe("SpreadsheetBootstrap entry points", () => {
  let properties: Map<string, string>;
  let setProperty: Mock<(key: string, value: string) => void>;
  let serverGlobals: Record<string, unknown>;
  let initialize: InitializeSpreadsheet;
  let getStatus: GetSpreadsheetInitializationStatus;
  let isInitialized: () => boolean;

  beforeEach(() => {
    setProperty = vi.fn();
    const environment = makeSpreadsheetBootstrapEnvironment({
      setProperty,
      uuid: () => "generated-run-id",
    });
    properties = environment.properties;
    serverGlobals = environment.serverGlobals;
    initialize = environment.initialize;
    getStatus = environment.getStatus;
    isInitialized = environment.serverGlobals.hasSpreadsheetInitializationRecord_ as () => boolean;
  });

  it("adds the manual account action to the Common Cents menu", () => {
    const menu = { addItem: vi.fn(() => menu), addToUi: vi.fn() };
    const createMenu = vi.fn(() => menu);
    serverGlobals.SpreadsheetApp = { getUi: () => ({ createMenu }) };

    const onOpen = serverGlobals.onOpen as () => void;
    onOpen();

    expect(createMenu).toHaveBeenCalledWith("Common Cents");
    expect(menu.addItem).toHaveBeenCalledWith("Update Balance…", "showManualBalanceDialog");
    expect(menu.addItem).toHaveBeenCalledWith("Import Plaid Balances", "importPlaidBalances");
    expect(menu.addItem).toHaveBeenCalledWith(
      "Import All Plaid Transactions…",
      "showPlaidTransactionImportAllDialog",
    );
    expect(menu.addItem).toHaveBeenCalledWith("Add Account…", "showAccountCreationDialog");
    expect(menu.addItem).toHaveBeenCalledWith(
      "Reconcile Account…",
      "showAccountReconciliationDialog",
    );
    expect(menu.addItem).toHaveBeenCalledWith(
      "Connect Plaid Institution…",
      "showPlaidInstitutionConnectionDialog",
    );
  });

  it("opens the Plaid connection dialog without requiring workbook initialization", () => {
    const output = { setWidth: vi.fn(() => output), setHeight: vi.fn(() => output) };
    const createHtmlOutputFromFile = vi.fn(() => output);
    const showModalDialog = vi.fn();
    serverGlobals.HtmlService = { createHtmlOutputFromFile };
    serverGlobals.SpreadsheetApp = { getUi: () => ({ showModalDialog }) };

    const showDialog = serverGlobals.showPlaidInstitutionConnectionDialog as () => void;
    showDialog();

    expect(createHtmlOutputFromFile).toHaveBeenCalledWith("PlaidInstitutionConnection");
    expect(showModalDialog).toHaveBeenCalledWith(output, "Connect Plaid Institution");
  });

  it("opens the manual account dialog as an HTML modal", () => {
    properties.set("BOOTSTRAP_RECORD_V1", "{}");
    const output = {
      setWidth: vi.fn(() => output),
      setHeight: vi.fn(() => output),
    };
    const showModalDialog = vi.fn();
    const template = { today: "", evaluate: vi.fn(() => output) };
    const createTemplateFromFile = vi.fn(() => template);
    serverGlobals.HtmlService = { createTemplateFromFile };
    serverGlobals.SpreadsheetApp = {
      getActiveSpreadsheet: () => ({ getSpreadsheetTimeZone: () => "America/New_York" }),
      getUi: () => ({ showModalDialog }),
    };
    serverGlobals.Utilities = {
      getUuid: () => "generated-run-id",
      formatDate: () => "2026-12-06",
    };

    const showDialog = serverGlobals.showAccountCreationDialog as () => void;
    showDialog();

    expect(createTemplateFromFile).toHaveBeenCalledWith("AccountCreation");
    expect(template.today).toBe("2026-12-06");
    expect(template.evaluate).toHaveBeenCalledOnce();
    expect(output.setWidth).toHaveBeenCalledOnce();
    expect(output.setHeight).toHaveBeenCalledOnce();
    expect(showModalDialog).toHaveBeenCalledWith(output, "Add Account");
  });

  it("opens the reconciliation dialog as an initialized-workbook modal", () => {
    properties.set("BOOTSTRAP_RECORD_V1", "{}");
    const output = { setWidth: vi.fn(() => output), setHeight: vi.fn(() => output) };
    const createHtmlOutputFromFile = vi.fn(() => output);
    const showModalDialog = vi.fn();
    serverGlobals.HtmlService = { createHtmlOutputFromFile };
    serverGlobals.SpreadsheetApp = { getUi: () => ({ showModalDialog }) };

    const showDialog = serverGlobals.showAccountReconciliationDialog as () => void;
    showDialog();

    expect(createHtmlOutputFromFile).toHaveBeenCalledWith("AccountReconciliationDialog");
    expect(showModalDialog).toHaveBeenCalledWith(output, "Reconcile Account");
  });

  it("records the failure status for the active initialization", () => {
    const result = initialize();

    expect(result.status).toBe("failed");
    expect(result.message).toBe("Spreadsheet initialization failed before completion.");
    expect(properties.get("BOOTSTRAP_STATUS_V1")).toBe("Initialization failed before completion.");
    expect(getStatus()).toBe("Initialization failed before completion.");
  });

  it("returns null when no initialization status has been recorded", () => {
    expect(getStatus()).toBeNull();
  });

  it("opens a separate initialize-first dialog when no record exists", () => {
    const output = {
      setWidth: vi.fn(() => output),
      setHeight: vi.fn(() => output),
    };
    const createHtmlOutputFromFile = vi.fn(() => output);
    const showModalDialog = vi.fn();
    serverGlobals.HtmlService = { createHtmlOutputFromFile };
    serverGlobals.SpreadsheetApp = { getUi: () => ({ showModalDialog }) };

    const showDialog = serverGlobals.showAccountCreationDialog as () => void;
    showDialog();

    expect(createHtmlOutputFromFile).toHaveBeenCalledWith("InitializationRequired");
    expect(output.setWidth).toHaveBeenCalledWith(380);
    expect(output.setHeight).toHaveBeenCalledWith(150);
    expect(showModalDialog).toHaveBeenCalledWith(output, "Initialize spreadsheet first");
  });

  it("checks only for the saved initialization record", () => {
    expect(isInitialized()).toBe(false);
    properties.set("BOOTSTRAP_RECORD_V1", "{}");
    expect(isInitialized()).toBe(true);
  });
});
