import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { transformSync } from "esbuild";
import { describe, expect, it } from "vitest";

type InsertionCall = { method: "before" | "after"; row: number; count: number };

function getInserter(lastUsedRow: number): {
  calls: InsertionCall[];
  tab: unknown;
  insertRows: (tab: unknown, insertionRow: number, rowCount: number) => number;
} {
  const calls: InsertionCall[] = [];
  const context = createContext({});
  const source = readFileSync(new URL("./TransactionRows.ts", import.meta.url), "utf8");
  runInContext(transformSync(source, { loader: "ts" }).code, context);
  const sheet = {
    getLastRow: () => lastUsedRow,
    insertRowsBefore: (row: number, count: number) => calls.push({ method: "before", row, count }),
    insertRowsAfter: (row: number, count: number) => calls.push({ method: "after", row, count }),
  };
  return {
    calls,
    tab: { sheet },
    insertRows: context.insertTransactionRows_ as (
      tab: unknown,
      insertionRow: number,
      rowCount: number,
    ) => number,
  };
}

describe("transaction row insertion", () => {
  it("inserts one batch before the target row", () => {
    const { calls, tab, insertRows } = getInserter(5);

    expect(insertRows(tab, 3, 2)).toBe(3);
    expect(calls).toEqual([{ method: "before", row: 3, count: 2 }]);
  });

  it("inserts one batch after the last used row, including an empty ledger", () => {
    const populated = getInserter(5);
    const empty = getInserter(0);

    expect(populated.insertRows(populated.tab, 6, 1)).toBe(6);
    expect(empty.insertRows(empty.tab, 2, 1)).toBe(2);
    expect(populated.calls).toEqual([{ method: "after", row: 5, count: 1 }]);
    expect(empty.calls).toEqual([{ method: "after", row: 1, count: 1 }]);
  });
});
