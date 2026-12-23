export {};

type SetupField = {
  setupRow: number;
  lineItem: string;
  type: "" | "Income" | "Deduction";
  valueType: "Number" | "Date" | "Currency";
  required: boolean;
};
type EntryResult =
  | { status: "created"; message: string; inserted: number }
  | { status: "failed"; message: string };
type Runner = GoogleScriptRunner & {
  getPaycheckEntryOptions(): void;
  getPaycheckSetup(accountId: string): void;
  createPaycheck(input: {
    accountId: string;
    values: Array<{ setupRow: number; value: string }>;
  }): void;
};
const form = document.getElementById("paycheckForm") as HTMLFormElement;
const account = document.getElementById("account") as HTMLSelectElement;
const fieldsHost = document.getElementById("fields") as HTMLElement;
const netRow = document.getElementById("netPayRow") as HTMLElement;
const netPay = document.getElementById("netPay") as HTMLInputElement;
const calculationStatus = document.getElementById("calculationStatus") as HTMLElement;
const status = document.getElementById("status") as HTMLElement;
const submit = document.getElementById("submitButton") as HTMLButtonElement;
const cancel = document.getElementById("cancelButton") as HTMLButtonElement;
const runner = google.script.run as Runner;
let setup: SetupField[] = [];
let loading = true;
let pending = false;
let created = false;

