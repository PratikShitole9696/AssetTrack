import mongoose from "mongoose";
import { once } from "node:events";
import { load, connect } from "./config.js";
import { appFor } from "./app.js";
let vite, server;
try {
  const options = load();
  await connect(options.MONGODB_URI);
  server = appFor(options).listen(options.PORT, options.HOST);
  await once(server, "listening");
  if (process.argv.includes("--dev")) {
    if (options.NODE_ENV !== "development")
      throw Error("Development mode required");
    process.env.RAYON_NUM_THREADS ??= "2";
    const { createServer } = await import("vite");
    vite = await createServer({ root: "client" });
    await vite.listen();
    vite.printUrls();
  }
  console.log("AssetTrack API ready on port", options.PORT);
  for (const signal of ["SIGINT", "SIGTERM"])
    process.once(signal, async () => {
      await vite?.close();
      server.close(() => mongoose.disconnect());
    });
} catch (e) {
  await vite?.close();
  if (server?.listening) server.close();
  console.error(
    e.code === "EADDRINUSE"
      ? "Port occupied"
      : "Check server/.env and MongoDB replica set",
    e.name,
  );
  await mongoose.disconnect();
  process.exitCode = 1;
}
