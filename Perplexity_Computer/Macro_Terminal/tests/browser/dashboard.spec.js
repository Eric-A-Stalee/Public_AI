import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import {
  formatValue,
  latestReading,
  validateSnapshot,
} from "../../src/model.js";

const published = JSON.parse(
  readFileSync(
    new URL("../../public/data/latest.json", import.meta.url),
    "utf8",
  ),
);
const dataRoute = "**/data/latest.json";
const tabNames = ["overview", "rates", "inflation", "growth", "labor", "risk"];

async function serveSnapshot(page, snapshot = published) {
  await page.route(dataRoute, (route) => route.fulfill({ json: snapshot }));
}

// Synthetic CPI levels give behavior tests a stable 7.0% October headline,
// independent of releases, revisions, or gaps in the refreshed snapshot.
function cpiSnapshot() {
  const snapshot = structuredClone(published);
  snapshot.series.CPIAUCNS = {
    id: "CPIAUCNS",
    fetchedAt: "2026-11-10T12:00:00Z",
    lastAttemptAt: "2026-11-10T12:00:00Z",
    status: "ok",
    error: null,
    observations: [
      { date: "2025-09-01", value: 100 },
      { date: "2025-10-01", value: 100 },
      { date: "2025-11-01", value: 100 },
      { date: "2026-09-01", value: 105 },
      { date: "2026-10-01", value: 107 },
    ],
  };
  return snapshot;
}

function removeAnnualComparison(snapshot) {
  snapshot.series.CPIAUCNS.observations.find(
    ({ date }) => date === "2025-10-01",
  ).value = null;
  return snapshot;
}

test("published data loads at the nested site URL and all six tabs render", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await serveSnapshot(page);
  await page.goto("./");
  await expect(page.getByTestId("refresh-snapshot")).toBeEnabled();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(
    page.locator(".screen-only .snapshot-toolbar time"),
  ).toHaveAttribute("datetime", published.generatedAt);
  // This smoke test exercises the actual refreshed data. A successfully loaded
  // snapshot may legitimately lack the exact calendar-month YoY denominator.
  // Fixed-value regressions below independently verify the numeric/null cases.
  const reading = latestReading(validateSnapshot(published), "CPIAUCNS", {
    transform: "yoy",
  });
  const card = page.locator(".screen-only").getByTestId("metric-cpi");
  await expect(card.locator(".metric-number")).toHaveText(
    formatValue(reading.value, { suffix: "%" }),
  );
  const month = reading.date
    ? new Intl.DateTimeFormat("en-US", {
        timeZone: "UTC",
        month: "short",
        year: "numeric",
      }).format(new Date(`${reading.date}T00:00:00Z`))
    : "No observation";
  await expect(card.locator(".metric-bottom")).toContainText(`OBS ${month}`);
  if (reading.value === null) {
    await expect(card.locator(".metric-warning")).toHaveText(
      reading.series?.status === "unavailable"
        ? "Source unavailable"
        : reading.date
          ? "Required comparison missing"
          : "No published observations",
    );
  }
  for (const name of tabNames) {
    await page.getByTestId(`tab-${name}`).click();
    await expect(page.locator(`.screen-only .section-${name}`)).toBeVisible();
    await expect(
      page.locator(".screen-only .recharts-surface").first(),
    ).toBeVisible();
    expect(await page.locator(".screen-only").innerText()).not.toMatch(
      /\b(?:NaN|undefined|Infinity)\b/,
    );
  }
  await page.keyboard.press("3");
  await expect(page.locator(".screen-only .section-inflation")).toBeVisible();
  expect(errors).toEqual([]);
});

test("a failed first request exposes an error and never substitutes demonstration values", async ({
  page,
}) => {
  await page.route(dataRoute, (route) =>
    route.fulfill({ status: 503, body: "Unavailable" }),
  );
  await page.goto("./");
  await expect(page.getByRole("alert")).toContainText("could not be loaded");
  for (const number of await page
    .locator(".screen-only .metric-number")
    .allTextContents())
    expect(number).toBe("—");
  await expect(page.locator(".screen-only .chart-empty").first()).toBeVisible();
});

for (const missingComparison of [false, true]) {
  test(`a malformed refresh retains the last usable dataset with ${missingComparison ? "a missing comparison" : "a numeric CPI headline"}`, async ({
    page,
  }) => {
    const snapshot = cpiSnapshot();
    if (missingComparison) removeAnnualComparison(snapshot);
    let requests = 0;
    await page.route(dataRoute, (route) =>
      route.fulfill({
        json: ++requests === 1 ? snapshot : { schemaVersion: 999, series: {} },
      }),
    );
    await page.goto("./");
    await expect(page.getByTestId("refresh-snapshot")).toBeEnabled();
    await expect(page.getByRole("alert")).toHaveCount(0);
    const card = page.locator(".screen-only").getByTestId("metric-cpi");
    const expected = missingComparison ? "—" : "7.0%";
    await expect(card.locator(".metric-number")).toHaveText(expected);
    await expect(card.locator(".metric-bottom")).toContainText("OBS Oct 2026");
    await page.getByTestId("refresh-snapshot").click();
    await expect(page.getByRole("alert")).toContainText("last usable snapshot");
    await expect(card.locator(".metric-number")).toHaveText(expected);
    await expect(card.locator(".metric-bottom")).toContainText("OBS Oct 2026");
    if (missingComparison)
      await expect(card.locator(".metric-warning")).toHaveText(
        "Required comparison missing",
      );
    expect(requests).toBe(2);
  });
}

