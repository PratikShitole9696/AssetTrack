import express from "express";
import helmet from "helmet";
import cors from "cors";
import { rateLimit } from "express-rate-limit";
import bcrypt from "bcryptjs";
import { createHash, randomBytes } from "node:crypto";
import mongoose from "mongoose";
import { ZodError, z } from "zod";
import { Admin, Session, collections } from "./models.js";
import * as validation from "./validation.js";
import * as flow from "./workflows.js";
import { dashboard, list, detail } from "./read.js";
const digest = (value) => createHash("sha256").update(value).digest("hex");
const limiter = (limit) =>
  rateLimit({
    windowMs: 600000,
    limit,
    handler: (_req, res) =>
      res
        .status(429)
        .json({
          success: false,
          message: "Too many requests. Try again later.",
          code: "RATE_LIMIT",
        }),
  });
const ok = (res, data, status = 200) =>
  res.status(status).json({ success: true, data });
export function appFor({ CLIENT_ORIGIN, NODE_ENV }) {
  const app = express();
  const cookie = {
    httpOnly: true,
    sameSite: "strict",
    secure: NODE_ENV === "production",
    path: "/api",
  };
  app.use(
    helmet(),
    cors({ origin: CLIENT_ORIGIN, credentials: true }),
    limiter(1200),
    express.json({ limit: "24kb" }),
  );
  app.get("/api/health", (req, res) =>
    ok(res, { online: true, ready: mongoose.connection.readyState === 1 }),
  );
  app.use((req, res, next) => {
    if (
      !["GET", "HEAD"].includes(req.method) &&
      req.get("origin") !== CLIENT_ORIGIN
    )
      flow.fail("Untrusted origin", 403, "ORIGIN");
    if (
      !/^\/api\/(assets|employees|allocations|maintenance)\/?$/i.test(
        req.path,
      ) ||
      req.method !== "GET"
    )
      z.strictObject({}).parse(req.query);
    next();
  });
  app.post("/api/auth/login", limiter(10), async (req, res) => {
    const { password } = validation.login.parse(req.body);
    const account = await Admin.findById("admin");
    if (!account || !(await bcrypt.compare(password, account.hash)))
      flow.fail("Invalid administrator password", 401, "UNAUTHORIZED");
    const token = randomBytes(32).toString("hex"),
      maxAge = 8 * 3600000;
    await Session.create({
      _id: digest(token),
      expires: new Date(Date.now() + maxAge),
    });
    res.cookie("sid", token, { ...cookie, maxAge });
    ok(res, { name: "Administrator" });
  });
  app.use("/api", async (req, res, next) => {
    const token = req.headers.cookie?.match(
      /(?:^|;\s*)sid=([a-f0-9]{64})(?:;|$)/,
    )?.[1];
    if (
      !token ||
      !(await Session.exists({
        _id: digest(token),
        expires: { $gt: new Date() },
      }))
    )
      flow.fail("Sign in to continue", 401, "UNAUTHORIZED");
    req.sessionId = digest(token);
    next();
  });
  app.get("/api/auth/me", (req, res) => ok(res, { name: "Administrator" }));
  app.post("/api/auth/logout", async (req, res) => {
    z.strictObject({}).parse(req.body ?? {});
    await Session.deleteOne({ _id: req.sessionId });
    res.clearCookie("sid", cookie);
    ok(res, { signedOut: true });
  });
  app.get("/api/dashboard", async (req, res) => ok(res, await dashboard()));
  app.param("id", (req, res, next, value) => {
    validation.id.parse(value);
    next();
  });
  for (const [key, Model] of Object.entries(collections)) {
    const path = "/api/" + key;
    app.get(path, async (req, res) =>
      ok(res, await list(key, validation.query(key).parse(req.query))),
    );
    app.get(path + "/:id", async (req, res) =>
      ok(res, await detail(key, req.params.id)),
    );
    app.post(path, async (req, res) => {
      const data = validation.create[key].parse(req.body);
      const create = { allocations: flow.allocate, maintenance: flow.start }[
        key
      ];
      ok(
        res,
        await (create
          ? create(data)
          : Model.create(
              Object.fromEntries(
                Object.entries(data).filter(([, v]) => v != null),
              ),
            )),
        201,
      );
    });
    if (["assets", "employees"].includes(key)) {
      app.patch(path + "/:id", async (req, res) =>
        ok(
          res,
          await flow.edit(
            Model,
            req.params.id,
            validation.patch(key).parse(req.body),
          ),
        ),
      );
      app.delete(path + "/:id", async (req, res) => {
        z.strictObject({}).parse(req.body ?? {});
        ok(res, await flow.remove(Model, req.params.id));
      });
    }
  }
  for (const [key, action, fn] of [
    ["assets", "retire", flow.retire],
    ["maintenance", "complete", flow.complete],
    ["allocations", "return", flow.receive],
  ]) {
    app.post("/api/" + key + "/:id/" + action, async (req, res) =>
      ok(
        res,
        await fn(
          req.params.id,
          validation.actions[action].parse(req.body ?? {}),
        ),
      ),
    );
  }
  app.use(() => flow.fail("Route not found", 404, "NOT_FOUND"));
  app.use(errors);
  return app;
}
function errors(err, req, res, next) {
  if (res.headersSent) return next(err);
  const send = (status, code, message, fields) =>
    res.status(status).json({ success: false, message, code, fields });
  if (err.public) return send(err.status, err.code, err.message);
  if (err instanceof ZodError)
    return send(
      400,
      "VALIDATION",
      "Check the submitted fields",
      Object.fromEntries(
        err.issues.map((i) => [i.path[0] || "form", i.message]),
      ),
    );
  if (err.code === 11000) {
    const field = Object.keys(err.keyPattern || {})[0] || "form";
    return send(409, "DUPLICATE", field + " already exists", {
      [field]: "Already in use",
    });
  }
  if (err.name === "VersionError" || err.code === 112)
    return send(409, "CONFLICT", "Record changed. Refresh and retry.");
  if (err.status >= 400 && err.status < 500)
    return send(err.status, "INVALID_BODY", "Invalid or oversized request");
  console.error("Request failed", err.name);
  send(500, "INTERNAL", "Unexpected server error");
}
