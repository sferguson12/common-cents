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

type PlaidAccountMappingRunner = GoogleScriptRunner & {
  getPlaidMappingItems(): void;
  getPlaidMappingAccounts(itemId: string): void;
  savePlaidAccountMapping(
    itemId: string,
    plaidAccountId: string,
    commonCentsAccountId: string,
    plaidAccountType: string,
  ): void;
};

const itemSelect = document.getElementById("itemSelect") as HTMLSelectElement;
const statusElement = document.getElementById("status") as HTMLElement;
const retryButton = document.getElementById("retryButton") as HTMLButtonElement;
const accountSection = document.getElementById("accountSection") as HTMLElement;
const accountList = document.getElementById("accountList") as HTMLElement;
const closeButton = document.getElementById("closeButton") as HTMLButtonElement;
const runner = google.script.run as PlaidAccountMappingRunner;

let selectedItemId: string | null = null;
let loadedAccounts: PlaidMappingAccountsResult | null = null;
let savePending = false;

function showMessage(message: string, isError = false): void {
  statusElement.textContent = message;
  statusElement.className = isError ? "error" : "";
  retryButton.hidden = true;
  retryButton.onclick = null;
}

function showRetry(message: string, retry: () => void): void {
  showMessage(message, true);
  retryButton.hidden = false;
  retryButton.onclick = retry;
}

function loadItems(): void {
  showMessage("Loading connected institutions…");
  runner
    .withSuccessHandler<PlaidMappingItem[]>((items) => {
      const sorted = sortItems(items);
      itemSelect.replaceChildren();
      if (sorted.length === 0) {
        itemSelect.disabled = true;
        itemSelect.add(new Option("No connected institutions", ""));
        showMessage("No connected institutions. Use Common Cents → Connect Plaid Institution…");
        return;
      }

      for (const item of sorted) {
        itemSelect.add(new Option(item.institutionName!, item.itemId));
      }
      itemSelect.disabled = false;
      selectedItemId = itemSelect.value;
      loadAccounts(selectedItemId);
    })
    .withFailureHandler(() => {
      itemSelect.disabled = true;
      showRetry("Could not load connected institutions. Check setup and try again.", loadItems);
    })
    .getPlaidMappingItems();
}

function sortItems(items: PlaidMappingItem[]): PlaidMappingItem[] {
  return [...items].sort((left, right) => {
    return left.institutionName!.localeCompare(right.institutionName!, undefined, {
      sensitivity: "base",
    });
  });
}

function loadAccounts(itemId: string): void {
  selectedItemId = itemId;
  loadedAccounts = null;
  accountSection.hidden = true;
  accountList.replaceChildren();
  itemSelect.disabled = true;
  showMessage("Loading accounts…");
  runner
    .withSuccessHandler<PlaidMappingAccountsResult>((result) => {
      loadedAccounts = result;
      renderAccounts(result);
      itemSelect.disabled = false;
    })
    .withFailureHandler(() => {
      itemSelect.disabled = false;
      showRetry("Could not load accounts for this institution. Try again.", () =>
        loadAccounts(itemId),
      );
    })
    .getPlaidMappingAccounts(itemId);
}

function renderAccounts(result: PlaidMappingAccountsResult): void {
  accountList.replaceChildren();
  accountSection.hidden = false;

  if (result.accounts.length === 0) {
    showMessage("This institution has no accounts to map.");
    return;
  }
  if (result.commonCentsAccountCount === 0) {
    showMessage("There are no Common Cents accounts yet. Use Common Cents → Add Account…");
  } else if (result.accountChoices.length === 0) {
    showMessage("All existing Common Cents accounts already have a provider association.");
  } else {
    showMessage("Choose an existing Common Cents account for each account you want to map.");
  }

  const accountLabels = plaidAccountLabels(result.accounts);
  const choiceLabels = commonCentsAccountLabels(result.accountChoices);
  result.accounts.forEach((account, index) => {
    const row = document.createElement("article");
    row.className = "account-row";

    const header = document.createElement("div");
    header.className = "account-row-header";
    const label = document.createElement("strong");
    label.textContent = accountLabels[index];
    header.append(label);
    row.append(header);

    if (account.mappedCommonCentsAccount) {
      const mapped = document.createElement("p");
      mapped.className = "mapped-account";
      mapped.textContent = `Mapped to: ${commonCentsAccountLabel(account.mappedCommonCentsAccount)}`;
      row.append(mapped);
    } else {
      const unmapped = document.createElement("p");
      unmapped.className = "mapped-account";
      unmapped.textContent = "Unmapped";
      row.append(unmapped);

      if (result.accountChoices.length > 0) {
        const controls = document.createElement("div");
        controls.className = "account-mapping-controls";
        const field = document.createElement("div");
        field.className = "field";
        const targetLabel = document.createElement("label");
        targetLabel.htmlFor = `target-${index}`;
        targetLabel.textContent = "Common Cents account";
        const targetSelect = document.createElement("select");
        targetSelect.id = `target-${index}`;
        targetSelect.add(new Option("Select account…", ""));
        result.accountChoices.forEach((choice, choiceIndex) => {
          targetSelect.add(new Option(choiceLabels[choiceIndex], choice.id));
        });
        field.append(targetLabel, targetSelect);

        const sourceNotice = document.createElement("p");
        sourceNotice.className = "account-details";
        sourceNotice.textContent = "Saving this mapping will change the account Source to Plaid.";
        field.append(sourceNotice);

        const saveButton = document.createElement("button");
        saveButton.type = "button";
        saveButton.className = "primary";
        saveButton.textContent = "Save mapping";
        saveButton.addEventListener("click", () => {
          if (selectedItemId === null || !targetSelect.value || savePending) return;
          saveMapping(account, targetSelect.value, saveButton, targetSelect);
        });
        controls.append(field, saveButton);
        row.append(controls);
      }
    }

    accountList.append(row);
  });
}

