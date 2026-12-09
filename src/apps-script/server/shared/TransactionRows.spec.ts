import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { transformSync } from "esbuild";
import { describe, expect, it } from "vitest";

type InsertionCall = { method: "before" | "after"; row: number; count: number };
type FormatCopy = { sourceRow: number; startRow: number; endRow: number };
type ValidationCopy = { sourceRow: number; destinationRow: number; rowCount: number };

function getInserter(
  lastUsedRow: number,
  blankRows: number[] = [],
): {
  calls: InsertionCall[];
  formatCopies: FormatCopy[];
  validationCopies: ValidationCopy[];
  tab: unknown;
  insertRows: (tab: unknown, insertionRow: number, rowCount: number) => number;
} {
  const calls: InsertionCall[] = [];
  const formatCopies: FormatCopy[] = [];
  const validationCopies: ValidationCopy[] = [];
  const validationReads: number[] = [];
  const context = createContext({});
  const source = readFileSync(new URL("./TransactionRows.ts", import.meta.url), "utf8");
  runInContext(transformSync(source, { loader: "ts" }).code, context);
  const sheet = {
    getLastRow: () => lastUsedRow,
    getMaxColumns: () => 22,
    insertRowsBefore: (row: number, count: number) => calls.push({ method: "before", row, count }),
    insertRowsAfter: (row: number, count: number) => calls.push({ method: "after", row, count }),
    getRange: (rangeRow: number, _column: number, rowCount = 1, columns = 1) => ({
      getValues: () =>
        Array.from({ length: rowCount }, (_, index) =>
          Array(columns).fill(
            rangeRow + index <= lastUsedRow && !blankRows.includes(rangeRow + index)
              ? "occupied"
              : "",
          ),
        ),
      getFormulas: () => Array.from({ length: rowCount }, () => Array(columns).fill("")),
      copyFormatToRange: (
        _sheet: unknown,
        _column: number,
        _lastColumn: number,
        startRow: number,
        endRow: number,
      ) => formatCopies.push({ sourceRow: rangeRow, startRow, endRow }),
      getDataValidations: () => {
        validationReads.push(rangeRow);
        return [["category-list", "transaction-id-unique"]];
      },
      setDataValidations: (values: unknown[][]) =>
        validationCopies.push({
          sourceRow: validationReads[validationReads.length - 1],
          destinationRow: rangeRow,
          rowCount: values.length,
        }),
      getNumRows: () => rowCount,
    }),
  };
  return {
    calls,
    formatCopies,
    validationCopies,
    tab: { sheet, columns: { date: 1, amount: 2 } },
    insertRows: context.insertTransactionRows_ as (
      tab: unknown,
      insertionRow: number,
      rowCount: number,
    ) => number,
  };
}

describe("transaction row insertion", () => {
  it("inserts one batch before the target row", () => {
    const { calls, formatCopies, validationCopies, tab, insertRows } = getInserter(5);

    expect(insertRows(tab, 3, 2)).toBe(3);
    expect(calls).toEqual([{ method: "before", row: 3, count: 2 }]);
    expect(formatCopies).toEqual([]);
    expect(validationCopies).toEqual([]);
  });

  it("inserts after the last used row and formats batches inserted at row 2", () => {
    const populated = getInserter(5);
    const empty = getInserter(0);
    const partiallyUsed = getInserter(4, [2]);

    expect(populated.insertRows(populated.tab, 6, 1)).toBe(6);
    expect(empty.insertRows(empty.tab, 2, 1)).toBe(2);
    expect(populated.calls).toEqual([{ method: "after", row: 5, count: 1 }]);
    expect(empty.calls).toEqual([{ method: "after", row: 1, count: 1 }]);
    expect(populated.formatCopies).toEqual([]);
    expect(empty.formatCopies).toEqual([{ sourceRow: 3, startRow: 2, endRow: 2 }]);
    expect(populated.validationCopies).toEqual([]);
    expect(empty.validationCopies).toEqual([{ sourceRow: 3, destinationRow: 2, rowCount: 1 }]);

    expect(partiallyUsed.insertRows(partiallyUsed.tab, 2, 2)).toBe(2);
    expect(partiallyUsed.calls).toEqual([{ method: "before", row: 2, count: 2 }]);
    expect(partiallyUsed.formatCopies).toEqual([{ sourceRow: 4, startRow: 2, endRow: 3 }]);
    expect(partiallyUsed.validationCopies).toEqual([
      { sourceRow: 4, destinationRow: 2, rowCount: 2 },
    ]);
  });
});
