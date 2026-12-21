import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import { execFileSync } from "node:child_process";
export function replica(instance = {}) {
  const systemBinary =
    process.env.MONGOD_PATH ||
    (process.platform === "win32"
      ? execFileSync("where.exe", ["mongod.exe"], { encoding: "utf8" })
          .split("\r")[0]
          .trim()
      : execFileSync("which", ["mongod"], { encoding: "utf8" }).trim());
  return MongoMemoryReplSet.create({
    binary: {
      systemBinary,
      version: execFileSync(systemBinary, ["--version"], {
        encoding: "utf8",
      }).match(/\d+\.\d+\.\d+/)[0],
    },
    instanceOpts: [
      {
        ...instance,
        args: [
          "--wiredTigerCacheSizeGB",
          "0.25",
          "--oplogSize",
          "50",
          "--setParameter",
          "diagnosticDataCollectionEnabled=false",
        ],
      },
    ],
    replSet: { name: "testset", count: 1, storageEngine: "wiredTiger" },
  });
}