function saveMapping(
  account: PlaidMappingAccount,
  commonCentsAccountId: string,
  saveButton: HTMLButtonElement,
  targetSelect: HTMLSelectElement,
): void {
  if (selectedItemId === null) return;
  savePending = true;
  setMappingControlsDisabled(true);
  showMessage("Saving account mapping…");
  runner
    .withSuccessHandler<PlaidMappingSaveResult>((result) => {
      savePending = false;
      setMappingControlsDisabled(false);
      if (result.status === "saved") {
        const choice = loadedAccounts?.accountChoices.find(
          (candidate) => candidate.id === commonCentsAccountId,
        );
        if (choice) {
          account.mappedCommonCentsAccount = {
            id: choice.id,
            name: choice.name,
            institution: choice.institution,
          };
          if (loadedAccounts) {
            loadedAccounts.accountChoices = loadedAccounts.accountChoices.filter(
              (candidate) => candidate.id !== commonCentsAccountId,
            );
          }
        }
        if (loadedAccounts) {
          renderAccounts(loadedAccounts);
          if (
            loadedAccounts.accountChoices.length === 0 &&
            loadedAccounts.commonCentsAccountCount > 0
          ) {
            showMessage(
              `${result.message} All existing Common Cents accounts already have a provider association.`,
            );
            return;
          }
        }
        showMessage(result.message);
        return;
      }
      showMessage(result.message, true);
      saveButton.disabled = false;
      targetSelect.disabled = false;
    })
    .withFailureHandler(() => {
      savePending = false;
      setMappingControlsDisabled(false);
      showMessage(
        "The save result is uncertain. Reopen this dialog to check the saved mapping.",
        true,
      );
      saveButton.disabled = false;
      targetSelect.disabled = false;
    })
    .savePlaidAccountMapping(selectedItemId, account.accountId, commonCentsAccountId, account.type);
}

function setMappingControlsDisabled(disabled: boolean): void {
  itemSelect.disabled = disabled || loadedAccounts === null;
  for (const control of accountList.querySelectorAll("select, button")) {
    (control as HTMLSelectElement | HTMLButtonElement).disabled = disabled;
  }
  closeButton.disabled = disabled;
}

function plaidAccountLabels(accounts: PlaidMappingAccount[]): string[] {
  return accounts.map((account) => {
    const details = [
      account.name,
      account.mask ? `•••• ${account.mask}` : "",
      [account.type, account.subtype].filter(Boolean).join(" · "),
    ].filter(Boolean);
    return details.join(" · ");
  });
}

function commonCentsAccountLabels(accounts: PlaidMappingAccountChoice[]): string[] {
  const baseLabels = accounts.map(commonCentsAccountLabel);
  const counts = new Map<string, number>();
  for (const label of baseLabels) counts.set(label, (counts.get(label) ?? 0) + 1);
  return accounts.map((account, index) =>
    (counts.get(baseLabels[index]) ?? 0) > 1
      ? `${baseLabels[index]} · ${account.id}`
      : baseLabels[index],
  );
}

function commonCentsAccountLabel(account: PlaidMappingAccountChoice): string {
  return [account.name, account.institution].filter(Boolean).join(" · ");
}

itemSelect.addEventListener("change", () => {
  if (itemSelect.value) loadAccounts(itemSelect.value);
});

closeButton.addEventListener("click", () => google.script.host.close());

loadItems();

export {};
