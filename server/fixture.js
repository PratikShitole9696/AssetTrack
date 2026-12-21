import express from "express";
import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import bcrypt from "bcryptjs";
import { replica } from "./replica.js";
import { connect } from "./config.js";
import { appFor } from "./app.js";
import { Admin } from "./models.js";
export async function fixture(origin, serveBuild = false) {
  const db = await replica();
  const uri = db.getUri("assettrack");
  try {
    await connect(uri);
    const password = randomUUID();
    await Admin.create({ _id: "admin", hash: await bcrypt.hash(password, 4) });
    const app = express();
    if (serveBuild) {
      app.use(express.static("client/dist/test"));
      app.get(/^(?!\/api)/, (req, res) =>
        res.sendFile("index.html", { root: "client/dist/test" }),
      );
    }
    app.use(
      appFor({
        CLIENT_ORIGIN: origin,
        NODE_ENV: "development",
      }),
    );
    const server = app.listen(
      serveBuild ? Number(new URL(origin).port) : 0,
      "127.0.0.1",
    );
    await once(server, "listening");
    return {
      uri,
      password,
      port: server.address().port,
      async close() {
        server.close();
        await mongoose.disconnect();
        await db.stop();
      },
    };
  } catch (err) {
    await mongoose.disconnect();
    await db.stop();
    throw err;
  }
}
