#!/usr/bin/env node
/** Fetch seven years of observations and atomically update the public snapshot. */
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import {
  atomicWriteJson,
  collectSnapshot,
  readSnapshot,
  refreshHealth,
} from "./data-lib.mjs";

const configPath = fileURLToPath(
  new URL("../config/series.json", import.meta.url),
);
const outputPath = fileURLToPath(
  new URL("../public/data/latest.json", import.meta.url),
);

try {
  const config = JSON.parse(await readFile(configPath, "utf8"));
  const previous = await readSnapshot(outputPath);
  const snapshot = await collectSnapshot(config, previous, {
    apiKey: process.env.FRED_API_KEY?.trim() || "",
    onResult: (series) =>
      console.log(
        `${series.id}: ${series.status}${series.error ? ` — ${series.error}` : ` (${series.observations.length} observations)`}`,
      ),
  });
  const health = refreshHealth(config, snapshot);
  const mode = process.env.FRED_API_KEY?.trim() ? "API" : "public CSV";
  const summary = `[${mode}] ${health.summary}`;
  if (!health.publish) {
    throw new Error(
      `${summary} Publication requires a successful refresh and a majority of enabled FRED series. Snapshot unchanged.`,
    );
  }
  await atomicWriteJson(outputPath, snapshot);
  if (health.failed) {
    console.warn(
      `::warning::${summary} Check retained series and retrieval dates.`,
    );
  } else console.log(summary);
} catch (error) {
  console.error(`Data refresh stopped: ${error.message}`);
  process.exitCode = 1;
}
