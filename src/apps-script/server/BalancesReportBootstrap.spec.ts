import { describe, expect, it } from "vitest";
import { loadAppsScriptGlobals } from "./shared/testing/testHarness";

describe("Balances report bootstrap formulas", () => {
  const globals = loadAppsScriptGlobals({}, ["BalancesReportBootstrap.ts"]);

  it("builds error-visible account and panel formulas with balanced syntax", () => {
    const makeAccountFormula = globals.balancesAccountCalculationFormula_ as (
      ...args: string[]
    ) => string;
    const makePanelFormula = globals.groupedBalancePanelFormula_ as (
      data: string,
      className: "Asset" | "Liability",
    ) => string;
    const formulas = [
      makeAccountFormula(
        "accounts",
        "names",
        "classes",
        "groups",
        "visibility",
        "sources",
        "historyIds",
        "dates",
        "balances",
      ),
      makePanelFormula("'Calc - Balances'!A2:G", "Asset"),
    ];
    for (const formula of formulas) {
      expect(formula.startsWith("=")).toBe(true);
      expect(formula).not.toContain("IFERROR");
      expect(formula.match(/\(/g)?.length).toBe(formula.match(/\)/g)?.length);
    }
    expect(formulas[0]).toContain("XLOOKUP(id,$M$2:$M,$N$2:$N,0)");
    expect(formulas[0]).not.toContain("IFNA(VLOOKUP");
    expect(formulas[1]).toContain("SUMPRODUCT(--ISERROR('Calc - Balances'!A2:G))>0");
    expect(formulas[1]).not.toContain("SUM(N(ISERROR(");
    expect(formulas[1]).toContain("SUM(FILTER(CHOOSECOLS(rows,3),CHOOSECOLS(rows,5)=g))");
    expect(formulas[1]).not.toContain("SUMIF(CHOOSECOLS(rows");
    expect(formulas[0]).toContain('(accounts<>"")');
    expect(formulas[0]).toContain("SUM(eligible)=0");
    expect(formulas[1]).not.toContain("REDUCE(");
    expect(formulas[1]).toContain("SORT(VSTACK(");
  });

  it("calls the custom function with a direct helper range reference", () => {
    const formulaBuilder = globals.balancesTransactionAdjustmentFormula_ as () => string;
    expect(formulaBuilder()).toBe("=BALANCE_ADJUSTMENTS(J2:L)");
  });

  it("spills relevant Manual Plaid rows into the directly referenced helper range", () => {
    const formulaBuilder = globals.balancesTransactionRowsFormula_ as (...args: string[]) => string;
    const formula = formulaBuilder(
      "txIds",
      "amounts",
      "metadata",
      "txSources",
      "accountIds",
      "accountSources",
      "visibility",
    );

    expect(formula).toContain('txSources="Manual"');
    expect(formula).toContain('accountSources="Plaid"');
    expect(formula).toContain("VSTACK");
    expect(formula).not.toContain("BALANCE_ADJUSTMENTS");
    expect(formula).not.toMatch(/(?:1000|10000|100000)/);
    expect(formula.match(/\(/g)?.length).toBe(formula.match(/\)/g)?.length);
  });
});
