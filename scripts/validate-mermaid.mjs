import { readdir, readFile } from "node:fs/promises";
import { relative, resolve } from "node:path";
import mermaid from "mermaid";

const docsPath = resolve("docs");
const markdownPattern = /^```mermaid[ \t]*\r?\n([\s\S]*?)^```[ \t]*$/gim;

async function findMarkdownFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map(async (entry) => {
      const path = resolve(directory, entry.name);
      if (entry.isDirectory()) return findMarkdownFiles(path);
      if (entry.isFile() && entry.name.toLowerCase().endsWith(".md")) return [path];
      return [];
    }),
  );

  return nested.flat();
}

const markdownFiles = (await findMarkdownFiles(docsPath)).sort();
let diagramCount = 0;
let invalidCount = 0;

for (const markdownPath of markdownFiles) {
  const markdown = await readFile(markdownPath, "utf8");
  const diagrams = [...markdown.matchAll(markdownPattern)];

  for (const [index, diagram] of diagrams.entries()) {
    diagramCount += 1;
    try {
      await mermaid.parse(diagram[1]);
    } catch (error) {
      invalidCount += 1;
      console.error(
        `Invalid Mermaid diagram ${index + 1} in ${relative(resolve("."), markdownPath)}`,
      );
      console.error(error instanceof Error ? error.message : String(error));
    }
  }
}

if (invalidCount > 0) {
  console.error(`Found ${invalidCount} invalid Mermaid diagram(s).`);
  process.exitCode = 1;
} else {
  console.log(
    `Validated ${diagramCount} Mermaid diagram(s) across ${markdownFiles.length} Markdown file(s).`,
  );
}
