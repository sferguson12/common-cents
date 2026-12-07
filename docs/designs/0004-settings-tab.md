# Settings tab and application configuration registry

**Status:** Proposal requiring human review and approval before implementation. The user's supplied three-column schema and ownership decisions are design inputs; the proposed operational details and open decisions below require review.

**Related issue:** [#13 — Design the Settings tab](https://github.com/sferguson12/common-cents/issues/13)

## Summary and scope

Use one `Settings` sheet as the centralized registry of application-wide configuration in the user's workbook. Each application-defined setting has one row, identified by its unique name. Application code and spreadsheet formulas retrieve the corresponding typed Value by name. Users configure values; the application defines the available settings and their metadata.

This proposal describes the schema, the Settings definitions supplied to bootstrap JSON, the lookup contract, and the relationship to transaction Hours. It does not implement initialization, spreadsheet access, transaction calculations, or infrastructure. Only `Hourly Rate` has an established initial use; support for other value types does not introduce additional settings.

The approved Settings structure and each setting's definition are inputs to the `Settings` tab entry in the JSON workbook configuration described by the [spreadsheet bootstrap design](0007-spreadsheet-bootstrap.md). The JSON may define a setting's name, optional initial value, value type and format, validation, and description. User-configured values remain workbook data. `Hourly Rate` is defined without an initial value and must remain blank after bootstrap.

## Requirements and constraints

### User-supplied requirements and decisions

Issue #13 requests a reviewable design for the Settings tab, including hourly rate configuration, discovery and updates, defaults and validation, relationships to other tabs, and user editability. The user's **Common Cents — Settings Schema** supplies these decisions:

- Exactly three initial columns: `Setting`, `Value`, and `Description`.
- Setting names are unique, application-defined natural keys. There is no separate Setting ID. Custom formula data validation can enforce uniqueness, consistent with the Categories tab.
- Value cells are user-configurable and have setting-specific native formatting and data validation.
- Supported value configurations include text, numbers, currency, percentages, dates, booleans, and dropdown-constrained values. No data type or validation rule column is required.
- The application defines available settings, defaults, types, formatting, and validation, and populates settings during spreadsheet initialization.
- Users modify values rather than define new settings. Additional settings are introduced as application functionality is developed.
- Adding settings requires new rows, with no change to this schema. Code and formulas use names rather than fixed row positions.
- `Setting` and `Description` are protected with warning-only ranges; `Value` remains editable.
- New setting definitions are added during upgrades without overwriting existing configured values. Repeating the operation is idempotent.

The [transaction design](0001-transactions-tab.md) establishes that Hours uses the current hourly rate for all transactions, without historical rate storage. It leaves the calculation's sign, refresh mechanism, and unavailable-rate behavior unresolved. This proposal supplies the configuration location without deciding those calculation behaviors. The transaction and [Categories design](0003-categories-tab.md) remain proposals; references to them do not imply their complete approval.

The repository establishes Google Sheets, user ownership of data and infrastructure, TypeScript, and Apps Script with V8 for spreadsheet integration. Apps Script and Node.js remain distinct environments. This proposal selects no framework, package manager, deployment mechanism, or new service.

### Proposed operational details

The layout, case-insensitive uniqueness rule, and lookup error handling below remain proposals. The setting definitions and additive behavior described below are requirements for the bootstrap JSON and operation.

## Proposed design

### Sheet structure and canonical fields

Place the exact headers in row 1 of `Settings`, in the supplied order, with one setting per row from row 2 onward. Freeze the header row. Keep reports and totals outside the registry. Row positions carry no identity meaning; any sorting or movement must preserve the complete row, including its Value formatting and validation.

| Initial order | Column      | Meaning and proposed representation                                                                                                            |
| ------------- | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| 1             | Setting     | Application-defined lookup name, stored as literal text, such as `Hourly Rate`.                                                                |
| 2             | Value       | User-configurable native cell value. Its type, initial value (if any), display format, and validation come from the setting's JSON definition. |
| 3             | Description | Application-defined literal text explaining the setting's effect. It is protected metadata, not a lookup key or executable configuration.      |

The Settings JSON definition owns the logical IDs and displayed headers for `Setting`, `Value`, and `Description`, and supplies these columns to Tab Layout. Apps Script resolves these fields through Tab Layout's fixed mapping table; spreadsheet formulas use `COLUMN_REF`. Neither relies on fixed data-column positions or displayed headers as identifiers.

An empty row is unused space, not a setting. A row with no Setting and a populated Value or Description is malformed; it must not be assigned an implicit key. User-created rows do not define supported application settings. Readers request names from application definitions and do not execute or interpret unknown names. Reading the sheet does not delete or repair user content.

### JSON setting definitions and initialization

Define each setting in the JSON configuration with its canonical name, description, native value type, display format, and any applicable validation. An optional initial value may be specified for settings that have an approved initial value. The definition describes the setting; the sheet holds its configured value. This is a small declarative setting definition, not a new metadata sheet or a user-extensible configuration language.

During initial workbook setup, bootstrap creates one row per configured setting, writes its `Setting` name and `Description`, initializes `Value` only when an initial value is explicitly defined, and applies the configured type, formatting, and validation. For `Hourly Rate`, create the row with a blank `Value`; do not initialize a rate.

For later additive updates, bootstrap adds a configured setting that is not yet present. If the setting already exists, preserve its current `Value` and do not duplicate or overwrite the row. An empty existing value remains empty unless the user changes it. Changes to or removal of existing settings are not additive and are outside this upgrade behavior.

### Setting identity and uniqueness

Propose case-insensitive uniqueness, matching the Categories design's rule: `Hourly Rate` and `hourly rate` cannot identify separate rows. Application initialization writes the canonical spelling, and all consumers follow the same matching rule. Do not add aliases, trimming, or automatic renaming. Whitespace changes therefore remain meaningful and can cause a required key to be missing.

Represent the setting-name uniqueness rule in the bootstrap definition and reject duplicate nonempty names while permitting unused rows. The rule must compare complete literal names and exclude the header. The exact validation formula is an implementation detail; Google supports custom formula validation and rejection of invalid input through [DataValidationBuilder](https://developers.google.com/apps-script/reference/spreadsheet/data-validation-builder).

Uniqueness validation does not itself restrict names to the application's supported definitions or enforce presence of required settings. Application readers must detect duplicate matches because rules can be removed or damaged. Setting and Description cells receive warning-only protection; Value cells remain editable. No edit trigger or automated key-repair workflow is proposed.

### Value storage, formatting, and validation

Preserve native values rather than converting the entire Value column to text. The JSON's value type determines the native representation and corresponding display format. Configure data validation appropriate to the declared type when Sheets supports it; setting-specific constraints may further narrow allowed values. Apply type, format, and validation per setting row because values may have different types. Blank `Value` cells remain possible where no initial value is specified.

Google's [Range API](https://developers.google.com/apps-script/reference/spreadsheet/range) provides typed cell reads, number formats, and data validation assignment. [DataValidationBuilder](https://developers.google.com/apps-script/reference/spreadsheet/data-validation-builder) supports numeric, date, checkbox, list, and custom formula criteria. Display formatting and validation serve distinct purposes: a display format is not sufficient evidence that a value has the expected type or satisfies the application's requirements.

Reject invalid entries according to each setting's declared type and validation. Code that reads configuration must also check the expected type and allowed values; it must not rely solely on cell validation. The schema supports the listed value types without requiring sample rows for every type or inferring type from cell formatting.

### Reading and updating settings

Use the following logical flow for application access:

1. Resolve the `Setting` and `Value` ranges through the Apps Script Tab Layout adapter and identify the requested application-defined setting name.
2. Find matching Setting rows using the agreed identity rule, independently of row order.
3. Require exactly one match, read its Value as a native value, and validate it against the application definition.
4. Return the validated value to the consuming operation. Report a missing, duplicate, or invalid required setting instead of selecting the first match or inventing a value.

Keep any application cache within the current operation; do not introduce persistent caching or a synchronization service. An application change to a setting resolves the existing row by name and updates only its Value after validation. Application metadata is maintained through initialization or the future approved upgrade process.

Spreadsheet formulas use `COLUMN_REF("settings", "setting")` as the lookup range and `COLUMN_REF("settings", "value")` as the result range. Use a lookup with explicit exact matching rather than an approximate or wildcard lookup. Google documents exact matching and a missing-value result in [XLOOKUP](https://support.google.com/docs/answer/12405947). Formulas consuming required settings must also guard against duplicate matches and invalid values rather than accepting whichever matching row a lookup returns first. Concrete formula syntax and range coverage need verification during implementation.

| Change or condition                             | Proposed effect                                                                                                                                                        |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| User changes a valid Value                      | Subsequent application reads and dependent formulas use the configured value. Any refresh of stored transaction Hours follows the separately approved Hours mechanism. |
| Rows move together                              | Name-based lookup still retrieves each setting's associated value. Formatting and validation must remain associated with the setting.                                  |
| A required name is changed, cleared, or deleted | Dependent operations report the missing configuration; no automatic recreation or renaming occurs during reads.                                                        |
| Multiple rows match a required name             | Dependent reads and writes report ambiguity and do not choose a row.                                                                                                   |
| A Value is cleared or has the wrong type        | Apply the setting's approved absence and validation policy; do not assume blank means zero.                                                                            |
| User adds an unsupported name                   | It does not become a new application capability or override an application definition.                                                                                 |

### Hourly Rate and Transactions

`Hourly Rate` is the only initial setting identified by the requirements. Its Description explains that current hourly earnings are used to calculate the working hours represented by a transaction. Define its Value type as numeric with currency display formatting and type-appropriate numeric validation. Bootstrap creates the Setting and Description but leaves Value blank; no rate is initialized. Whether blank, zero, or a negative value is valid remains unresolved. The calculation and handling of unavailable or invalid rates are addressed by [issue #16](https://github.com/sferguson12/common-cents/issues/16). No currency setting, per-account rate, historical rate table, or rate snapshot is introduced.

Settings supplies the current value to the Hours calculation; the calculation and refresh behavior remain owned by the transaction design and issue #16. Accounts and Categories retain their record registries; this proposal moves none of their account or category attributes into Settings.

## Key decisions, alternatives, and tradeoffs

| User decision or proposal                               | Alternative considered                                              | Consequence                                                                                                                        |
| ------------------------------------------------------- | ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| User-supplied three-column schema and natural key       | Setting ID, type, default, or validation columns                    | Keeps the sheet small and readable. Code and formulas depend on stable application-defined names.                                  |
| User-supplied application ownership of definitions      | User-defined configuration rows and executable spreadsheet metadata | Makes expected types and behavior explicit in application code. Arbitrary new rows cannot introduce functionality.                 |
| User-supplied native per-cell formatting and validation | All values serialized as text                                       | Allows spreadsheet formulas to consume native values. Mixed types require setting-specific rules and careful row movement.         |
| Proposed case-insensitive uniqueness and guarded reads  | Case-sensitive keys or accepting the first match                    | Follows the Categories precedent and exposes ambiguity. Code and formulas must implement the same comparison semantics.            |
| Proposed explicit errors for invalid required settings  | Silent defaulting during reads                                      | Makes configuration damage visible. Consumers must handle the error, and any setting-specific fallback needs an explicit decision. |
| Additive, idempotent setting definitions                | Rebuild Settings from code during every update                      | Adds new settings while preserving every existing configured Value.                                                                |
| Warning-only protection on Setting and Description      | Leave application metadata unmarked or make it uneditable           | Warns about accidental edits while leaving the workbook owner in control and Value cells editable.                                 |

## Security, privacy, and data ownership

The registry remains in the user's workbook and adds no external service, credentials, cloud infrastructure, or provider permissions. Hourly Rate can reveal earnings information; examples and later validation should use synthetic values, and logs should avoid recording configured values unnecessarily. Credentials and tokens should not be stored as ordinary Settings values in a workbook accessible to readers.

Application writers must preserve literal text safely. The [Range API](<https://developers.google.com/apps-script/reference/spreadsheet/range#setValues(Object)>) interprets values beginning with `=` as formulas; user text must remain distinct from intentionally generated validation and lookup formulas.

Warning-only protection on Setting and Description helps prevent accidental changes to application-owned metadata but does not provide confidentiality or restrict the workbook owner. Google states that [sheet protection is not a security measure](https://support.google.com/docs/answer/1218656). Value cells remain editable; readers must validate configured values. Workbook sharing remains the access boundary.

## Assumptions, unresolved questions, and human review

This proposal assumes `Settings` resides alongside `Transactions` in the same user-owned workbook. It supplies the configuration location left unspecified by the transaction proposal; a separate workbook would require a different access and formula arrangement.

The following decisions remain open rather than being implied by this schema:

| Decision                                | What must be settled before the affected implementation                                                                                                                         |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hourly Rate value validation            | Whether blank, zero, or a negative number is valid remains unresolved. Bootstrap leaves the initial Value blank and applies only the approved numeric type validation.          |
| Changes to existing setting definitions | Additive updates preserve existing Setting names, Values, formats, and Descriptions. Any future change or removal of an existing definition needs a separately approved policy. |
| Transaction Hours behavior              | How missing or invalid rates affect Hours and how values refresh after rate changes is deferred to [issue #16](https://github.com/sferguson12/common-cents/issues/16).            |

Human review must also approve the proposed identity comparison, rejection settings, and error handling before implementation. The Setting and Description warning protections and additive update behavior are established inputs to bootstrap; they are not open choices in this design.

## Validation considerations and authoritative references

The proposal was checked against issue #13, the supplied Settings Schema, repository instructions, and the related transaction and Categories proposals. Google documentation was consulted for the linked platform claims. No workbook experiment, application implementation, or automated test was performed.

When implementation is authorized and the affected decisions are resolved, verify with a synthetic workbook that:

- The three headers and JSON definitions produce the intended setting rows, native values, descriptions, formatting, and validation, with `Hourly Rate.Value` blank after bootstrap.
- Code and formulas retrieve by name after row movement, and generated references resolve the intended columns after reordering.
- Duplicate names, including case variants, are rejected; removed validation or malformed data produces an explicit error in dependent reads rather than an arbitrary value.
- Missing names, blank values, zero, wrong types, and invalid choices follow the approved per-setting policy in both application and formula consumers.
- Value edits preserve the setting's identity and description, and row operations preserve its validation and formatting.
- Repeated bootstrap adds no duplicate settings and does not overwrite existing Values, including a user-configured Hourly Rate.
- Hourly Rate reads the numeric value rather than the currency display text; rate changes follow the separately approved Hours refresh behavior.
- Warning-only protection covers Setting and Description while allowing Value edits.
- Additive setting upgrades preserve existing configured values and add missing definitions idempotently.

The technical references support platform behavior only; they do not establish additional settings or resolve the open product decisions.