test("a partial provider failure retains observed values with a visible status", async ({
  page,
}) => {
  const snapshot = cpiSnapshot();
  snapshot.series.CPIAUCNS.status = "error";
  snapshot.series.CPIAUCNS.error = "Source request timed out.";
  await serveSnapshot(page, snapshot);
  await page.goto("./");
  const card = page.locator(".screen-only").getByTestId("metric-cpi");
  await expect(card.locator(".metric-number")).toHaveText("7.0%");
  await expect(card.locator(".metric-bottom")).toContainText("OBS Oct 2026");
  await expect(card).toContainText("Retained data");
  await expect(page.locator(".data-status-toggle")).toContainText(
    "source errors",
  );
});

test("a missing annual CPI comparison stays unavailable at its actual month and recovers without skipping the gap", async ({
  page,
}) => {
  let snapshot = cpiSnapshot();
  await page.route(dataRoute, (route) => route.fulfill({ json: snapshot }));
  await page.goto("./");
  const card = page.locator(".screen-only").getByTestId("metric-cpi");
  await expect(card.locator(".metric-number")).toHaveText("7.0%");

  snapshot = removeAnnualComparison(structuredClone(snapshot));
  await page.getByTestId("refresh-snapshot").click();
  await expect(page.getByTestId("refresh-snapshot")).toBeEnabled();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(card.locator(".metric-number")).toHaveText("—");
  await expect(card.locator(".metric-bottom")).toContainText("OBS Oct 2026");
  await expect(card.locator(".metric-change")).toHaveText(
    "Awaiting usable observations",
  );
  await expect(card.locator(".metric-warning")).toHaveText(
    "Required comparison missing",
  );
  const printedCard = page
    .locator(".print-document .section-overview .metric-card")
    .filter({ has: page.getByText("Headline CPI", { exact: true }) });
  await expect(printedCard.locator(".metric-number")).toHaveText("—");
  await expect(printedCard.locator(".metric-bottom")).toContainText(
    "OBS Oct 2026",
  );
  await expect(printedCard.locator(".metric-warning")).toHaveText(
    "Required comparison missing",
  );

  snapshot = structuredClone(snapshot);
  snapshot.series.CPIAUCNS.observations.push({
    date: "2026-11-01",
    value: 104,
  });
  await page.getByTestId("refresh-snapshot").click();
  await expect(card.locator(".metric-number")).toHaveText("4.0%");
  await expect(card.locator(".metric-bottom")).toContainText("OBS Nov 2026");
  await expect(card.locator(".metric-change")).toHaveText(
    "Prior period unavailable",
  );
  await expect(card).not.toContainText("Required comparison missing");
});

test("a successfully loaded snapshot with no finite CPI observations does not invent a headline", async ({
  page,
}) => {
  const snapshot = cpiSnapshot();
  for (const point of snapshot.series.CPIAUCNS.observations) point.value = null;
  await serveSnapshot(page, snapshot);
  await page.goto("./");
  await expect(page.getByTestId("refresh-snapshot")).toBeEnabled();
  await expect(page.getByRole("alert")).toHaveCount(0);
  const card = page.locator(".screen-only").getByTestId("metric-cpi");
  await expect(card.locator(".metric-number")).toHaveText("—");
  await expect(card.locator(".metric-bottom")).toContainText(
    "OBS No observation",
  );
  await expect(card.locator(".metric-warning")).toHaveText(
    "No published observations",
  );
});

test("print report renders every section and charts in print media", async ({
  page,
}) => {
  await serveSnapshot(page);
  await page.addInitScript(() => {
    window.print = () => window.dispatchEvent(new Event("beforeprint"));
  });
  await page.goto("./");
  await expect(page.getByTestId("refresh-snapshot")).toBeEnabled();
  await page.getByTestId("print-all").click();
  await page.getByRole("button", { name: "Landscape", exact: true }).click();
  await expect(page.locator(".print-document .dashboard-section")).toHaveCount(
    6,
  );
  await page.emulateMedia({ media: "print" });
  for (const name of tabNames) {
    await expect(
      page.locator(`.print-document .section-${name}`),
    ).toBeVisible();
    const chart = page
      .locator(`.print-document .section-${name} .recharts-surface`)
      .first();
    await expect(chart).toBeVisible();
    expect((await chart.boundingBox()).width).toBeGreaterThan(100);
  }
  await expect(page.locator(".app-shell")).toBeHidden();
});

test("mobile layout remains within the viewport on every section", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await serveSnapshot(page);
  await page.goto("./");
  await expect(page.getByTestId("refresh-snapshot")).toBeEnabled();
  for (const name of tabNames) {
    await page.getByTestId(`tab-${name}`).click();
    await expect(page.locator(`.screen-only .section-${name}`)).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(391);
  }
});

test("native PDF printing has already drawn charts with nonzero geometry", async ({
  page,
}) => {
  await serveSnapshot(page);
  await page.goto("./");
  await expect(page.getByTestId("refresh-snapshot")).toBeEnabled();
  await page.waitForFunction(
    () =>
      document.querySelectorAll(".print-document .recharts-line-curve[d]")
        .length > 15,
  );
  await page.evaluate(() => {
    window.addEventListener(
      "beforeprint",
      () => {
        window.__printGeometry = Array.from(
          document.querySelectorAll(".print-document .recharts-surface"),
          (svg) => ({
            width: svg.getBoundingClientRect().width,
            height: svg.getBoundingClientRect().height,
          }),
        );
      },
      { once: true },
    );
  });
  await page.pdf({ printBackground: true, preferCSSPageSize: true });
  const charts = await page.evaluate(() => window.__printGeometry);
  expect(charts.length).toBeGreaterThanOrEqual(20);
  for (const chart of charts) {
    expect(chart.width).toBeGreaterThan(100);
    expect(chart.height).toBeGreaterThan(100);
  }
});
