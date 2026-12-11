import { execFileSync, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repositoryRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));
const tofuPath = resolve(repositoryRoot, "infrastructure/.tools/opentofu/tofu");
const productionDirectory = resolve(repositoryRoot, "infrastructure/production");
const sourceDirectory = "src/cloud-run/private-api";

if (!existsSync(tofuPath)) {
  fail("OpenTofu is not installed. Run `npm run tools:install` first.");
}

const deployment = readOutput("source_deployment_context", "-json");
const targetOutput = readOutput("source_deployment_targets", "-json");
const target = targetOutput.api;

if (!deployment.project_id || !deployment.region) {
  fail("OpenTofu output does not contain the source deployment project and region.");
}

if (!target) fail("OpenTofu output does not contain the private API deployment target.");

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

console.log(
  `Deploying ${target.service} from ${sourceDirectory} to ${deployment.project_id}/${deployment.region}.`,
);
const result = spawnSync("gcloud", args, {
  cwd: repositoryRoot,
  stdio: "inherit",
});

if (result.error) fail(`Could not start gcloud: ${result.error.message}`);
if (result.status !== 0) process.exit(result.status ?? 1);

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
