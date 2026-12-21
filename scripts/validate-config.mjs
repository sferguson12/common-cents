import Ajv from "ajv";
import { readdir, readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { validateReportStructure } from "./report-structure-validation.mjs";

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
