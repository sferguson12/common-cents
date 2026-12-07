#!/usr/bin/env node

import { execFileSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(scriptDirectory, "..");
const ghConfigDir =
  process.env.GH_CONFIG_DIR ?? resolve(process.env.HOME ?? "", ".config/gh-common-cents");
const ghEnvironment = { ...process.env, GH_CONFIG_DIR: ghConfigDir };

function run(command, args, options = {}) {
  return execFileSync(command, args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    ...options,
  }).trim();
}

try {
  const remoteUrl = run("git", ["remote", "get-url", "origin"], { cwd: projectRoot });
  const remoteMatch = remoteUrl.match(/github\.com[:/]([^/]+)\/[^/]+(?:\.git)?$/i);
  if (!remoteMatch) {
    throw new Error("The origin remote is not a recognizable GitHub URL");
  }

  const login = run("gh", ["api", "user", "--jq", ".login"], { env: ghEnvironment });
  const expectedLogin = remoteMatch[1];
  if (login.toLowerCase() !== expectedLogin.toLowerCase()) {
    throw new Error(`Refusing GitHub MCP auth: login does not match origin owner ${expectedLogin}`);
  }

  const token = run("gh", ["auth", "token"], { env: ghEnvironment });
  if (!token) {
    throw new Error("The Common Cents GitHub CLI profile returned no token");
  }

  process.stdout.write(`${JSON.stringify({ Authorization: `Bearer ${token}` })}\n`);
} catch (error) {
  process.stderr.write(`Unable to prepare Common Cents GitHub MCP credentials: ${error.message}\n`);
  process.exitCode = 1;
}
