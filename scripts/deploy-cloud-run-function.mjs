import { execFileSync, spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

const repositoryRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));
const tofuPath = resolve(repositoryRoot, "infrastructure/.tools/opentofu/tofu");
const productionDirectory = resolve(repositoryRoot, "infrastructure/production");
const targetName = process.argv[2] ?? "api";
const sourceDirectories = {
  api: "private-api",
  webhook: "webhook",
  link_task: "link-task",
};
const functionDirectory = sourceDirectories[targetName];

if (!functionDirectory) fail(`Unknown Cloud Run target '${targetName}'.`);

if (!existsSync(tofuPath)) {
  fail("OpenTofu is not installed. Run `npm run tools:install` first.");
}

const deployment = readOutput("source_deployment_context", "-json");
const targetOutput = readOutput("source_deployment_targets", "-json");
const target = targetOutput[targetName];

if (!deployment.project_id || !deployment.region) {
  fail("OpenTofu output does not contain the source deployment project and region.");
}

if (!target) fail(`OpenTofu output does not contain the '${targetName}' deployment target.`);

const sourceDirectory = createDeploymentSource(functionDirectory);
const args = [
  "run",
  "deploy",
  target.service,
  "--source",
  sourceDirectory,
  "--function",
  target.function,
  "--base-image",
  "nodejs26",
  "--service-account",
  target.runtime_service_account,
  "--build-service-account",
  target.build_service_account,
  "--project",
  deployment.project_id,
  "--region",
  deployment.region,
];

try {
  console.log(
    `Deploying ${target.service} from its staged source to ${deployment.project_id}/${deployment.region}.`,
  );
  const result = spawnSync("gcloud", args, {
    cwd: repositoryRoot,
    stdio: "inherit",
  });

  if (result.error) {
    console.error(`Could not start gcloud: ${result.error.message}`);
    process.exitCode = 1;
  }
  if (result.status !== 0) process.exitCode = result.status ?? 1;
} finally {
  rmSync(sourceDirectory, { recursive: true, force: true });
}

function createDeploymentSource(functionDirectory) {
  const sourceRoot = mkdtempSync(join(tmpdir(), "common-cents-cloud-run-"));
  try {
    const cloudRunRoot = resolve(repositoryRoot, "src/cloud-run");
    const functionSource = resolve(cloudRunRoot, functionDirectory);
    const stagedFunction = join(sourceRoot, functionDirectory);
    const stagedShared = join(sourceRoot, "shared");

    mkdirSync(stagedFunction);
    mkdirSync(stagedShared);
    copyTypeScriptFiles(functionSource, stagedFunction);
    copyTypeScriptFiles(resolve(cloudRunRoot, "shared"), stagedShared);
    copyFileSync(resolve(functionSource, "package.json"), join(sourceRoot, "package.json"));
    copyFileSync(
      resolve(functionSource, "package-lock.json"),
      join(sourceRoot, "package-lock.json"),
    );
    copyFileSync(resolve(repositoryRoot, ".npmrc"), join(sourceRoot, ".npmrc"));
    writeFileSync(
      join(sourceRoot, "tsconfig.json"),
      `${JSON.stringify(
        {
          compilerOptions: {
            target: "ES2025",
            module: "NodeNext",
            moduleResolution: "NodeNext",
            rootDir: ".",
            outDir: "dist",
            strict: true,
            esModuleInterop: true,
            skipLibCheck: true,
          },
          include: [`${functionDirectory}/*.ts`, "shared/*.ts"],
          exclude: ["**/*.spec.ts"],
        },
        null,
        2,
      )}\n`,
    );

    return sourceRoot;
  } catch (error) {
    rmSync(sourceRoot, { recursive: true, force: true });
    throw error;
  }
}

function copyTypeScriptFiles(sourceDirectory, destinationDirectory) {
  for (const entry of readdirSync(sourceDirectory, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith(".ts") || entry.name.endsWith(".spec.ts")) {
      continue;
    }
    copyFileSync(join(sourceDirectory, entry.name), join(destinationDirectory, entry.name));
  }
}

function readOutput(name, format) {
  try {
    const result = execFileSync(tofuPath, ["output", format, name], {
      cwd: productionDirectory,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    return format === "-json" ? JSON.parse(result) : result.trim();
  } catch (error) {
    const diagnostic = error.stderr?.toString().trim() || error.message;
    fail(`Could not read OpenTofu output '${name}'.\n${diagnostic}`);
  }
}

function fail(message) {
  console.error(message);
  process.exit(1);
}
