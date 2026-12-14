type MatchingPair = {
  manualTransactionId: string;
  counterpartTransactionId: string;
  manualDate: string;
  counterpartDate: string;
  manualDescription: string;
  counterpartDescription: string;
  account: string;
  amount: number;
  counterpartSource: string;
  checkNumber: string;
  fullDescription: string;
};
type MatchingDecision = {
  manualTransactionId: string;
  counterpartTransactionId: string;
  decision: "approve" | "reject";
};
type MatchingOfferIds = {
  manualTransactionId: string;
  counterpartTransactionId: string;
};
type MatchingManualRowRecord = { transactionId: string; row: number; metadata: string };
type MatchingCounterpartRowRecord = {
  transactionId: string;
  row: number;
  source: string;
  sourceTransactionId: string;
  checkNumber: string;
  fullDescription: string;
};
type MatchingSearchResult = {
  status: "searched" | "failed";
  message: string;
  startDate: string;
  endDate: string;
  pairs: MatchingPair[];
  manualRows: MatchingManualRowRecord[];
  counterpartRows: MatchingCounterpartRowRecord[];
};
type MatchingApplyRequest = {
  offers: MatchingOfferIds[];
  manualRows: MatchingManualRowRecord[];
  counterpartRows: MatchingCounterpartRowRecord[];
  decisions: MatchingDecision[];
};
type MatchingApplyResult = { status: "applied" | "failed" | "partial"; message: string };
type MatchingRunner = GoogleScriptRunner & {
  getMatchingDateRange(): void;
  getUnmatchedTransactionCount(): void;
  searchTransactionMatches(days: number): void;
  applyTransactionMatchDecisions(review: MatchingApplyRequest): void;
};

const countElement = document.getElementById("count") as HTMLElement;
const daysInput = document.getElementById("days") as HTMLInputElement;
const dateRangeElement = document.getElementById("dateRange") as HTMLElement;
const statusElement = document.getElementById("status") as HTMLElement;
const matchesElement = document.getElementById("matches") as HTMLElement;
const closeButton = document.getElementById("closeButton") as HTMLButtonElement;
const searchButton = document.getElementById("searchButton") as HTMLButtonElement;
const applyButton = document.getElementById("applyButton") as HTMLButtonElement;
const matchingRunner = google.script.run as MatchingRunner;
const amountFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  signDisplay: "always",
});

let startDate = "";
let endDate = "";
let pairs: MatchingPair[] = [];
let manualRows: MatchingManualRowRecord[] = [];
let counterpartRows: MatchingCounterpartRowRecord[] = [];
let decisions = new Map<number, "approve" | "reject">();
let decisionControls: HTMLSelectElement[] = [];
let applying = false;

function showStatus(message: string, isError = false): void {
  statusElement.textContent = message;
  statusElement.className = isError ? "error" : "success";
}

function renderPairs(): void {
  matchesElement.replaceChildren();
  decisions = new Map();
  decisionControls = [];
  if (pairs.length === 0) {
    const empty = document.createElement("p");
    empty.className = "field-help";
    empty.textContent = "No potential matches found. Transactions were not changed.";
    matchesElement.appendChild(empty);
    applyButton.disabled = true;
    return;
  }

  const groups = new Map<string, MatchingPair[]>();
  for (const pair of pairs) {
    const group = groups.get(pair.manualTransactionId) ?? [];
    group.push(pair);
    groups.set(pair.manualTransactionId, group);
  }
  for (const group of groups.values()) {
    const section = document.createElement("section");
    section.className = "manual-match-group";
    const heading = document.createElement("h2");
    heading.textContent = `${group[0].manualDate} · ${group[0].manualDescription}`;
    section.appendChild(heading);
    for (const pair of group) {
      const card = document.createElement("article");
      card.className = "match-card";
      const details = document.createElement("p");
      const amount = amountFormatter.format(pair.amount);
      details.textContent = `${pair.counterpartDate} · ${pair.counterpartDescription} · ${pair.account} · ${amount} · ${pair.counterpartSource}`;
      card.appendChild(details);
      if (pair.checkNumber) {
        const checkNumber = document.createElement("p");
        checkNumber.textContent = `Check number: ${pair.checkNumber}`;
        card.appendChild(checkNumber);
      }
      if (pair.fullDescription) {
        const fullDescription = document.createElement("p");
        fullDescription.textContent = `Full description: ${pair.fullDescription}`;
        card.appendChild(fullDescription);
      }
      const pairIndex = pairs.indexOf(pair);
      const choice = document.createElement("select");
      decisionControls.push(choice);
      choice.setAttribute(
        "aria-label",
        `Decision for ${pair.counterpartDate} ${pair.counterpartDescription}`,
      );
      const placeholder = document.createElement("option");
      placeholder.value = "";
      placeholder.textContent = "Choose a decision…";
      choice.appendChild(placeholder);
      for (const [value, label] of [
        ["approve", "Approve"],
        ["reject", "Reject"],
      ]) {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = label;
        choice.appendChild(option);
      }
      choice.addEventListener("change", () => {
        if (choice.value === "approve" || choice.value === "reject")
          decisions.set(pairIndex, choice.value);
        else decisions.delete(pairIndex);
        updateApplyButton();
      });
      card.appendChild(choice);
      section.appendChild(card);
    }
    matchesElement.appendChild(section);
  }
  updateApplyButton();
}

