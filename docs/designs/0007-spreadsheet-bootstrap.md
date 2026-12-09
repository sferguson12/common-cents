# Spreadsheet bootstrap and presentation configuration

**Status:** Proposal requiring human review and approval before implementation. Related tab proposals remain subject to their own approval; this document does not settle their open business rules.

**Related issue:** [#15 — Design spreadsheet bootstrap and presentation configuration](https://github.com/sferguson12/common-cents/issues/15)

## Summary and scope

Add **Common Cents → Initialize spreadsheet…** to the spreadsheet menu. The user has already created a blank spreadsheet, bound the Apps Script project, and installed its application code. Selecting this action creates the configured missing tabs and installs their headers, initial application metadata, formulas, validation, warning-only protections, and presentation.

Ship one application-owned JSON workbook definition with the script. Keep bootstrap orchestration in TypeScript compiled for Apps Script V8. The definition expresses workbook structure and application-owned content, including setting definitions; the user's spreadsheet contains the resulting editable data and configured values. Repeated successful initialization is idempotent. Initialize adds missing tabs and columns. For an existing column, it may update the header, width, number format, alignment, or hidden state only when the column still matches the last state Initialize recorded. A top-level definition revision skips schema inspection on unchanged runs. Settings, formulas, validations, protections, and starter content are installed for new tabs or columns; this is not a general migration system. Automatic recovery or resumption after an interrupted write is out of scope.

The proposal covers initial setup and adding tabs or columns later. Spreadsheet creation, script binding, deployment tooling, ingestion, financial calculations whose rules remain unresolved, general repair, and automatic row-growth workflows require separate decisions. The operation is not a reset: it does not delete or rename definitions, rewrite existing settings or user data, or transform existing values.

## Requirements and constraints

### Established requirements

- Issue #15 requires JSON configuration, creation of missing tabs, required formulas and validation, warning-only protected ranges, a proposed font and color scheme, frozen headers where appropriate, and default zebra striping for most sheets.
- Existing tabs, user data, successful repeated runs, and additive updates need explicit behavior.
- The user's clarification starts setup at a new menu selection after manual creation of the blank spreadsheet and binding of the Apps Script container.
- `Hourly Rate` is a `Settings` definition with numeric value type and currency formatting. Bootstrap creates its name and description but leaves its `Value` cell blank; it does not initialize a rate. Type-appropriate numeric validation is included without imposing an unresolved positive-only rule.
- The user-approved Accounts clarification defines `Source` as `Manual`, `Plaid`, or `CSV`, with list validation and the same meaning as `Transactions.Source`. Accounts `Type` and `Group` are user-defined text without enum/list validation or application logic. `Class` is selected by the user as `Asset` or `Liability`; bootstrap applies no default. Any Plaid-derived `Class` suggestion flow is outside blank-workbook setup.
- Setting and Description cells are protected with warning-only ranges; Value cells remain editable. Settings are initialized with a newly created Settings tab and are not tracked as an additive migration system.
- The user accepts installing configured formulas before `COLUMN_REF` exists. Those cells may show `#NAME?` until the user manually creates the named function; its absence must not block bootstrap.
- Repository decisions establish TypeScript, Apps Script V8, Google Sheets, and user control of the workbook and infrastructure. No build tool, dependency, package manager, or shared library is established.

### Related design inputs and approval boundaries

Issues #1 and #11–14 define the initial managed-tab content that feeds this design's JSON workbook definition. The [Transactions](0001-transactions-tab.md), [Accounts](0002-accounts-tab.md), [Categories](0003-categories-tab.md), [Settings](0004-settings-tab.md), and [Tab Layout](0005-tab-layout-tab.md) proposals supply the tab and column identities, physical labels, approved declarative constraints, formulas, validations, warning protections, and initial application metadata that the JSON must represent. Only reviewed and approved details belong in the initial JSON; unresolved rules remain explicit and must not be filled in by assumptions.

The JSON is packaged with the Apps Script and initializes a blank workbook's structure and application-owned content. It does not contain transaction or account records; Categories contain only the approved starter set. Settings definitions are declared in `settings`; Tab Layout mappings are generated as application metadata rows. An initial setting value is included only when explicitly approved, while values users configure remain workbook data. The tab designs define what the workbook contains, while data-entry and provider-population workflows remain separate concerns. For Accounts, bootstrap creates no account rows and does not set a `Class` default; the user selects `Asset` or `Liability` for each account. The `Source` list offers `Manual`, `Plaid`, and `CSV`; user-defined `Type` and `Group` remain free text.

The Tab Layout design fixes the registry's name and A:H layout; H is a hidden initializer-owned schema hash and is not part of the logical mapping. Each managed tab's JSON definition owns its logical tab ID, logical column IDs, and physical headers; bootstrap derives that tab's mapping rows from its definition. The Tab Layout sheet has no self-mapping. Its scaffold must be created first, before other managed tabs are added. Apps Script resolves logical fields from this fixed mapping table; spreadsheet formulas use `COLUMN_REF`.

The presentation, configuration structure, and protection inventory below are proposals for review. No application or JSON artifact is implemented by this document.

## Proposed design

### Menu entry and execution

The bound script's `onOpen` adds a `Common Cents` menu with `Initialize spreadsheet…`. Opening the spreadsheet adds the menu without changing workbook contents. Google documents bound-script menus and their association with script functions in its [custom menu guide](https://developers.google.com/apps-script/guides/menus).

The selection opens a custom HTML modal dialog. It explains that setup creates missing Common Cents tabs and asks the user to avoid editing the workbook during setup. The user can cancel before any writes. After confirmation, the dialog calls the authorized bootstrap server function through asynchronous `google.script.run`; the dialog displays the running state and then the success or failure result. Apps Script modal dialogs prevent the initiating user from interacting with the spreadsheet editor while open, and HTML-service pages can call server functions asynchronously through [`google.script.run`](https://developers.google.com/apps-script/guides/html/communication). The initial Google authorization flow may occur on first use. Keep setup out of the simple `onOpen` trigger, whose execution and authorization restrictions are documented in [simple triggers](https://developers.google.com/apps-script/guides/triggers).

The dialog action is labeled `Initialize spreadsheet` before successful initialization and `Update spreadsheet` after a successful initialization has been recorded.

While setup runs, the dialog polls a read-only server status function for the current operation, including the tab being prepared where applicable. Status updates do not include financial values and do not promise percentage completion.

After confirmation, validate the complete definition and perform its operations. Inspect only workbook state needed by the operation being performed, including checks needed to avoid overwriting the owner's data. Do not run a whole-workbook audit or reconcile unrelated owner edits. If a sheet-creation call encounters a name conflict after earlier operations have written, report the failure and leave prior writes in place.

Report created, updated, already initialized, blocked, and failed outcomes. A failure must identify the affected tab and operation without exposing financial values. If the recorded definition revision is unchanged, return `already-initialized` without checking whether the owner later removed or renamed a managed sheet or mapping. Automatic rollback or resumption after a failed write is not required; the owner can remove affected generated artifacts and restart setup. No HTML sidebar, web app, background trigger, or external setup service is needed.

### Configuration packaging and contract

Maintain the workbook manifest and per-tab source JSON definitions under `src/apps-script/server/config`; keep their JSON Schemas under `src/apps-script/server/schema`. Each source JSON includes a relative `$schema` reference for editor validation and completion. The manifest lists stable logical tab IDs in definition order. Each tab file is named `{tab-id}-definition.json` and contains that tab's structure plus its scoped settings, formulas, validations, and warning protections. The build validates the manifest, every referenced tab file, and the assembled workbook definition before embedding the assembled JSON as a string in the script artifact; source-only `$schema` references are omitted from the assembled definition. Apps Script parses that string at runtime. The built definition retains the current workbook-level structure. Do not assume Apps Script has a Node.js filesystem, runtime JSON imports, or a local repository checkout. Runtime setup does not fetch configuration from GitHub, Drive, or a hosted endpoint.

Use a format version to identify the supported JSON shape and a top-level definition revision to avoid inspecting column state on unchanged runs. Increment the revision whenever the shipped workbook definition changes. When the revision changes, Initialize compares configured tabs and columns with the workbook; do not preserve full snapshots of earlier definitions. Missing tabs and mapped columns are added. For an existing mapped column, a hidden hash in Tab Layout records its last initializer-managed physical schema state. Initialize updates that column only when the current state still matches that hash, then stores a hash of the resulting state. A mismatch means the owner changed the column, so Initialize preserves it. This hash covers the header, width, data-row number formats and horizontal alignments, and hidden state; it does not cover cell contents or cosmetic colors/fonts. Settings and other application-owned content are installed only with a newly created tab; formulas, validations, and warning protections are applied to newly created tabs or columns. When creating a managed tab, delete trailing grid columns beyond its configured schema width. Never trim columns from a tab that existed before the current initialization. Removing managed tabs or mapped columns is not automated.

| Configuration element | Contract                                                                                                                                                                                                                                                                                                                                                                                              |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `formatVersion`       | Supported JSON shape.                                                                                                                                                                                                                                                                                                                                                                                 |
| `revision`            | Incremented definition label. An unchanged revision lets Initialize return without inspecting workbook columns.                                                                                                                                                                                                                                                                                       |
| `presentation`        | Shared font, size, text/header/banding colors, default frozen header count, and default banding behavior.                                                                                                                                                                                                                                                                                             |
| `tabOrder`            | Initial display order of every managed tab by logical ID, separate from dependency creation order. Applied only during initial setup.                                                                                                                                                                                                                                                                 |
| `tabDefinitions`      | Ordered list of stable logical tab IDs used to load `{tab-id}-definition.json` files and assemble the `tabs` array. The build rejects missing, duplicate, or unlisted tab definition files.                                                                                                                                                                                                           |
| `tabs`                | Assembled definitions with stable logical `id`, physical `name`, ordered `columns`, explicit minimum data-row capacity, optional presentation overrides, and optional `hiddenColumns` logical IDs. Each per-tab source file owns its Tab Layout mapping content.                                                                                                                                      |
| `columns`             | Stable logical `id`, current physical `header`, optional number format, required positive integer `widthPixels`, required `horizontalAlignment` (`left`, `center`, or `right`), and declared input versus application/formula ownership. Column order specifies initial presentation. Bootstrap derives one Tab Layout mapping row per configured column; it does not maintain a second mapping list. |
| `settings`            | Application-defined Settings rows. Each definition supplies `name`, `description`, native `valueType`, display `numberFormat` where needed, optional typed `initialValue`, and optional setting-specific validation. If `initialValue` is omitted, the Value cell is blank. `Hourly Rate` omits it.                                                                                                   |
| `seedRows`            | Explicit typed application-owned rows such as Tab Layout mappings and the approved Categories starter set; never imported transactions or account rows.                                                                                                                                                                                                                                               |
| `formulas`            | Stable operation ID, logical target, formula text, A1 or R1C1 notation, and coverage: a cell, configured seed rows, or allocated data rows.                                                                                                                                                                                                                                                           |
| `validations`         | Stable rule ID, logical target, criteria and arguments, explicit rejection/warning behavior, and optional help text. Criteria include value-list, value-range, numeric, date, checkbox, and custom-formula rules as justified by approved schemas.                                                                                                                                                    |
| `warnings`            | Stable protection ID, logical target, and description. Every protection created by bootstrap uses warning-only mode.                                                                                                                                                                                                                                                                                  |

Targets identify a tab and column by logical ID, plus row coverage. A specific seed cell also identifies its row by its application key, such as a Settings name. Fixed A1 targets are permitted only inside the fixed Tab Layout bootstrap layout. Apps Script resolves mapped fields by reading the fixed Tab Layout mapping table; spreadsheet formulas use `COLUMN_REF`. Each per-tab source file owns its IDs and physical headers, as well as its tab-scoped operations. Bootstrap creates the Tab Layout scaffold first, creates each other tab from its definition, then derives and writes that tab's mapping rows. Its own columns are fixed and it has no mapping rows for itself. During initial setup, move the managed tabs into the configured `tabOrder`. After successful initialization, preserve the user's tab order.

`hiddenColumns` lists logical column IDs to hide as an initial presentation default. Apply each configured default when its tab or column is created. For an existing column, change visibility only while its recorded hash still matches the physical state. A manual visibility change makes the hash differ and is preserved.

Literal values and formula text are distinct fields and distinct write operations. Native JSON numbers and booleans become native spreadsheet values. Dates, if an approved setting initial value requires one, need an explicit calendar-date representation and workbook-time-zone conversion; do not infer dates from arbitrary strings. The JSON defines setting metadata, only explicitly approved initial values, and the approved default Categories rows; it does not seed transaction or account records.

The JSON Schema checks the definition's structure and field types during the build. Bootstrap checks workbook-dependent conditions as needed by each operation, including target resolution and bounds where required to avoid overwriting owner data. It does not inspect the entire workbook for unrelated conflicts or verify all configured relationships. Formula dependency checks must allow the accepted absence of `COLUMN_REF`. Unknown fields or criteria are configuration errors. Incompatible rules on one target must be resolved in the definition rather than depending on write order.

The configuration must express settings as content as well as columns as structure. An omitted setting `initialValue` means the new row's `Value` starts blank; this is required for `Hourly Rate`. Type-derived validation applies only the declared value type, while any stricter setting-specific constraints must be explicit and approved.

```json
{
  "formatVersion": 1,
  "presentation": {
    "fontFamily": "Overpass",
    "fontSize": 10,
    "textColor": "#1F2937",
    "headerBackground": "#164E63",
    "headerTextColor": "#FFFFFF",
    "rowColors": ["#FFFFFF", "#F1F5F9"],
    "frozenHeaderRows": 1,
    "bandedRows": true
  },
  "tabOrder": ["categories"],
  "tabs": [
    {
      "id": "categories",
      "name": "Categories",
      "initialDataRows": 1000,
      "columns": [{ "id": "type", "header": "Type", "ownership": "input" }],
      "validations": [
        {
          "id": "category-type",
          "target": { "columnId": "type", "rows": "allocatedDataRows" },
          "criteria": "list",
          "values": ["Income", "Expense", "Transfer"],
          "allowInvalid": false
        }
      ]
    }
  ]
}
```

### Application order and formula handling

Perform setup in phases so a formula or dropdown never needs a sheet that has not been created:

1. Validate configuration. Inspect workbook state only as required by the upcoming operation; do not scan the entire workbook for unrelated conflicts.
2. Create the fixed Tab Layout scaffold first: its A:H headers, registry validation, and warning-only protections for A:G. Column H is hidden schema-hash metadata; the tab has no self-mapping.
3. Create each other managed tab from its JSON definition, including headers and content definitions. Apply only explicitly configured initial values and starter category rows; an omitted setting value remains blank.
4. For each created or additively extended tab, derive mapping rows from its logical tab and column IDs and append them to Tab Layout. Populate each row's E:G formulas from the Tab Layout formula definitions in JSON. Do not create a mapping row for Tab Layout itself.
5. Install other dependent cell formulas and range-based validation after all referenced tabs and mappings exist.
6. Apply number formats, shared presentation, frozen rows, banding, and warning-only protections to newly initialized tabs and additive elements.
7. During initial setup, reorder managed tabs according to `tabOrder`, placing unrelated tabs after them while retaining their relative order. Do not reorder tabs on completed workbooks or additive updates.
8. Treat successful write calls as completion; do not read newly created cells back merely to confirm those writes. Inspect existing schema only where needed to add tabs or columns safely. Record tab identities and hashes for newly created or safely updated columns after the required writes return successfully. If a write fails, stop and report the affected tab and operation; do not attempt automatic rollback or resumption.

The spreadsheet adapter translates declarative validation criteria into [DataValidationBuilder](https://developers.google.com/apps-script/reference/spreadsheet/data-validation-builder) operations, with explicit invalid-input behavior. Do not rely on the builder's default warning behavior. Preserve Categories' range-based dropdown for Transactions and its uniqueness rule. Bootstrap seeds only the approved default Categories rows; it never seeds sample transactions, accounts, or other user records.

Ship actual spreadsheet formula strings in JSON. The adapter installs them with the [Range formula APIs](https://developers.google.com/apps-script/reference/spreadsheet/range), batching compatible operations. Row formulas can use R1C1 notation to express the intended relative row behavior. This is a finite bootstrap representation, not a JavaScript evaluator or new formula language. Ordinary managed-tab formulas must use the approved logical-reference contract; fixed positional formulas are confined to Tab Layout's deliberate bootstrap exception.

Install registry formulas only for configured mapping rows. An all-data-row formula, if later approved for a column, must declare its coverage and blank-row behavior; an array formula must also declare its reserved spill area. Reject conflicting seeds, formulas, or existing content in a required formula/spill target. Do not fill every nominally computed column automatically: Transactions.Month and Week are stored values, and the Hours mechanism remains open.

`COLUMN_REF` is a proposed named function in the Tab Layout design. Bootstrap creates the tabs and installs their configured formulas even when this function has not been defined. Affected cells may show `#NAME?` until the user manually creates it. This accepted condition does not fail preflight or prevent recording successful installation. Installation means the formula write call returned successfully; bootstrap does not read formula cells back to confirm the write or its calculated result. Registry E:G formulas themselves need no named function.

The consulted [Spreadsheet service reference](https://developers.google.com/apps-script/reference/spreadsheet/spreadsheet) and [Sheets API spreadsheet resource](https://developers.google.com/workspace/sheets/api/reference/rest/v4/spreadsheets) do not establish a named-function creation contract. Automatic provisioning is not required for bootstrap. Preserve installed formulas so creating the named function later can resolve their dependency without rerunning initialization.

### Future issue: manual named-function setup guidance

Record a separate future issue to design a post-bootstrap dialog or wizard that explains how to create `COLUMN_REF` manually in Google Sheets. That work should consider providing the approved function definition as copyable text, explain the temporary `#NAME?` condition, and guide the user through confirming that dependent formulas calculate afterward. Its UI, interaction flow, and implementation remain undecided. No GitHub issue is created by this design, and the guidance UI is outside this bootstrap deliverable.

### Existing tabs and schema updates

Keep a small document-property record containing the spreadsheet ID, last applied definition revision, and managed tab sheet IDs. If the revision is unchanged, return `already-initialized` immediately without resolving sheet IDs, reading Tab Layout mappings, or checking for later sheet or mapping removals or renames. When the revision changes, resolve only the sheets and mappings needed for the operations in that update. Tab Layout stores one hidden schema hash in column H for each mapped column. The hash covers the physical header, width, allocated-row number formats and horizontal alignments, and hidden state. It excludes cell values and cosmetic colors/fonts.

| Observed state                                                                       | Initialize behavior                                                                                                                                                                                                                               |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No bootstrap record and a configured tab name already exists                         | Do not preflight all sheet names. When creation reaches that name, let the sheet-creation call fail; report the operation failure and leave earlier writes in place. Do not adopt the existing sheet.                                             |
| Revision is unchanged, but a recorded tab or mapping was later removed or renamed    | Return `already-initialized` without checking for the edit.                                                                                                                                                                                       |
| Revision changed and an operation needs a recorded tab that no longer exists         | Fail when resolving that tab and report the affected operation; do not recreate it implicitly.                                                                                                                                                    |
| A configured tab is missing                                                          | Create it and its initial content.                                                                                                                                                                                                                |
| A configured column has no Tab Layout mapping                                        | Treat it as unmapped and add it after the existing managed columns, then add its mapping and hash. Do not scan for or adopt an unmapped physical header; if the owner removed a mapping but left its column, setup may create a duplicate header. |
| No hash has been recorded yet                                                        | Record the current physical schema as a baseline without changing the column.                                                                                                                                                                     |
| Current column hash matches its recorded hash and configured schema differs          | Apply the configured header, width, number format, alignment, or visibility, then store the resulting hash.                                                                                                                                       |
| Current column hash differs from its recorded hash                                   | Preserve the column and its mapping. Do not replace the recorded hash with the manual state.                                                                                                                                                      |
| An operation reads a mapping it needs and that mapping is unusable for the operation | Report the operation failure. Do not perform a separate workbook-wide mapping audit.                                                                                                                                                              |
| Bootstrap record belongs to another spreadsheet or is malformed                      | Stop before writes.                                                                                                                                                                                                                               |

The revision is a cheap workbook-level check for whether to inspect schema. The per-column hash is the ownership check that decides whether a particular existing column can change. If an existing mapping has no hash yet, record its current physical schema as a baseline without changing it. Neither mechanism is a history or migration engine. Do not track full prior definitions, settings, seed rows, formula signatures, validation signatures, or warning signatures. Setting and starter rows are initialized with their new tab. Formula, validation, presentation, and warning setup applies to new tabs or new columns only. Existing data values are never cleared or rewritten.

Successful Apps Script service write calls, and an explicitly required `SpreadsheetApp.flush()`, are the completion boundary; do not read writes back merely to confirm them.

The operation is not transactional. If a write fails, stop and report the tab and operation. The owner can remove incomplete additions and rerun; automatic rollback, resume, and partial-progress tracking are out of scope.

### Presentation and initial coverage

Use **Overpass, 10 pt**, with dark slate body text, deep teal headers, and very light alternating gray rows. The palette is intentionally neutral so financial meanings remain in labels, values, and validation messages rather than relying on color alone.

| Element            | Proposed default                                                                                                                                                                                                                              |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Body font and text | Overpass, 10 pt; `#1F2937`.                                                                                                                                                                                                                   |
| Header             | Bold; background `#164E63`; text `#FFFFFF`; wrapped labels.                                                                                                                                                                                   |
| Data rows          | Alternate `#FFFFFF` and `#F1F5F9`, starting with white on row 2.                                                                                                                                                                              |
| Frozen rows        | One for all five current table/registry tabs; zero frozen columns. Future non-tabular sheets can override the default explicitly.                                                                                                             |
| Banded range       | Header and managed table columns through the currently allocated data rows, with a header color and no footer.                                                                                                                                |
| Initial capacity   | The JSON records the initial data-row count per tab: Tab Layout 500, Transactions 1,000, Categories 250, Accounts 50, Settings 50, and CSV Imports 50. These counts size tabs only when first created; they do not limit later row additions. |

Apply native row banding with `Range.applyRowBanding()` and configure its header and alternating row colors through the returned `Banding` object, using the [Apps Script row banding API](https://developers.google.com/apps-script/reference/spreadsheet/range#applyrowbandingbandingtheme-showheader-showfooter) and [Banding color methods](https://developers.google.com/apps-script/reference/spreadsheet/banding#setfirstrowcolorcolor). This applies a banded range; it does not write a background color to every other row individually. All five initial tab candidates are tables and receive striping. A future sheet can explicitly disable banding; do not infer exceptions from its name. Number formats and horizontal alignment are column properties from the approved tab definition. Settings.Value retains its per-setting native format; initialization must not force its mixed types into one number format.

Apply the font to the initial grid of a newly created tab, and table-specific header styling and banding to its managed table. Extra user columns on existing tabs are outside this operation. Initial row capacity is available input space, not prepopulated records or a limit on later row additions. Validation and input-column warning coverage include unused initial rows; registry formulas remain limited to the initial configured rows.

After initial content, formulas, number formats, and alignments are installed and flushed, set every configured column to its required `widthPixels` on tabs created during that initialization. This applies only to tabs created during the current initialization. Do not resize or set default widths on tabs that existed before the current run, including on reruns, so users retain their chosen widths. Apps Script defines column width in pixels; the sheet width is fixed in that unit and does not depend on the browser window size.

This setup does not promise perpetual coverage after arbitrary row insertion, column insertion, paste, or grid expansion. Verify normal spreadsheet inheritance during implementation. Any operation that later expands a managed table must preserve the approved formatting, validation, and warning coverage; designing that operation or adding an edit trigger is outside initial bootstrap. Completed-tab reruns do not silently become a row-extension or restyling action.

### Warning-only protection inventory

Use range protections with `setWarningOnly(true)` and descriptive messages identifying application-maintained content. Google documents that [warning-only protection](<https://developers.google.com/apps-script/reference/spreadsheet/protection#setWarningOnly(Boolean)>) permits edits after prompting; default protections must be explicitly switched to warning mode. Bootstrap does not change editor lists or impose edit restrictions.

Propose these initial warning targets, subject to approval with each tab definition:

| Target                                                                      | Purpose                                                                                                                         |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Canonical headers on each managed tab                                       | Warn before breaking mapped references or the bootstrap contract.                                                               |
| Tab Layout configured mappings and computed E:G cells                       | Warn before damaging location definitions or formulas.                                                                          |
| Settings.Setting and Settings.Description on configured setting rows        | Preserve intended names and explanatory metadata while leaving Value editable.                                                  |
| Configured formula cells and explicitly application-maintained data columns | Warn before replacing derived or system-maintained content. Derive the exact list from field ownership in the approved schemas. |

Settings.Value, Categories input fields, and other designated user inputs receive no protection warning merely because they have validation. A validation rejection or warning is a distinct rule from protection warnings. Do not warn across an entire sheet as a shortcut that includes ordinary input cells.

## Key decisions, alternatives, and tradeoffs

| Proposal                                                     | Alternative and tradeoff                                                                                                                                                         |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| JSON embedded with the bound script                          | Runtime remote configuration adds authorization, availability, and trust dependencies without an established need. Embedding requires a new artifact when definitions change.    |
| Small declarative definition and Apps Script adapter         | Scattered imperative setup duplicates definitions; a generic rules engine adds complexity. The adapter still needs explicit support for each approved criterion and target form. |
| Preserve complete tabs and reject unowned collisions         | Adopting or reconciling arbitrary existing tabs requires data-merging and ownership rules. Conflicts stop setup for owner review.                                                |
| Small document-property record plus hidden per-column hashes | The record identifies the workbook and managed tabs. Each hash protects only schema properties still matching the initializer baseline; mismatched columns are preserved.        |
| Native banding and per-tab defaults                          | Manually painting alternating cells creates more writes and less direct range management. Future grid extension still needs verification and a defined workflow.                 |
| Explicit warning-only ranges                                 | Restrictive protection would exceed the requested behavior. Warnings permit accidental changes, so readers must validate workbook structure and values.                          |

## Security, privacy, and data ownership

All configuration, code, and resulting workbook contents remain in the user's spreadsheet/script project. Bootstrap requires no centralized service, provider credential, account connection, or new GCP infrastructure. Limit spreadsheet authorization to the current document using the approach documented in [Apps Script authorization](https://developers.google.com/apps-script/guides/services/authorization#limit_scope_to_the_current_document), and verify the installed code's resulting scopes before acceptance.

Treat packaged formulas as trusted application code subject to review. Do not accept arbitrary URLs or workbook-entered formula definitions as bootstrap configuration. Separate intentional formulas from literal metadata writes and verify literal preservation: [Range.setValues](<https://developers.google.com/apps-script/reference/spreadsheet/range#setValues(Object)>) interprets strings starting with `=` as formulas. No financial examples, user earnings, or secrets belong in the shipped definition or logs.

Warning protections are editing aids. Workbook sharing remains the access boundary, and the owner retains control. Google's [protection guidance](https://support.google.com/docs/answer/1218656) states that protection is not a security measure. A bootstrap record or range description is also not a trust boundary against a workbook editor who can alter code or spreadsheet structure.

## Assumptions, unresolved questions, and approval needs

The design assumes one bound project and one workbook containing the managed tabs. The modal prevents the owner from editing through the active editor while setup runs. The font, colors, initial row counts, menu wording, and warning inventory are concrete proposals requiring human review. Automatic recovery after a failed write is out of scope; the owner can clean up affected generated artifacts manually and remove incomplete additions and rerun.

| Open dependency                               | Effect on implementation                                                                                                                                                                                                                                                                                                                                                                                     |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Hourly Rate value validation                  | Its initial Value is blank, with numeric type and currency formatting. Do not initialize a rate. Whether later input may be zero or negative remains open; do not impose a positive-only rule.                                                                                                                                                                                                               |
| Hours calculation and refresh behavior        | Do not install an Hours formula or trigger until [issue #16](https://github.com/sferguson12/common-cents/issues/16) settles the mechanism, sign, and invalid-rate behavior.                                                                                                                                                                                                                                  |
| Tab Layout formula installation               | Verify that configured E:G formulas are written for each mapping in a synthetic workbook. Do not read back new formula cells at runtime merely to confirm writes; the row convention, rename support, uniqueness constraints, protection targets, and no-self-mapping rule are defined. Bootstrap can install formulas before the user creates the named function, with temporary `#NAME?` results accepted. |
| Post-bootstrap manual named-function guidance | A separate future issue should define the dialog or wizard for manually creating `COLUMN_REF`; its design and implementation remain outside this deliverable.                                                                                                                                                                                                                                                |

A production definition with unresolved required fields fails preflight and performs no writes; it must not quietly omit rules and report complete initialization. An absent `COLUMN_REF` affects spreadsheet formulas only and does not make the definition incomplete. Approval of this proposal can approve bootstrap mechanics and presentation while leaving the complete initial workbook definition pending the listed business-rule dependencies.

## Validation considerations and authoritative references

This proposal was reviewed against issue #15, the user's menu-entry clarification, repository instructions, and the five related tab proposals. The linked Google documentation was consulted for platform claims. No application code, runtime configuration, tests, workbook experiment, or deployment was created or executed.

When implementation is authorized, use synthetic workbooks to verify:

- Opening the bound workbook only adds the menu; cancellation and authorization denial leave it unmodified.
- Invalid definitions, unresolved required setting rules, and existing-name conflicts stop before planned writes.
- Fresh initialization produces approved headers and application metadata, typed setting rows, formulas, validation, frozen rows, font, palette, banding, and warning-only protections. `Hourly Rate.Value` remains blank and its declared numeric format and type-appropriate validation are applied.
- Configured formulas are installed when `COLUMN_REF` is absent, affected cells may show `#NAME?`, and bootstrap still records successful installation. Manually creating the approved named function afterward allows those formulas to calculate without rerunning setup.
- Other formula and dropdown dependencies resolve after all tabs exist; unused rows do not create spurious errors. Locale, relative references, recalculation, and any approved spill behavior work in the supported workbook configuration.
- A completed rerun preserves user values, formula edits, layout changes permitted by the registry contract, formatting customizations, and unrelated tabs; it creates no duplicate rules or protections.
- An unchanged revision returns without reading column state. A newer revision adds missing tabs or columns; a matching schema hash permits configured schema changes, while a mismatch preserves manual changes. Rerunning is idempotent.
- A failed write stops setup and reports the affected tab and operation. Bootstrap does not automatically roll back or resume; manual cleanup followed by a fresh run is sufficient for this single-owner workbook.
- Existing workbook conflicts are reported before setup writes over user data.
- Warning targets prompt on the supported manual edit paths while intended inputs remain usable. Validation rejection, category deletion errors, and rule inheritance during ordinary row operations match the approved tab contracts.
- Configured row capacity, typography, header readability, and zebra contrast are visually usable. Test coverage on newly introduced rows before claiming automatic extension; record any unsupported behavior.
- Authorization stays within the current workbook, the bootstrap record contains no financial values, and diagnostics identify failures without logging sensitive cell contents.

Any failed platform check must be resolved or reflected in an approved design change before claiming the affected behavior works. External documentation supports the APIs; it does not approve the open business rules or prove this particular workbook configuration.
