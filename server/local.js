import { createServer } from "node:net";
import { once } from "node:events";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { replica } from "./replica.js";
const probe = createServer().listen(27028, "127.0.0.1");
await once(probe, "listening");
await new Promise((resolve) => probe.close(resolve));
const dbPath = resolve(".data");
mkdirSync(dbPath, { recursive: true });
const db = await replica({ dbPath, port: 27028 });
console.log("Development replica ready", db.getUri("assettrack"));
for (const signal of ["SIGINT", "SIGTERM"])
  process.once(signal, () => db.stop({ doCleanup: false }));
