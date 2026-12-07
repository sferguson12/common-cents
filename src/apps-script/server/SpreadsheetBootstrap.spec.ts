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
  });

  it("adds the manual account action to the Common Cents menu", () => {
    const menu = { addItem: vi.fn(() => menu), addToUi: vi.fn() };
    const createMenu = vi.fn(() => menu);
    serverGlobals.SpreadsheetApp = { getUi: () => ({ createMenu }) };

    const onOpen = serverGlobals.onOpen as () => void;
    onOpen();

    expect(createMenu).toHaveBeenCalledWith("Common Cents");
    expect(menu.addItem).toHaveBeenCalledWith("Add Account…", "showAccountCreationDialog");
  });

  it("opens the manual account dialog as an HTML modal", () => {
    const output = {
      setWidth: vi.fn(() => output),
      setHeight: vi.fn(() => output),
    };
    const showModalDialog = vi.fn();
    const createHtmlOutputFromFile = vi.fn(() => output);
    serverGlobals.HtmlService = { createHtmlOutputFromFile };
    serverGlobals.SpreadsheetApp = { getUi: () => ({ showModalDialog }) };

    const showDialog = serverGlobals.showAccountCreationDialog as () => void;
    showDialog();

    expect(createHtmlOutputFromFile).toHaveBeenCalledWith("AccountCreation");
    expect(output.setWidth).toHaveBeenCalledOnce();
    expect(output.setHeight).toHaveBeenCalledOnce();
    expect(showModalDialog).toHaveBeenCalledWith(output, "Add Account");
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
});
