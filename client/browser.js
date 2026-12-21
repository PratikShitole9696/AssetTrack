import { chromium } from "playwright";
import { execFileSync } from "node:child_process";

import assert from "node:assert/strict";
import { fixture } from "../server/fixture.js";
import { seed } from "../server/demo.js";
import { Asset } from "../server/models.js";
const origin = "http://127.0.0.1:5189";
if (!process.env.TEST_DEV)
  execFileSync(
    process.execPath,
    [
      "node_modules/vite/bin/vite.js",
      "build",
      "client",
      "--outDir",
      "dist/test",
    ],
    {
      env: {
        ...process.env,
        RAYON_NUM_THREADS: "2",
        VITE_API_URL: "/api",
      },
    },
  );
const f = await fixture(origin, !process.env.TEST_DEV);
let vite, browser, page;
try {
  await seed("development");
  if (process.env.TEST_DEV) {
    const { createServer } = await import("vite");
    vite = await createServer({
      root: "client",
      server: { port: 5189 },
      define: {
        "import.meta.env.VITE_API_URL": JSON.stringify(
          "http://127.0.0.1:" + f.port + "/api",
        ),
      },
    });
    await vite.listen();
  }
  browser = await chromium.launch({
    channel:
      process.env.BROWSER_CHANNEL ||
      (process.env.PLAYWRIGHT_BROWSERS_PATH ? undefined : "chrome"),
    args: [
      "--disable-gpu",
      "--disable-extensions",
      "--renderer-process-limit=1",
      "--disable-background-networking",
    ],
  });
  page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.setDefaultTimeout(7000);
  const errors = [];
  page.on("crash", () => console.error("Renderer crashed"));
  page.on("pageerror", (e) => {
    console.log(e.message);
    errors.push(e.message);
  });
  page.on("console", (msg) => {
    if (msg.type() === "error" && !/401|409|ERR_FAILED/.test(msg.text()))
      errors.push(msg.location().url + " " + msg.text());
  });
  page.on("response", (r) => {
    if (r.status() >= 400 && ![401, 409].includes(r.status()))
      errors.push(r.url());
  });
  page.on("requestfailed", (r) => {
    if (!/ERR_ABORTED|ERR_FAILED/.test(r.failure().errorText))
      errors.push(r.url());
  });
  const button = (name) =>
    page.getByRole("button", { name, exact: true }).first().click();
  const see = (text) => page.getByText(text, { exact: true }).first().waitFor();
  const goto = async (path, marker) => {
    if (page.url() === "about:blank") await page.goto(origin + path);
    else
      await page.evaluate((path) => {
        history.pushState({}, "", path);
        window.dispatchEvent(new PopStateEvent("popstate"));
      }, path);
    await see(marker);
  };
  const field = (name) => page.locator('[name="' + name + '"]');
  const fill = async (data) => {
    for (const [k, v] of Object.entries(data)) await field(k).fill(v);
  };
  const save = async () => {
    await page.locator("dialog footer button").last().click();
    await page.locator("dialog").waitFor({ state: "hidden" });
  };
  const shot = async (name) => {
    if (!process.env.CAPTURE) return;
    await page.evaluate(() => document.fonts.ready);
    await page.mouse.move(1, 1);
    await page.screenshot({
      path: "docs/screenshots/" + name + ".png",
      fullPage: name !== "add-asset",
      animations: "disabled",
    });
    console.log(name);
  };
  await goto("/", "Sign in");
  await shot("login");
  await fill({ password: f.password });
  await button("Sign in");
  await see("24");
  await page.locator(".recharts-surface").first().waitFor();
  await shot("dashboard");
  const routes = [
    ["/", "24", "dashboard"],
    ["/assets", "24 records", "asset-inventory"],
    ["/employees", "10 records", "employees"],
    ["/allocations", "12 records", "allocations"],
    ["/maintenance", "4 records", "maintenance"],
  ];
  for (const width of [1440, 1024, 768, 390, 360]) {
    await page.setViewportSize({ width, height: width === 1440 ? 1000 : 844 });
    for (const [path, marker, name] of routes) {
      await goto(path, marker);
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        path + width,
      );
      if (width === 1440 && path !== "/") await shot(name);
      if (width === 390 && path === "/") await shot("mobile-view");
      if (path === "/assets") {
        await button("Add asset");
        assert(
          await page
            .locator("dialog")
            .evaluate(
              (el) =>
                el.scrollWidth <= el.clientWidth &&
                el.offsetHeight <= innerHeight,
            ),
        );
        if (width === 1440) await shot("add-asset");
        await button("Cancel");
      }
    }
    console.log("Layout", width);
  }
  await button("Menu");
  await page.getByRole("link", { name: "Asset inventory" }).click();
  await see("24 records");
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByLabel("Search", { exact: true }).fill("DEMO-1001");
  await see("1 records");
  await page.getByRole("link", { name: "View", exact: true }).first().click();
  await see("Allocation history");
  await shot("asset-details");
  await goto("/assets", "24 records");
  await button("Add asset");
  await page.locator("dialog footer button").last().click();
  assert((await page.locator("dialog input:invalid").count()) > 0);
  await fill({
    name: "Test workstation",
    assetTag: "QA-777",
    manufacturer: "Sample",
  });
  await field("category").selectOption("Desktop");
  await field("condition").selectOption("Good");
  let creates = 0;
  page.on("request", (r) => {
    if (r.method() === "POST" && r.url().endsWith("/assets")) creates++;
  });
  await page.locator("dialog footer button").last().dblclick();
  await see("25 records");
  assert.equal(creates, 1);
  await goto("/employees", "10 records");
  await button("Add employee");
  await fill({
    employeeId: "QA-EMP",
    fullName: "Test User",
    email: "qa@example.org",
    department: "Testing",
  });
  await save();
  await see("11 records");
  await goto("/allocations", "12 records");
  await button("Allocate asset");
  for (const [name, token] of [
    ["asset", "QA-777"],
    ["employee", "QA-EMP"],
  ]) {
    const opt = field(name).locator("option").filter({ hasText: token });
    await field(name).selectOption(await opt.getAttribute("value"));
  }
  await save();
  await see("13 records");
  await goto("/", "25");
  assert.equal(await page.locator(".cards strong").nth(2).innerText(), "12");
  await goto("/assets", "25 records");
  await page.getByLabel("Search", { exact: true }).fill("QA-777");
  await page.getByLabel("Category", { exact: true }).selectOption("Desktop");
  await see("1 records");
  await page.getByRole("link", { name: "View", exact: true }).first().click();
  await see("Allocation history");
  await page
    .getByRole("link", { name: /Test User.*Testing/ })
    .first()
    .waitFor();
  await button("Return");
  await field("returnCondition").selectOption("Fair");
  await save();
  await see("Returned");
  await button("Start maintenance");
  await fill({ issueDescription: "Display fault" });
  await save();
  await see("Open");
  await button("Complete");
  await fill({ resolutionNotes: "Replaced panel" });
  await save();
  await see("Completed");
  await button("Delete");
  await page.locator("dialog footer button").last().click();
  await page.getByText(/History must be preserved/).waitFor();
  await button("Cancel");
  await button("Edit");
  await Asset.updateOne({ assetTag: "QA-777" }, { $inc: { version: 1 } });
  await fill({ location: "Stale" });
  await page.locator("dialog footer button").last().click();
  await page.getByText(/Record changed/).waitFor();
  await button("Cancel");
  await button("Refresh");
  await see("Record details");
  await button("Edit");
  await fill({ location: "Lab 27" });
  await save();
  await page.reload();
  await see("Lab 27");
  await page.route("**/api/dashboard", (route) => route.abort());
  await goto("/", "Retry");
  await page.unroute("**/api/dashboard");
  await button("Retry");
  await see("25");
  await button("Sign out");
  await see("Sign in");
  assert.deepEqual(errors, []);
  console.log("Browser workflow passed");
} catch (err) {
  if (page && !page.isClosed())
    console.error(
      (
        await page
          .locator("body")
          .innerText()
          .catch(() => " ")
      ).slice(-700),
    );
  throw err;
} finally {
  await browser?.close();
  await vite?.close();
  await f.close();
}
