import dotenv from "dotenv";
import mongoose from "mongoose";
import { z } from "zod";
import "./models.js";
export function config(env) {
  const options = z
    .object({
      PORT: z.coerce.number().int().min(1).max(65535),
      HOST: z.literal("127.0.0.1"),
      MONGODB_URI: z
        .string()
        .regex(/^mongodb(\+srv)?:\/\/.+\/assettrack(\?.*)?$/),
      CLIENT_ORIGIN: z
        .url()
        .refine((x) => new URL(x).origin === x && /^https?:/.test(x)),
      NODE_ENV: z.enum(["development", "production"]),
    })
    .parse(env);
  if (
    options.NODE_ENV === "production" &&
    !options.CLIENT_ORIGIN.startsWith("https://")
  )
    throw Error("HTTPS required");
  return options;
}
export function load() {
  dotenv.config({ path: "server/.env", quiet: true });
  return config(process.env);
}
export async function connect(uri) {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  const hello = await mongoose.connection.db.admin().command({ hello: 1 });
  if (!hello.setName) throw Error("Replica set required");
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
}
export async function command(fn) {
  try {
    const options = load();
    await connect(options.MONGODB_URI);
    await fn(options);
  } catch (e) {
    console.error(
      "Setup failed. Check configuration, database, and existing records.",
      e.name,
    );
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}