function message(text: string, error = false): void {
  status.textContent = text;
  status.className = error ? "error" : "";
}
function parseCurrency(raw: string, direction: "Income" | "Deduction"): number | null {
  const value = raw.trim();
  if (!value) return null;
  const paren = /^\((.*)\)$/.exec(value);
  const negative = value.startsWith("-") || !!paren;
  if (paren && paren[1].startsWith("-")) return NaN;
  if (direction === "Income" && negative) return NaN;
  const digits = (paren ? paren[1] : value).replace(/^-/, "").replace(/^\$/, "");
  if (!/^(?:\d{1,3}(?:,\d{3})+|\d+)?(?:\.\d{1,2})?$/.test(digits) || !/\d/.test(digits)) return NaN;
  const [whole = "0", fraction = ""] = digits.replace(/,/g, "").split(".");
  const cents = Number(BigInt(whole || "0") * 100n + BigInt((fraction + "00").slice(0, 2)));
  if (!Number.isSafeInteger(cents)) return NaN;
  return direction === "Deduction" ? -cents : cents;
}
function formatCurrency(cents: number, deduction = false): string {
  const absoluteCents = Math.abs(cents);
  const dollars = Math.floor(absoluteCents / 100).toLocaleString("en-US");
  const fraction = String(absoluteCents % 100).padStart(2, "0");
  const amount = `${dollars}.${fraction}`;
  return deduction ? `($${amount})` : `$${amount}`;
}
function editableRows(): Array<{ field: SetupField; input: HTMLInputElement }> {
  return setup
    .filter((field) => field.lineItem !== "Net Pay")
    .map((field) => ({
      field,
      input: fieldsHost.querySelector(`[data-row="${field.setupRow}"]`) as HTMLInputElement,
    }));
}
function calculate(): boolean {
  let cents = 0;
  for (const { field, input } of editableRows()) {
    if (field.valueType !== "Currency" || !input.value.trim()) continue;
    const parsed = parseCurrency(input.value, field.type as "Income" | "Deduction");
    if (parsed === null || !Number.isSafeInteger(parsed) || !Number.isSafeInteger(cents + parsed)) {
      netPay.value = "";
      calculationStatus.textContent = `Check ${field.lineItem}.`;
      return false;
    }
    cents += parsed;
  }
  if (cents < 0) {
    netPay.value = "";
    calculationStatus.textContent = "Deductions exceed income. Check the paycheck amounts.";
    return false;
  }
  netPay.value = formatCurrency(cents);
  calculationStatus.textContent = "";
  return true;
}
function render(rows: SetupField[]): void {
  setup = rows;
  fieldsHost.replaceChildren();
  const net = setup.find((row) => row.lineItem === "Net Pay");
  netRow.hidden = !net;
  for (const field of setup.filter((row) => row.lineItem !== "Net Pay")) {
    const row = document.createElement("div");
    row.className = "paycheck-row";
    const label = document.createElement("label");
    label.htmlFor = `field-${field.setupRow}`;
    label.textContent = `${field.lineItem}${field.required ? " *" : ""}`;
    const input = document.createElement("input");
    input.id = `field-${field.setupRow}`;
    input.dataset.row = String(field.setupRow);
    input.required = field.required;
    input.type =
      field.valueType === "Date" ? "date" : field.valueType === "Number" ? "number" : "text";
    if (field.valueType === "Number") {
      input.step = field.lineItem === "Pay Period" ? "1" : "any";
      if (field.lineItem === "Pay Period") input.min = "1";
    }
    if (field.valueType === "Currency") {
      input.inputMode = "decimal";
      input.classList.add("currency", field.type.toLowerCase());
      input.addEventListener("input", calculate);
      input.addEventListener("blur", () => {
        const cents = parseCurrency(input.value, field.type as "Income" | "Deduction");
        if (cents !== null && Number.isSafeInteger(cents))
          input.value = formatCurrency(cents, field.type === "Deduction");
        calculate();
      });
    }
    row.append(label, input);
    fieldsHost.append(row);
  }
  calculate();
  submit.disabled = false;
}
function loadOptions(): void {
  runner
    .withSuccessHandler<{ accounts: Array<{ id: string; label: string }> }>((result) => {
      account.replaceChildren(new Option("Select income source…", ""));
      result.accounts.forEach((item) => account.add(new Option(item.label, item.id)));
      loading = false;
      account.disabled = false;
      submit.disabled = true;
      if (!result.accounts.length) message("Use Add Income Source first.", true);
    })
    .withFailureHandler((error) => {
      loading = false;
      account.disabled = true;
      submit.disabled = true;
      message(error?.message || "Could not load income sources.", true);
    })
    .getPaycheckEntryOptions();
}
account.addEventListener("change", () => {
  if (created || pending) return;
  fieldsHost.replaceChildren();
  netRow.hidden = true;
  setup = [];
  submit.disabled = true;
  message("");
  calculationStatus.textContent = "";
  if (!account.value) return;
  account.disabled = true;
  runner
    .withSuccessHandler<SetupField[]>((rows) => {
      render(rows);
      account.disabled = false;
    })
    .withFailureHandler((error) => {
      account.value = "";
      account.disabled = false;
      message(error?.message || "Could not load paycheck setup.", true);
    })
    .getPaycheckSetup(account.value);
});
cancel.addEventListener("click", () => google.script.host.close());
form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (pending || created || loading || !form.reportValidity()) return;
  if (!calculate()) return;
  const values = editableRows().map(({ field, input }) => {
    if (field.valueType === "Currency" && input.value.trim()) {
      const cents = parseCurrency(input.value, field.type as "Income" | "Deduction");
      if (cents !== null && Number.isSafeInteger(cents))
        return { setupRow: field.setupRow, value: formatCurrency(Math.abs(cents)) };
    }
    return { setupRow: field.setupRow, value: input.value };
  });
  pending = true;
  submit.disabled = true;
  account.disabled = true;
  cancel.disabled = true;
  editableRows().forEach(({ input }) => {
    input.disabled = true;
  });
  message("Saving paycheck…");
  runner
    .withSuccessHandler<EntryResult>((result) => {
      pending = false;
      if (result.status === "created") {
        created = true;
        account.disabled = true;
        cancel.disabled = false;
        message(`${result.message} ${result.inserted} rows created.`);
        cancel.textContent = "Close";
        return;
      }
      account.disabled = false;
      cancel.disabled = false;
      editableRows().forEach(({ input }) => {
        input.disabled = false;
      });
      submit.disabled = false;
      message(result.message, true);
    })
    .withFailureHandler(() => {
      pending = false;
      account.disabled = false;
      cancel.disabled = false;
      editableRows().forEach(({ input }) => {
        input.disabled = false;
      });
      submit.disabled = false;
      message("The paycheck may be incomplete. Review Transactions before submitting again.", true);
    })
    .createPaycheck({ accountId: account.value, values });
});
loadOptions();
