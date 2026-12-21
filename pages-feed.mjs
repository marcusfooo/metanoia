// This is the only data refresh run by the public Pages build. There are no
// user parameters, API keys, database connections or requests from visitors.
import { writeFileSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
import { DAY, fromMissal, normalize, readingQueue } from "./missal.mjs";

export async function fetchWeek(
  now = Date.now(),
  provider = fromMissal,
  delay = wait,
) {
  const days = [];
  for (const { date, calendar } of readingQueue(now)) {
    let raw;
    try {
      raw = await provider(date, calendar);
    } catch (error) {
      if (!error.missingDate) throw error; // Stop on a rate limit or network error.
    }
    if (raw) {
      try {
        days.push(normalize(raw, date, calendar));
      } catch {
        // Some dates (e.g. Holy Saturday) may not have ordinary Mass readings.
        console.warn("Omitting incomplete readings for", date, calendar);
      }
    }
    await delay(1200);
  }
  if (!days.some((d) => d.calendar === "general"))
    throw Error("Missing General Roman readings");
  return { expires: now + DAY, days };
}

if (import.meta.main) {
  const week = await fetchWeek();
  writeFileSync("public/readings.json", JSON.stringify(week), { flag: "wx" });
  console.log(
    "Prepared",
    week.days.length,
    "daily readings sets for the test site.",
  );
}
