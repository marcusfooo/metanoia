export const DAY = 86400000;
export const calendars = ["general", "us", "australia"];
// Civil days in the Singapore quick calendar, independent of the host's timezone.
// Keep UTC neighbours for users travelling outside Singapore.
export function readingQueue(now = Date.now()) {
  const singapore = now + 8 * 3600000;
  const weekday = new Date(singapore).getUTCDay();
  const keys = new Set();
  const add = (base, offset) =>
    keys.add(new Date(base + offset * DAY).toISOString().slice(0, 10));
  for (const offset of [0, 1, -1]) add(singapore, offset);
  for (const offset of [0, 1, -1]) add(now, offset);
  for (let i = 0; i < 7; i++) add(singapore, i - weekday);
  return [...keys].flatMap((date) =>
    calendars.map((calendar) => ({ date, calendar })),
  );
}
export const valid = (date) =>
  /^20\d\d-\d\d-\d\d$/.test(date) &&
  Number.isFinite(Date.parse(date)) &&
  new Date(date).toISOString().slice(0, 10) === date;
export function normalize(raw, date, calendar = "us") {
  if (
    !valid(date) ||
    !calendars.includes(calendar) ||
    raw?.date !== date ||
    raw?.calendar?.id !== calendar
  )
    throw Error("Wrong calendar or date");
  const source = raw.ordinaryForm?.readings;
  const nonempty = (s) => typeof s === "string" && s.trim().length > 0;
  if (!Array.isArray(source) || !source.length) throw Error("No readings");
  const mass = source.map(({ label, citation, text }) => {
    if (
      !nonempty(label) ||
      !nonempty(citation) ||
      !Array.isArray(text) ||
      !text.length
    )
      throw Error("Missing reading");
    const paragraphs = text.map((group) => {
      if (
        !Array.isArray(group) ||
        !group.length ||
        group.some((v) => !nonempty(v.text))
      )
        throw Error("Missing passage");
      return group.map((v) => v.text).join(" ");
    });
    return { label, citation, paragraphs };
  });
  return { date, calendar, mass };
}
export async function fromMissal(date, calendar = "us") {
  if (!valid(date) || !calendars.includes(calendar))
    throw Error("Invalid calendar or date");
  const response = await fetch(
    "https://thedailymissal.com/api/v1/day/" +
      date +
      ".json?cal=" +
      calendar +
      "&text=1",
    { signal: AbortSignal.timeout(15000), redirect: "error" },
  );
  if (!response.ok) {
    await response.body?.cancel();
    const error = Error("Missal HTTP " + response.status);
    const delay = response.headers.get("retry-after");
    error.missingDate = response.status === 404 && !delay;
    if (delay)
      error.retry = Math.max(
        0,
        Number.isFinite(Number(delay))
          ? Number(delay) * 1000
          : Date.parse(delay) - Date.now(),
      );
    throw error;
  }
  return response.json();
}
