import Ajv from "ajv";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const definitionPath = resolve(projectRoot, "src/apps-script/server/workbook-definition.json");
const schemaPath = resolve(projectRoot, "src/apps-script/server/workbook-definition.schema.json");
const outputPath = resolve(projectRoot, "dist/apps-script/server/WorkbookDefinition.js");
const defaultSchema = JSON.parse(readFileSync(schemaPath, "utf8"));

export function validateAndEmbedDefinition(source, schema = defaultSchema) {
  let definition;
  try {
    definition = JSON.parse(source);
  } catch (error) {
    throw new Error("workbook definition is not valid JSON", { cause: error });
  }

  const validate = new Ajv({ allErrors: true, strict: true }).compile(schema);
  if (!validate(definition)) {
    const details = validate.errors
      ?.map((error) => `${error.instancePath || "/"} ${error.message}`)
      .join("; ");
    throw new Error(`workbook definition does not match its JSON Schema: ${details}`);
  }

  return `var COMMON_CENTS_WORKBOOK_DEFINITION_JSON = ${JSON.stringify(source)};\n`;
}

export async function buildWorkbookDefinition() {
  const [source, schemaText] = await Promise.all([
    readFile(definitionPath, "utf8"),
    readFile(schemaPath, "utf8"),
  ]);
  const schema = JSON.parse(schemaText);
  const artifact = validateAndEmbedDefinition(source, schema);
  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, artifact);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await buildWorkbookDefinition();
}
