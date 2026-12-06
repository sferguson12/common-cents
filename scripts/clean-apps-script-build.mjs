import { rm } from "node:fs/promises";

await rm(new URL("../dist/apps-script/", import.meta.url), { recursive: true, force: true });
