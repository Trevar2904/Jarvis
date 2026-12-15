// Sends the Jarvis morning notification. Runs in GitHub Actions.
import webpush from "web-push";

const CSV_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vTsfOI86mgSeVYs9ZugzFT91OQDA8S1AvHH_xeytWhQ2_SKh9gejD3Zva60zWXj6hpstn8ZsXlIZl0O/pub?output=csv";
const TZ = "America/Chicago";
const force = process.env.FORCE === "true";

// GitHub runs this at 12:00 and 13:00 UTC so it lands at 7 AM Central in both
// standard and daylight time. Only the run that falls in the 7 o'clock hour sends.
const hour = Number(new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", hourCycle: "h23" }).format(new Date()));
if (!force && hour !== 7) {
  console.log(`Local hour is ${hour}; not 7 AM Central. Skipping.`);
  process.exit(0);
}

function parseCsv(text) {
  const data = {};
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^"?([^",]+)"?,(.*)$/);
    if (!m) continue;
    let v = m[2].trim();
    if (v.startsWith('"') && v.endsWith('"')) v = v.slice(1, -1).replace(/""/g, '"');
    data[m[1].trim()] = v;
  }
  return data;
}

const now = new Date();
const time = new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" }).format(now);
const day = new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "long", month: "long", day: "numeric" }).format(now);

let d = {};
try {
  const res = await fetch(CSV_URL + "&t=" + Date.now(), { redirect: "follow" });
  d = parseCsv(await res.text());
} catch (e) {
  console.error("Couldn't read the sheet:", e.message);
}

// Butler-style wording. The morning brief task writes the "jarvis" line each day.
const opener = `It's ${time}, ${day}.`;
const today = d.jarvis || (d.temp ? `Today's high and low: ${d.temp}.` : "");
const payload = {
  title: "Good morning, sir.",
  body: [
    [opener, today].filter(Boolean).join(" "),
    d.verse ? `Today's verse: ${d.verse}` : null,
  ].filter(Boolean).join("\n"),
  url: d.link || "https://claude.ai/artifact/9b4A5zkEdhxS2ATfv5LfVt",
};

webpush.setVapidDetails("mailto:Trevar2904@users.noreply.github.com", process.env.VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY);
const subscription = JSON.parse(process.env.PUSH_SUBSCRIPTION);
await webpush.sendNotification(subscription, JSON.stringify(payload), { TTL: 3600, urgency: "high" });
console.log("Sent:", payload.body);
