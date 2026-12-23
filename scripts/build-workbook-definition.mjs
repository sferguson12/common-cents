import Ajv from "ajv";
import { readFile, writeFile, mkdir, readdir } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { validateReportStructure } from "./report-structure-validation.mjs";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const configDirectory = resolve(projectRoot, "src/apps-script/server/config");
const tabDefinitionsDirectory = resolve(configDirectory, "tabs");
const reportDefinitionsDirectory = resolve(configDirectory, "reports");
const schemaDirectory = resolve(projectRoot, "src/apps-script/server/schema");
const manifestPath = resolve(configDirectory, "workbook-definition.json");
const manifestSchemaPath = resolve(schemaDirectory, "workbook-manifest.schema.json");
const tabSchemaPath = resolve(schemaDirectory, "tab-definition.schema.json");
const reportSchemaPath = resolve(schemaDirectory, "report-definition.schema.json");
const definitionSchemaPath = resolve(schemaDirectory, "workbook-definition.schema.json");
const outputPath = resolve(projectRoot, "dist/apps-script/server/WorkbookDefinition.js");
const balancesLogoPath = resolve(projectRoot, "assets/images/common-cents-logo-small.png");
const defaultDefinitionSchema = JSON.parse(readFileSync(definitionSchemaPath, "utf8"));

function validateValue(value, schema, label, ajv = new Ajv({ allErrors: true, strict: true })) {
  const validate = ajv.compile(schema);
  if (validate(value)) return;

  const details = validate.errors
    ?.map((error) => `${error.instancePath || "/"} ${error.message}`)
    .join("; ");
  throw new Error(`${label} does not match its JSON Schema: ${details}`);
}

function parseJson(source, label) {
  try {
    return JSON.parse(source);
  } catch (error) {
    throw new Error(`${label} is not valid JSON`, { cause: error });
  }
}

async function readJson(path, label) {
  return parseJson(await readFile(path, "utf8"), label);
}

export function validateAndEmbedDefinition(
  source,
  schema = defaultDefinitionSchema,
  logoBase64 = "",
) {
  const definition = parseJson(source, "workbook definition");
  validateValue(definition, schema, "workbook definition");
  return `var WORKBOOK_DEFINITION_JSON = ${JSON.stringify(source)};\nvar BALANCES_LOGO_PNG_BASE64 = ${JSON.stringify(logoBase64)};\n`;
}

export function seedManifestApplicationName(settings, applicationName) {
  if (!settings.some((setting) => setting.name === "Application Name")) {
    throw new Error('The Settings definition is missing the "Application Name" setting.');
  }
  return settings.map((setting) =>
    setting.name === "Application Name" ? { ...setting, initialValue: applicationName } : setting,
  );
}

function assertTabScopedEntries(tabId, tabDefinition) {
  for (const key of ["formulas", "validations", "warnings"]) {
    for (const entry of tabDefinition[key] ?? []) {
      if (entry.target.tabId !== tabId) {
        throw new Error(
          `${tabId}-definition.json contains a ${key} target for ${entry.target.tabId}.`,
        );
      }
    }
  }
  if (tabDefinition.settings?.length && tabId !== "settings") {
    throw new Error(`${tabId}-definition.json contains Settings rows.`);
  }
}

