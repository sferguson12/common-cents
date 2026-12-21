import Ajv from "ajv";
import { readdir, readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const configDirectory = resolve(projectRoot, "src/apps-script/server/config");
const schemaDirectory = resolve(projectRoot, "src/apps-script/server/schema");

async function readJson(path) {
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch (error) {
    throw new Error(`${path} is not valid JSON`, { cause: error });
  }
}

async function definitionFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile() && entry.name.endsWith("-definition.json"))
    .map((entry) => resolve(directory, entry.name))
    .sort();
}

function validateReportStructure(report, path) {
  const errors = [];
  for (const sheet of [report, ...(report.internalSheets ?? [])]) {
    const label = `${path} (${sheet.id})`;
    const ids = new Set();
    const columns = Array.isArray(sheet.columns) ? sheet.columns : [];
    const presentation = sheet.presentation ?? {};
    columns.forEach((column) => {
      if (ids.has(column.id)) errors.push(`${label}: duplicate column id ${column.id}`);
      ids.add(column.id);
      if (column.header !== undefined && sheet.headerRow === undefined)
        errors.push(`${label}: column ${column.id} has a header but no headerRow`);
      if (
        (column.numberFormat !== undefined || column.horizontalAlignment !== undefined) &&
        sheet.dataRows === undefined
      )
        errors.push(`${label}: formatted column ${column.id} has no dataRows interval`);
    });
    if (sheet.headerRow !== undefined && sheet.headerRow > sheet.rows)
      errors.push(`${label}: headerRow exceeds rows`);
    if (sheet.dataRows) {
      if (sheet.dataRows.start > sheet.rows) errors.push(`${label}: dataRows.start exceeds rows`);
      if (sheet.dataRows.end !== undefined && sheet.dataRows.end > sheet.rows)
        errors.push(`${label}: dataRows.end exceeds rows`);
      if (sheet.dataRows.end !== undefined && sheet.dataRows.start > sheet.dataRows.end)
        errors.push(`${label}: dataRows.start exceeds dataRows.end`);
    }
    for (const id of sheet.hiddenColumns ?? [])
      if (!ids.has(id)) errors.push(`${label}: hidden column id ${id} is not declared`);
    for (const row of presentation.rowHeights ?? [])
      for (const number of row.rows)
        if (number > sheet.rows) errors.push(`${label}: row height row ${number} exceeds rows`);
    const ranges = [
      ...(presentation.banding ? [presentation.banding.range] : []),
      ...(presentation.rangeStyles ?? []).flatMap((style) => style.ranges),
    ];
    for (const range of ranges) {
      const rows = [...range.matchAll(/\d+/g)].map(([number]) => Number(number));
      const columns = [...range.matchAll(/[A-Z]+/g)].map(([letters]) =>
        [...letters].reduce((value, letter) => value * 26 + letter.charCodeAt(0) - 64, 0),
      );
      if (rows.some((number) => number > sheet.rows))
        errors.push(`${label}: range ${range} exceeds rows`);
      if (columns.some((number) => number > (sheet.columns?.length ?? 0)))
        errors.push(`${label}: range ${range} exceeds columns`);
    }
  }
  return errors;
}

async function main() {
  const [manifestSchema, tabSchema, reportSchema, workbookSchema] = await Promise.all([
    readJson(resolve(schemaDirectory, "workbook-manifest.schema.json")),
    readJson(resolve(schemaDirectory, "tab-definition.schema.json")),
    readJson(resolve(schemaDirectory, "report-definition.schema.json")),
    readJson(resolve(schemaDirectory, "workbook-definition.schema.json")),
  ]);
  const ajv = new Ajv({ allErrors: true, strict: true });
  ajv.addSchema(workbookSchema, "workbook-definition.schema.json");

  const [tabFiles, reportFiles] = await Promise.all([
    definitionFiles(resolve(configDirectory, "tabs")),
    definitionFiles(resolve(configDirectory, "reports")),
  ]);
  const validations = [
    {
      path: resolve(configDirectory, "workbook-definition.json"),
      validate: ajv.compile(manifestSchema),
    },
    ...tabFiles.map((path) => ({ path, validate: ajv.compile(tabSchema) })),
    ...reportFiles.map((path) => ({ path, validate: ajv.compile(reportSchema) })),
  ];
  let invalidCount = 0;

  for (const { path, validate } of validations) {
    let config;
    try {
      config = await readJson(path);
    } catch (error) {
      invalidCount += 1;
      console.error(error.message);
      continue;
    }

    if (validate(config)) continue;

    invalidCount += 1;
    console.error(`${path} does not match its JSON Schema:`);
    for (const error of validate.errors ?? []) {
      console.error(`  ${error.instancePath || "/"} ${error.message}`);
    }
  }

  for (const path of reportFiles) {
    let reportDefinition;
    try {
      reportDefinition = await readJson(path);
    } catch {
      continue;
    }
    for (const error of validateReportStructure(reportDefinition.report, path)) {
      invalidCount += 1;
      console.error(error);
    }
  }

  if (invalidCount > 0) {
    console.error(`Found ${invalidCount} invalid config JSON file(s).`);
    process.exitCode = 1;
  } else {
    console.log(`Validated ${validations.length} config JSON file(s).`);
  }
}

await main();
