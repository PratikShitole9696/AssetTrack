import { command } from "./config.js";
import { Admin } from "./models.js";
import bcrypt from "bcryptjs";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
await command(async () => {
  if (await Admin.exists({ _id: "admin" })) throw Error("Already configured");
  if (!process.stdin.isTTY) throw Error("Interactive terminal required");
  const rl = createInterface({
    input: process.stdin,
    output: new Writable({
      write(chunk, encoding, done) {
        done();
      },
    }),
    terminal: true,
  });
  try {
    console.log("New admin password (hidden, 12+ characters, max 72 bytes)");
    const password = await rl.question("");
    console.log("Confirm password");
    if (
      password.trim().length < 12 ||
      Buffer.byteLength(password) > 72 ||
      password !== (await rl.question(""))
    )
      throw Error("Invalid password");
    await Admin.create({ _id: "admin", hash: await bcrypt.hash(password, 12) });
    console.log("Administrator created");
  } finally {
    rl.close();
  }
});
