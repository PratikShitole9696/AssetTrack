import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fixture } from "./fixture.js";
import { config } from "./config.js";
import { Allocation, Asset, Employee, Maintenance, Session } from "./models.js";
import { seed } from "./demo.js";
const origin = "http://127.0.0.1:5173";
let f,
  cookie = "",
  a,
  e,
  l,
  m;
before(async () => {
  f = await fixture(origin);
});
after(async () => await f?.close());
async function call(path, method = "GET", body, status = 200, headers = {}) {
  const response = await fetch("http://127.0.0.1:" + f.port + "/api/" + path, {
    method,
    body: typeof body === "string" ? body : JSON.stringify(body),
    headers: { cookie, origin, "Content-Type": "application/json", ...headers },
  });
  const result = await response.json();
  if (status)
    assert.equal(response.status, status, path + JSON.stringify(result));
  assert.equal(result.success, response.ok);
  if (response.ok && path === "auth/login")
    cookie = response.headers.get("set-cookie").split(";")[0];
  return status ? result.data : response.status;
}
const post = (path, body, status = 201) => call(path, "POST", body, status);
const patch = (path, data, status = 200) => call(path, "PATCH", data, status);
const get = (path) => call(path);
const asset = {
  assetTag: "a-10",
  name: "Office laptop",
  category: "Laptop",
  manufacturer: "Test",
  condition: "Good",
};
const person = {
  fullName: "Sample Person",
  employeeId: "E-20",
  email: "test@example.org",
  department: "Support",
};
const assignment = () => ({
  asset: a._id,
  employee: e._id,
  allocatedAt: "2024-01-01",
  expectedReturnDate: "2024-01-02",
});
const back = { returnedAt: "2024-02-01", returnCondition: "Fair" };
const issue = () => ({
  asset: a._id,
  startedAt: "2024-03-01",
  issueDescription: "Broken display",
});
const fix = {
  completedAt: "2024-04-01",
  resolutionNotes: "Screen replaced",
  condition: "Excellent",
};
const missing = "a".repeat(24);
test("health and protected resources", async () => {
  assert.equal((await get("health")).ready, true);
  for (const p of [
    "dashboard",
    "assets",
    "employees",
    "maintenance",
    "allocations",
    "auth/me",
  ])
    await call(p, "GET", undefined, 401);
});
test("origin, login and current user", async () => {
  await post("auth/login", { password: "incorrect" }, 401);
  await call("auth/login", "POST", {}, 403, { origin: "null" });
  await post("auth/login", { password: f.password }, 200);
  assert.equal((await get("auth/me")).name, "Administrator");
});
test("empty dashboard", async () => {
  const d = await get("dashboard");
  assert.equal(d.total, 0);
  assert.equal(d.utilization, 0);
});
test("malformed and excessive bodies, unknown routes", async () => {
  await post("assets", "{", 400);
  await post("assets", { name: "x".repeat(30000) }, 413);
  await call("unknown", "GET", undefined, 404);
});
test("reject invalid IDs, injection, query and pagination", async () => {
  for (const q of [
    "/bad",
    "?limit=101",
    "?page=0",
    "?status[$ne]=x",
    "?sort=$where",
    "?order=up",
    "?category=bad",
  ])
    await call("assets" + q, "GET", undefined, 400);
  await call("assets/" + missing, "GET", undefined, 404);
  assert.equal((await get("assets?search=%5B")).total, 0);
});
test("asset validation and duplicate identifiers", async () => {
  for (const bad of [
    { name: "" },
    { category: "Phone" },
    { condition: "New" },
    { purchaseCost: -1 },
    { purchaseDate: "2023-02-29" },
    { notes: "a".repeat(2001) },
    { name: { $gt: "" } },
    { status: "Allocated" },
  ])
    await post("assets", { ...asset, ...bad }, 400);
  a = await post("assets", { ...asset, serialNumber: "abc" });
  assert.equal(a.assetTag, "A-10");
  await post("assets", asset, 409);
  await post("assets", { ...asset, assetTag: "X", serialNumber: "ABC" }, 409);
});
test("inventory search, filters, pagination, retirement and deletion", async () => {
  const b = await post("assets", { ...asset, assetTag: "B" });
  const c = await post("assets", { ...asset, assetTag: "C" });
  assert.equal(
    (
      await get(
        "assets?category=Laptop&status=Available&condition=Good&search=abc",
      )
    ).total,
    1,
  );
  assert.equal(
    (await get("assets?page=8&limit=1&sort=assetTag&order=asc")).page,
    3,
  );
  await call("assets/" + b._id, "DELETE");
  await post("assets/" + c._id + "/retire", {}, 200);
  await post("maintenance", { ...issue(), asset: c._id }, 409);
});
test("edit with optimistic concurrency", async () => {
  const path = "assets/" + a._id;
  await patch(path, { version: 0, status: "Retired" }, 400);
  a = await patch(path, { version: 0, location: "Pune" });
  await patch(path, { version: 0, location: "Old" }, 409);
  assert.equal((await get(path)).location, "Pune");
});
test("employee validation, unique fields, search and edit", async () => {
  await post("employees", { ...person, email: "bad" }, 400);
  e = await post("employees", person);
  await post("employees", { ...person, email: "other@example.org" }, 409);
  await post(
    "employees",
    { ...person, email: person.email.toUpperCase(), employeeId: "E-21" },
    409,
  );
  assert.equal(
    (await get("employees?department=Support&status=Active&search=sample"))
      .total,
    1,
  );
  e = await patch("employees/" + e._id, {
    version: e.version,
    status: "Inactive",
  });
  await post("allocations", assignment(), 409);
  e = await patch("employees/" + e._id, {
    version: e.version,
    status: "Active",
  });
});
test("foreign keys and due dates", async () => {
  for (const key of ["asset", "employee"])
    await post("allocations", { ...assignment(), [key]: missing }, 404);
  await post(
    "allocations",
    { ...assignment(), expectedReturnDate: "2023-04-02" },
    400,
  );
});
test("rollback after forced insert failure and sanitized error", async (t) => {
  t.mock.method(Allocation, "create", async () => {
    throw Error("private detail");
  });
  const res = await fetch("http://127.0.0.1:" + f.port + "/api/allocations", {
    method: "POST",
    headers: { cookie, origin, "Content-Type": "application/json" },
    body: JSON.stringify(assignment()),
  });
  assert.equal(res.status, 500);
  assert.equal((await res.json()).message, "Unexpected server error");
  assert.equal((await Asset.findById(a._id)).status, "Available");
  assert.equal((await Employee.findById(e._id)).version, e.version);
});
test("two concurrent allocations produce one success", async () => {
  const results = await Promise.all(
    [1, 2].map(() => post("allocations", assignment(), 0)),
  );
  assert.deepEqual(results.sort(), [201, 409]);
  l = (await get("allocations?overdue=true")).items[0];
  assert.equal((await get("assets/" + a._id)).status, "Allocated");
  await post("allocations", assignment(), 409);
  await assert.rejects(
    Allocation.create({ ...assignment(), allocationCondition: "Good" }),
    { code: 11000 },
  );
});
test("dashboard counts exclude retired assets from utilization", async () => {
  const d = await get("dashboard");
  assert.deepEqual(
    [
      d.total,
      d.active,
      d.late,
      d.utilization,
      d.category.Laptop,
      d.status.Retired,
    ],
    [2, 1, 1, 100, 2, 1],
  );
});
test("active assignment blocks deactivation, deletion, retirement, maintenance", async () => {
  e = await get("employees/" + e._id);
  await patch(
    "employees/" + e._id,
    { version: e.version, status: "Inactive" },
    409,
  );
  await call("employees/" + e._id, "DELETE", undefined, 409);
  await post("assets/" + a._id + "/retire", {}, 409);
  await post("maintenance", issue(), 409);
});
test("return dates, condition, history and replay", async () => {
  const path = "allocations/" + l._id + "/return";
  await post(path, { ...back, returnedAt: "2023-01-01" }, 400);
  await post(path, { ...back, returnCondition: "Invalid" }, 400);
  await post(path, back, 200);
  await post(path, back, 409);
  const x = await get("assets/" + a._id);
  assert.deepEqual(
    [x.status, x.condition, x.allocations[0].status],
    ["Available", "Fair", "Returned"],
  );
  assert.equal((await get("dashboard")).active, 0);
  for (const p of ["employees/" + e._id, "assets/" + a._id])
    await call(p, "DELETE", undefined, 409);
});
test("maintenance eligibility and unique open index", async () => {
  await post("maintenance", { ...issue(), issueDescription: " " }, 400);
  m = await post("maintenance", issue());
  await post("maintenance", issue(), 409);
  await assert.rejects(Maintenance.create(issue()), { code: 11000 });
  await post("allocations", assignment(), 409);
  await call("assets/" + a._id, "DELETE", undefined, 409);
  assert.equal((await get("dashboard")).open.length, 1);
});
test("completion validates notes and dates, preserves history", async () => {
  const path = "maintenance/" + m._id + "/complete";
  await post(path, { ...fix, resolutionNotes: " " }, 400);
  await post(path, { ...fix, completedAt: "2024-01-01" }, 400);
  await post(path, fix, 200);
  await post(path, fix, 409);
  assert.equal(
    (await get("assets/" + a._id)).maintenance[0].status,
    "Completed",
  );
  assert.equal((await get("dashboard")).status.Available, 1);
});
test("return directly to maintenance", async () => {
  const record = await post("allocations", assignment());
  await post(
    "allocations/" + record._id + "/return",
    { ...back, issueDescription: "Damaged" },
    200,
  );
  assert.equal((await get("assets/" + a._id)).status, "Maintenance");
  assert.equal((await get("maintenance?status=Open")).total, 1);
});
test("deactivation racing assignment cannot violate employee invariant", async () => {
  const x = await post("assets", { ...asset, assetTag: "RACE" });
  const y = await get("employees/" + e._id);
  const results = await Promise.all([
    patch("employees/" + e._id, { status: "Inactive", version: y.version }, 0),
    post("allocations", { ...assignment(), asset: x._id }, 0),
  ]);
  assert.equal(results.filter((v) => v === 409).length, 1);
  if ((await Employee.findById(e._id)).status === "Inactive")
    assert.equal((await Asset.findById(x._id)).status, "Available");
});
test("seed refuses production and nonempty databases", async () => {
  await assert.rejects(seed("production"));
  await assert.rejects(seed("development"));
});
test("optional serials can be cleared and reused", async () => {
  const path = "assets/" + a._id;
  const current = await get(path);
  await patch(path, { version: current.version, serialNumber: null });
  const copy = await post("assets", {
    ...asset,
    assetTag: "replacement",
    serialNumber: "ABC",
  });
  await call("assets/" + copy._id, "DELETE");
});
test("employee without history can be removed", async () => {
  const temp = await post("employees", {
    ...person,
    employeeId: "temporary",
    email: "temp@example.org",
  });
  await call("employees/" + temp._id, "DELETE");
  await call("employees/" + temp._id, "GET", undefined, 404);
});
test("logout, expired sessions and login throttle", async () => {
  await post("auth/logout", {}, 200);
  await call("auth/me", "GET", undefined, 401);
  await post("auth/login", { password: f.password }, 200);
  await Session.updateMany({}, { expires: new Date(0) });
  await call("auth/me", "GET", undefined, 401);
  for (let i = 0; i < 7; i++)
    await post("auth/login", { password: "incorrect" }, 401);
  await post("auth/login", { password: "incorrect" }, 429);
});
test("configuration requires valid origin, port, database", () => {
  for (const env of [
    {},
    { PORT: -1 },
    { PORT: 66000 },
    { CLIENT_ORIGIN: "*" },
    { MONGODB_URI: "bad" },
  ])
    assert.throws(() =>
      config(
        env.PORT || env.CLIENT_ORIGIN || env.MONGODB_URI
          ? {
              PORT: 5000,
              CLIENT_ORIGIN: origin,
              HOST: "127.0.0.1",
              NODE_ENV: "development",
              MONGODB_URI: f.uri,
              ...env,
            }
          : env,
      ),
    );
});
test("startup handles occupied port and unreachable database", async () => {
  for (const [uri, pattern] of [
    [f.uri, /Port occupied/],
    ["mongodb://127.0.0.1:1/assettrack", /Check server/],
  ]) {
    await assert.rejects(
      promisify(execFile)(process.execPath, ["server/server.js"], {
        timeout: 15000,
        env: {
          ...process.env,
          NODE_TEST_CONTEXT: undefined,
          NODE_ENV: "development",
          HOST: "127.0.0.1",
          CLIENT_ORIGIN: origin,
          PORT: String(f.port),
          MONGODB_URI: uri,
        },
      }),
      (err) => err.code === 1 && pattern.test(err.stderr),
    );
  }
});
