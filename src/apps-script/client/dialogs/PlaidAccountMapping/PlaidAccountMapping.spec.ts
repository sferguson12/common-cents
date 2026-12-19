import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("Plaid account mapping dialog account creation", () => {
  const template = readFileSync(new URL("./PlaidAccountMapping.html", import.meta.url), "utf8");
  const styles = readFileSync(new URL("./PlaidAccountMapping.scss", import.meta.url), "utf8");
  const source = readFileSync(new URL("./PlaidAccountMapping.ts", import.meta.url), "utf8");

  it("provides a Plaid account creation form with required account and opening fields", () => {
    expect(template).toContain('id="createAccountSection"');
    expect(template).toContain('id="createAccountName" name="name" required');
    expect(template).toMatch(/id="createAccountNumber"[^>]*disabled/);
    expect(template).toMatch(/id="createAccountInstitution"[^>]*disabled/);
    expect(template).toMatch(/id="createAccountSource"[^>]*disabled/);
    expect(styles).toContain("#createAccountNumber:disabled");
    expect(styles).toContain("#createAccountInstitution:disabled");
    expect(styles).toContain("#createAccountSource:disabled");
    expect(template).toContain('id="createAccountType" name="type" required');
    expect(template).toContain('id="createOpeningBalanceDate"');
    expect(template).toContain('id="createOpeningBalance"');
    expect(template).toContain('class="field opening-balance-field"');
    expect(template).toContain("Enter credit card debt as a positive balance.");
    expect(template).toContain("Create and Map Account");
    expect(styles).toContain(".opening-balance-field .currency-input");
    expect(styles).toContain("max-width: 16rem");
  });

  it("offers account creation for each unmapped account and saves it through the server entry point", () => {
    expect(source).toContain('createButton.textContent = "Create Account"');
    expect(source).toContain('actionRow.className = "account-actions"');
    expect(source).toContain("actionRow.append(saveButton, createButton)");
    expect(source).not.toContain("Saving this mapping will change the account Source to Plaid.");
    expect(source).toContain(
      'createButton.addEventListener("click", () => beginCreateAccount(account))',
    );
    expect(source).toContain(".createPlaidAccount({");
    expect(source).toContain("accountNumber: createAccountNumber.value");
    expect(source).toContain("institution: createAccountInstitution.value");
    expect(source).toContain(
      '"createAccountNumber", "createAccountInstitution", "createAccountSource"',
    );
    expect(source).toContain("input.disabled =");
    expect(source).toContain("plaidAccountId: creatingAccount.accountId");
    expect(source).toContain("plaidAccountType: creatingAccount.type");
  });

  it("directs the owner to Create Account when there is no existing mapping target", () => {
    expect(source).toContain(
      "There are no Common Cents accounts yet. Use Create Account on an unmapped Plaid account to add one.",
    );
    expect(source).toContain(
      "No Common Cents accounts are available to map. Use Create Account on an unmapped Plaid account to add one.",
    );
  });

  it("displays Plaid's account mask as provided", () => {
    expect(source).toContain("account.mask ?? \"\"");
    expect(source).not.toContain("•••• ${account.mask}");
  });

  it("keeps the account list scrollable while anchoring the dialog footer", () => {
    expect(styles).toContain("overflow: hidden");
    expect(styles).toContain("#accountSection:not([hidden])");
    expect(styles).toContain("min-height: 0");
    expect(styles).toContain(".account-list");
    expect(styles).toContain("overflow-y: auto");
    expect(styles).toContain("footer.actions");
    expect(styles).toContain("flex: 0 0 auto");
  });
});
