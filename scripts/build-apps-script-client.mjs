import { build } from "esbuild";
import { copyFile, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { compile } from "sass";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const clientDirectory = join(projectRoot, "src", "apps-script", "client");
const dialogsDirectory = join(clientDirectory, "dialogs");
const sharedFontLinksFile = join(clientDirectory, "shared-font-links.html");
const outputDirectory = join(projectRoot, "dist", "apps-script");

if (!outputDirectory.startsWith(`${projectRoot}${sep}`)) {
  throw new Error("Build output must be inside the project.");
}

await mkdir(outputDirectory, { recursive: true });
await copyFile(join(projectRoot, "appsscript.json"), join(outputDirectory, "appsscript.json"));

function toMarkerPrefix(dialogName) {
  return dialogName
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .toUpperCase();
}

function insertAsset(html, marker, content) {
  const token = `<!-- ${marker} -->`;
  if (html.split(token).length !== 2) {
    throw new Error(`Expected exactly one ${marker} marker in dialog HTML.`);
  }
  return html.replace(token, () => content);
}

const entries = await readdir(dialogsDirectory, { withFileTypes: true });
const dialogDirectories = entries.filter((entry) => entry.isDirectory());
const outputNames = new Set();
const sharedFontLinks = await readFile(sharedFontLinksFile, "utf8");

for (const entry of dialogDirectories) {
  const dialogName = entry.name;
  const dialogDirectory = join(dialogsDirectory, dialogName);
  const htmlFile = join(dialogDirectory, `${dialogName}.html`);
  const scriptFile = join(dialogDirectory, `${dialogName}.ts`);
  const scssFile = join(dialogDirectory, `${dialogName}.scss`);
  const outputFileName = `${basename(htmlFile)}`;

  if (outputNames.has(outputFileName)) {
    throw new Error(`Multiple dialogs produce the output file ${outputFileName}.`);
  }
  outputNames.add(outputFileName);

  const template = await readFile(htmlFile, "utf8");
  const markerPrefix = toMarkerPrefix(dialogName);
  const [clientBundle, { css }] = await Promise.all([
    build({
      entryPoints: [scriptFile],
      bundle: true,
      platform: "browser",
      format: "iife",
      target: "es2020",
      write: false,
      outfile: `${dialogName}.js`,
    }),
    compile(scssFile, { loadPaths: [clientDirectory] }),
  ]);

  const script = clientBundle.outputFiles[0].text;
  if (/<\/style/i.test(css)) {
    throw new Error(`${dialogName} styles contain an HTML closing tag.`);
  }
  if (/<\/script/i.test(script)) {
    throw new Error(`${dialogName} script contains an HTML closing tag.`);
  }

  const dialogHtml = insertAsset(
    insertAsset(
      insertAsset(template, "SHARED_FONT_LINKS", sharedFontLinks.trim()),
      `${markerPrefix}_STYLES`,
      `<style>\n${css}\n</style>`,
    ),
    `${markerPrefix}_SCRIPT`,
    `<script>\n${script}\n</script>`,
  );
  await writeFile(join(outputDirectory, outputFileName), dialogHtml);
}
