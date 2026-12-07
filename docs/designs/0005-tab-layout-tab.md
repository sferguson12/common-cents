# Tab Layout structure and logical reference function

**Status:** Proposal requiring human review and approval before implementation.

**Related issue:** [#14 — Design the tab layout sheet](https://github.com/sferguson12/common-cents/issues/14)

## Objective and scope

Define the `Tab Layout` sheet that maps stable logical tab and column identifiers to physical sheet names and header labels, and define the workbook named function that consumes those mappings.

Create the fixed `Tab Layout` scaffold first. Its rows are then generated from the JSON definitions of the other managed tabs: Transactions, Accounts, Categories, and Settings. Each tab definition owns its logical tab ID, logical column IDs, and physical header labels; bootstrap derives that tab's mapping rows from those fields. `Tab Layout` does not contain a mapping to itself. Its mapping contract is fixed in A:G. A hidden H column stores initializer schema hashes and is not part of the mapping. Apps Script resolves logical fields by reading this fixed mapping table. Spreadsheet formulas access mapped ranges through the `COLUMN_REF` named function.

The approved tab and column definitions, mappings, validation rules, formulas, and protection targets feed the JSON workbook configuration in the [spreadsheet bootstrap design](0007-spreadsheet-bootstrap.md). The JSON is the source of each tab's mapping content; no second hand-maintained mapping list is introduced.

## Established requirements and related designs

- Every managed tab uses row 1 for headers and starts data in row 2.
- Each logical `(Tab, Column)` pair is unique. Logical identifiers are stable and distinct from physical tab names and header labels.
- Physical tab renames and header-label renames are officially supported by updating the corresponding `Tab Name` and `Header` values in this mapping.
- Apps Script resolves logical fields through the fixed A:G mapping table, using mapped tab names and computed column indexes. Spreadsheet formulas use the `COLUMN_REF(tab_id, column_id)` named function. Bootstrap writes mappings from per-tab JSON definitions, and supported physical renames update the mapped labels.
- Application-owned mapping definitions and computed formula cells are protected with warning-only ranges.

The [Transactions](0001-transactions-tab.md), [Accounts](0002-accounts-tab.md), [Categories](0003-categories-tab.md), and [Settings](0004-settings-tab.md) designs provide the managed structures represented here. Their logical identifiers are not physical labels or positions.

## Tab Layout sheet structure

The `Tab Layout` sheet has this fixed schema in columns A:G. Its own header row is row 1 and mapping rows begin at row 2. The seven mapping positions are directly specified in the named function and bootstrap configuration. The JSON defines the scaffold's headers directly, but they do not produce Tab Layout mapping rows. Column H is reserved for hidden schema-hash metadata.

| Column | Header        | Meaning                                                                                         |
| ------ | ------------- | ----------------------------------------------------------------------------------------------- |
| A      | Tab           | Stable logical tab identifier, such as `transactions`. Do not use the physical sheet name here. |
| B      | Tab Name      | Current physical sheet name, such as `Transactions`.                                            |
| C      | Column        | Stable logical column identifier, such as `amount` or `accountId`.                              |
| D      | Header        | Current physical header label in row 1 of the mapped sheet.                                     |
| E      | Column Index  | Formula result: the unique one-based position of Header in the mapped tab's row 1.              |
| F      | Column Letter | Formula result: the letter or letters corresponding to Column Index.                            |
| G      | Reference     | Formula result: the mapped data range, beginning in row 2, such as `'Transactions'!E2:E`.       |
| H      | Schema Hash   | Hidden initializer metadata for the last applied physical column schema; not a mapping field.    |

Each row describes one column from another managed tab. Generate the rows from that tab's JSON definition when the tab is created or additively extended. `Tab` and `Column` identifiers never change during physical renames. Do not include any row whose `Tab` value identifies the `Tab Layout` sheet.

### Mapping constraints and protection

Use data validation to require a unique `(Tab, Column)` pair and a unique `(Tab, Header)` pair. Header labels may repeat across different tabs, but not within the same mapped tab. Configure these constraints in the `Tab Layout` JSON definition and reject invalid input. Also require the actual mapped header to occur exactly once in the target tab's row 1; a missing or duplicate physical header produces an error instead of selecting a position.

The mapping is application-owned configuration. Apply warning-only protection to A:G, including the definitions in A:D and computed formulas in E:G. The warning preserves the workbook owner's ability to make an approved rename or repair while flagging accidental edits. Validation and formula errors remain visible if a mapping is changed inconsistently.

## Formulas in the initial JSON definition

Unlike other managed tab formulas, the `Tab Layout` formula definitions are included in the initial JSON implementation. Bootstrap creates the `Tab Layout` scaffold first, then creates each managed tab and appends its mapping rows. As each row is appended, bootstrap writes its E:G formulas from the JSON definitions. Thus the formulas are created and populated during the initial workbook setup. They use the fixed A:G mapping layout and row 1 header / row 2 data convention; they do not use `COLUMN_REF` to discover themselves.

The following formulas are a proposed initial realization for row 2; each configured mapping row receives its corresponding formula. They use exact, case-sensitive header comparison and return an error if the target header is missing or repeated.

```text
E2 — Column Index
=IF(SUMPRODUCT(--EXACT(D2,INDIRECT("'"&SUBSTITUTE(B2,"'","''")&"'!1:1")))=1,MATCH(TRUE,ARRAYFORMULA(EXACT(D2,INDIRECT("'"&SUBSTITUTE(B2,"'","''")&"'!1:1"))),0),NA())

F2 — Column Letter
=IF(E2>0,SUBSTITUTE(ADDRESS(1,E2,4),"1",""),NA())

G2 — Reference
=IF(F2<>"","'"&SUBSTITUTE(B2,"'","''")&"'!"&F2&"2:"&F2,NA())
```

`EXACT` compares case, spacing, and other characters literally; `MATCH` with `0` locates an exact item; `ADDRESS` constructs the column address; and `INDIRECT` resolves the configured physical tab reference. These Google Sheets functions are documented in [EXACT](https://support.google.com/docs/answer/3094073), [MATCH](https://support.google.com/docs/answer/3093378), [ADDRESS](https://support.google.com/docs/answer/3093308), and [INDIRECT](https://support.google.com/docs/answer/3093377). Validate the complete formulas in a synthetic workbook before implementation; no live spreadsheet experiment has been performed.

### `COLUMN_REF` named function

Define the named function `COLUMN_REF(tab_id, column_id)` to return the mapped data range for exactly one logical pair. This is the supported registry access interface for sheet formulas. It resolves mappings from fixed Tab Layout locations, rejects blank or ambiguous identifiers, and returns the range from row 2 onward. It must not accept a logical `Tab Layout` identifier.

Spreadsheet formulas use it instead of hardcoded physical references, for example:

```text
=SUM(COLUMN_REF("transactions","amount"))

=SUMIF(
  COLUMN_REF("transactions","category"),
  "Groceries",
  COLUMN_REF("transactions","amount")
)
```

Google's [named function guidance](https://support.google.com/docs/answer/12504534) documents function names, argument placeholders, and formula definitions. The approved definition of `COLUMN_REF` must be included in the named-function setup instructions planned separately; if it has not yet been created, dependent cells may show `#NAME?` while bootstrap still completes.

## Rename behavior

Renames preserve logical identifiers and are implemented by changing physical mapping values:

- Renaming a managed sheet updates `Tab Name` on every row for that logical `Tab`.
- Renaming a column header updates `Header` on its mapping row.
- The physical header remains unique within the managed tab, and formulas continue to resolve through the same logical pair.

No code changes, caller formula changes, alias table, or migration of transaction data is required for a supported physical rename. If a mapping is incomplete, duplicates another `(Tab, Column)` or `(Tab, Header)` pair, or points to a missing/ambiguous physical header, spreadsheet formulas using `COLUMN_REF` and Apps Script mapping resolution fail rather than falling back to a physical position.

## Creation order

`Tab Layout` must exist before bootstrap creates any other managed tab because each tab definition contributes mapping rows to it. The initial sequence is:

1. Create the fixed A:G `Tab Layout` mapping scaffold, reserve hidden column H for schema hashes, then apply its validation rules and warning-only protections.
2. For each other managed tab, create its structure from its JSON definition.
3. From that tab definition, append one mapping row per logical column and populate E:G with the configured formulas.
4. Once all managed tabs and mappings exist, named-function consumers can resolve the configured fields. The separate manual named-function setup may happen afterward; dependent formulas can temporarily show `#NAME?`.

Additive updates follow the same dependency: the Tab Layout scaffold already exists, and each new tab or column definition supplies only its missing mapping rows.

## Assumptions and unresolved decisions

- The fixed `Tab Layout` name and A:G mapping schema are part of the bootstrap contract; H is reserved hidden metadata. Renaming this sheet or reordering its own columns is unsupported because the named function uses the fixed positions.
- Managed tabs use row 1 headers and row 2 data.
- Each managed tab definition owns the logical IDs and header labels that bootstrap uses to generate its mapping rows.
- Create the Tab Layout scaffold before other managed tabs.
- Physical tab and header renames are supported by updating mappings.
- No self-mapping row is present.
- Exact formula evaluation and named-function behavior require verification in a synthetic spreadsheet before implementation. The `COLUMN_REF` manual setup dialog is a separate follow-up, not part of this sheet's JSON bootstrap.

This proposal defines the mapping content and interface needed by the initial JSON configuration; it does not define transaction, account, category, or settings data-population workflows.