export async function buildWorkbookDefinition() {
  const [manifest, manifestSchema, tabSchema, reportSchema, definitionSchema] = await Promise.all([
    readJson(manifestPath, "workbook manifest"),
    readJson(manifestSchemaPath, "workbook manifest schema"),
    readJson(tabSchemaPath, "tab definition schema"),
    readJson(reportSchemaPath, "report definition schema"),
    readJson(definitionSchemaPath, "assembled workbook definition schema"),
  ]);
  const ajv = new Ajv({ allErrors: true, strict: true });
  ajv.addSchema(definitionSchema, "workbook-definition.schema.json");
  validateValue(manifest, manifestSchema, "workbook manifest", ajv);
  const definitionIds = new Set(manifest.tabDefinitions);
  const assembled = {
    formatVersion: manifest.formatVersion,
    revision: manifest.revision,
    presentation: manifest.presentation,
    tabOrder: manifest.tabOrder,
    tabs: [],
    reports: [],
    settings: [],
    formulas: [],
    validations: [],
    warnings: [],
  };

  const configuredTabFiles = new Set(
    manifest.tabDefinitions.map((tabId) => `${tabId}-definition.json`),
  );
  const sourceTabFiles = (await readdir(tabDefinitionsDirectory)).filter((file) =>
    file.endsWith("-definition.json"),
  );
  const unlistedTabFiles = sourceTabFiles.filter((file) => !configuredTabFiles.has(file));
  if (unlistedTabFiles.length > 0) {
    throw new Error(`Unlisted tab definition files: ${unlistedTabFiles.join(", ")}.`);
  }

  const reportIds = new Set(manifest.reportDefinitions ?? []);
  if (
    manifest.tabOrder.length !== definitionIds.size + reportIds.size ||
    manifest.tabOrder.some((id) => !definitionIds.has(id) && !reportIds.has(id))
  ) {
    throw new Error(
      "The workbook manifest tabOrder must contain every table and report exactly once.",
    );
  }
  const configuredReportFiles = new Set([...reportIds].map((id) => `${id}-definition.json`));
  const sourceReportFiles = (await readdir(reportDefinitionsDirectory)).filter((file) =>
    file.endsWith("-definition.json"),
  );
  const unlistedReportFiles = sourceReportFiles.filter((file) => !configuredReportFiles.has(file));
  if (unlistedReportFiles.length > 0) {
    throw new Error(`Unlisted report definition files: ${unlistedReportFiles.join(", ")}.`);
  }

  for (const tabId of manifest.tabDefinitions) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(tabId)) {
      throw new Error(`Tab definition ID ${tabId} cannot be used as a source filename.`);
    }
    const tabPath = resolve(tabDefinitionsDirectory, `${tabId}-definition.json`);
    const tabDefinition = await readJson(tabPath, `${tabId}-definition.json`);
    validateValue(tabDefinition, tabSchema, `${tabId}-definition.json`, ajv);
    if (tabDefinition.tab.id !== tabId) {
      throw new Error(`${tabId}-definition.json declares tab ID ${tabDefinition.tab.id}.`);
    }
    assertTabScopedEntries(tabId, tabDefinition);

    assembled.tabs.push(tabDefinition.tab);
    for (const key of ["settings", "formulas", "validations", "warnings"]) {
      assembled[key].push(...(tabDefinition[key] ?? []));
    }
  }

  for (const reportId of manifest.reportDefinitions ?? []) {
    const path = resolve(reportDefinitionsDirectory, `${reportId}-definition.json`);
    const reportDefinition = await readJson(path, `${reportId}-definition.json`);
    validateValue(reportDefinition, reportSchema, `${reportId}-definition.json`, ajv);
    if (reportDefinition.report.id !== reportId) {
      throw new Error(
        `${reportId}-definition.json declares report ID ${reportDefinition.report.id}.`,
      );
    }
    const structureErrors = validateReportStructure(
      reportDefinition.report,
      `${reportId}-definition.json`,
    );
    if (structureErrors.length > 0) {
      throw new Error(structureErrors.join("\n"));
    }
    assembled.reports.push(reportDefinition.report);
  }

  assembled.settings = seedManifestApplicationName(assembled.settings, manifest.applicationName);
  const source = `${JSON.stringify(assembled, null, 2)}\n`;
  const logoBase64 = (await readFile(balancesLogoPath)).toString("base64");
  const artifact = validateAndEmbedDefinition(source, definitionSchema, logoBase64);
  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, artifact);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await buildWorkbookDefinition();
}