function updateApplyButton(): void {
  const approvedManual = new Set<string>();
  const approvedCounterpart = new Set<string>();
  let compatible = true;
  for (const [index, decision] of decisions) {
    if (decision !== "approve") continue;
    const pair = pairs[index];
    if (
      approvedManual.has(pair.manualTransactionId) ||
      approvedCounterpart.has(pair.counterpartTransactionId)
    ) {
      compatible = false;
      break;
    }
    approvedManual.add(pair.manualTransactionId);
    approvedCounterpart.add(pair.counterpartTransactionId);
  }
  applyButton.disabled =
    applying || decisions.size !== pairs.length || !compatible || pairs.length === 0;
}

function loadOptions(): void {
  matchingRunner
    .withSuccessHandler<number>((days) => {
      daysInput.value = String(days);
      daysInput.disabled = false;
      countElement.textContent = "Loading unmatched transactions...";
      matchingRunner
        .withSuccessHandler<number>((count) => {
          countElement.textContent = `${count} transactions are waiting for review.`;
          searchButton.disabled = count === 0;
        })
        .withFailureHandler((error) => showStatus(error.message, true))
        .getUnmatchedTransactionCount();
    })
    .withFailureHandler((error) => showStatus(error.message, true))
    .getMatchingDateRange();
}

searchButton.addEventListener("click", () => {
  if (!daysInput.reportValidity()) return;
  searchButton.disabled = true;
  applyButton.disabled = true;
  matchesElement.replaceChildren();
  pairs = [];
  manualRows = [];
  counterpartRows = [];
  decisions = new Map();
  dateRangeElement.textContent = "";
  showStatus("Searching for matches…");
  matchingRunner
    .withSuccessHandler<MatchingSearchResult>((result) => {
      searchButton.disabled = false;
      if (result.status === "failed") {
        showStatus(result.message, true);
        return;
      }
      startDate = result.startDate;
      endDate = result.endDate;
      pairs = result.pairs;
      manualRows = result.manualRows;
      counterpartRows = result.counterpartRows;
      dateRangeElement.textContent = `Reviewing ${startDate} through ${endDate} (inclusive).`;
      showStatus("");
      renderPairs();
    })
    .withFailureHandler((error) => {
      searchButton.disabled = false;
      showStatus(error.message, true);
    })
    .searchTransactionMatches(Number(daysInput.value));
});

applyButton.addEventListener("click", () => {
  if (applyButton.disabled) return;
  applying = true;
  applyButton.disabled = true;
  searchButton.disabled = true;
  closeButton.disabled = true;
  daysInput.disabled = true;
  for (const control of decisionControls) control.disabled = true;
  showStatus("Saving decisions…");
  const payload: MatchingApplyRequest = {
    offers: pairs.map(({ manualTransactionId, counterpartTransactionId }) => ({
      manualTransactionId,
      counterpartTransactionId,
    })),
    manualRows,
    counterpartRows,
    decisions: pairs.map((pair, index) => ({
      manualTransactionId: pair.manualTransactionId,
      counterpartTransactionId: pair.counterpartTransactionId,
      decision: decisions.get(index)!,
    })),
  };
  matchingRunner
    .withSuccessHandler<MatchingApplyResult>((result) => {
      applying = false;
      closeButton.disabled = false;
      if (result.status === "applied") {
        showStatus(result.message);
        searchButton.disabled = true;
      } else {
        showStatus(result.message, true);
        searchButton.disabled = false;
      }
    })
    .withFailureHandler((error) => {
      applying = false;
      closeButton.disabled = false;
      searchButton.disabled = false;
      showStatus(error.message, true);
    })
    .applyTransactionMatchDecisions(payload);
});

closeButton.addEventListener("click", () => google.script.host.close());
loadOptions();

export {};
