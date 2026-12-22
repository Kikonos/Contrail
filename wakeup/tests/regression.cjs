// Wake Up regression suite. Drives the real app in headless Chromium with fake clocks and phone time zones.
// Usage: node tests/regression.cjs [path/to/app]   (default: the wakeup folder above this one)
// Needs Playwright with Chromium. Exit code 1 if any check fails.
// All roster data here is made up: no real names, staff numbers or rosters.
const path = require("path"), fs = require("fs"), http = require("http"), os = require("os"), { execFileSync } = require("child_process");
let pw; try { pw = require("playwright") } catch (e) { pw = require(path.join(execFileSync("npm", ["root", "-g"]).toString().trim(), "playwright")) }
const { chromium, devices } = pw;
const APP = path.resolve(process.argv[2] || path.join(__dirname, ".."));
const WIDGET = path.join(APP, "scriptable", "WakeUp.js");
let fails = 0, passes = 0;
const ok = (c, m) => { c ? passes++ : fails++; console.log((c ? "PASS " : "FAIL ") + m) };
const noComma = s => String(s).replace(/,/g, "");

// ---------- static server for the app folder
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".webmanifest": "application/manifest+json", ".png": "image/png" };
const server = http.createServer((q, r) => {
  let f = path.join(APP, decodeURIComponent(q.url.split("?")[0])); if (f.endsWith(path.sep) || q.url === "/") f = path.join(APP, "index.html");
  if (!f.startsWith(APP) || !fs.existsSync(f)) { r.writeHead(404); return r.end() }
  r.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
});

// ---------- made-up roster (as the PDF reader's text items: s=text, x/y=position)
const it = (s, x, y) => ({ s, x, y });
const NOV = [[
  it("01-11-2026 to 30-11-2026 All times are in local", 0, 900),
  it("10 Tue", 0, 800), it("06:10 139 DXB 08:30 PRG 12:45", 50, 800),          // layover PRG
  it("12 Thu", 0, 780), it("12:35 140 PRG 14:05 DXB 22:10", 50, 780),
  it("14 Sat", 0, 700), it("06:00 857 DXB 08:00 KWI 08:15", 50, 700),          // daytime turnaround
  it("09:10 858 KWI 09:45 DXB 12:30", 50, 690),
  it("16 Mon", 0, 600), it("20:10 847 DXB 22:00 DOH 22:15", 50, 600),          // short overnight layover (12h45 on ground)
  it("17 Tue", 0, 580), it("10:00 848 DOH 11:00 DXB 13:15", 50, 580),
  it("19 Thu", 0, 500), it("21:40 855 DXB 23:30 KWI 00:25", 50, 500),          // overnight turnaround
  it("20 Fri", 0, 480), it("00:40 856 KWI 01:40 DXB 04:20", 50, 480),
  it("22 Sun", 0, 400), it("02:25 510 DXB 04:21 DXB 04:40", 50, 400),          // air return, then re-departure
  it("02:25 510 DXB 06:03 DEL 10:50", 50, 390), it("09:55 511 DEL 11:34 DXB 13:20", 50, 380),
  it("25 Wed", 0, 300), it("01:20 003 DXB 02:50 LHR 06:55", 50, 300),          // zero-padded flight number
  it("27 Fri", 0, 280), it("09:00 004 LHR 10:05 DXB 20:00", 50, 280),
]];

async function phone(b, tz, iso, duties) {
  const c = await b.newContext({ ...devices["iPhone 13"], timezoneId: tz });
  const p = await c.newPage(); p.errs = []; p.on("pageerror", e => p.errs.push(e.message));
  await p.clock.install({ time: new Date(iso) });
  await p.goto(base); await p.evaluate(d => { localStorage.clear(); if (d) localStorage.setItem("egp", JSON.stringify({ duties: d })) }, duties || null);
  await p.reload(); return p;
}
// Tapping an alarm opens shortcuts:// (or scriptable://). Chromium then blocks input on that tab, so read the
// link from the request and carry on in a fresh tab (on an iPhone, the page keeps working).
async function tapLink(p, sel, scheme) {
  let url = null; p.on("request", r => { if (r.url().startsWith(scheme)) url = r.url() });
  await p.click(sel); await p.waitForTimeout(250);
  const q = await p.context().newPage(); q.errs = p.errs; q.on("pageerror", e => q.errs.push(e.message)); await q.goto(base); await p.close();
  return { url, page: q };
}
const shortcutText = u => decodeURIComponent(u.split("text=")[1]);
const card = (p, f) => p.locator(".duty").filter({ hasText: f });
async function at(p, iso) { await p.clock.setFixedTime(new Date(iso)); await p.waitForTimeout(1100); await p.evaluate(() => tick()) }
const countdown = p => p.$eval("#tm", e => e.hidden ? "(hidden)" : e.innerText.replace(/\n/g, " | "));
const colour = p => p.$eval("#tt", e => e.style.color);
const dubai = (y, m, d, h, mi) => Date.UTC(y, m, d, h, mi) - 4 * 36e5;   // Dubai wall clock -> epoch
const naive = (y, m, d, h, mi) => Date.UTC(y, m, d, h, mi);              // phone-local wall clock, as stored

let base;
(async () => {
  await new Promise(r => server.listen(0, r)); base = `http://localhost:${server.address().port}/`;
  const exe = ["/opt/pw-browsers/chromium"].find(f => fs.existsSync(f));
  const b = await chromium.launch(exe ? { executablePath: exe } : {});
  let p;

  console.log("\n== Dubai departures: bus plan (Dubai time, GMT+4)");
  p = await phone(b, "Asia/Dubai", "2026-11-01T08:00:00Z");
  const plan = await p.evaluate(e => [e.a, e.b].map(t => { const x = plan(t); return { wake: hm(x.wake), leave: hm(x.leave), bus: hm(x.dep), arr: hm(x.arr), wakeDay: dl(x.wake) } }),
    { a: dubai(2026, 10, 25, 7, 15), b: dubai(2026, 10, 25, 0, 30) });
  ok(plan[0].bus === "06:26" && plan[0].arr === "07:10" && plan[0].wake === "05:16" && plan[0].leave === "06:16", "e-gate 07:15 -> bus 06:26 (arr 07:10), wake 05:16, leave 06:16: " + JSON.stringify(plan[0]));
  ok(plan[1].bus === "23:39" && plan[1].wake === "22:29" && noComma(plan[1].wakeDay) === "Tue 24 Nov", "e-gate 00:30 -> bus 23:39 the evening before, wake 22:29 Tue 24 Nov: " + JSON.stringify(plan[1]));
  await p.evaluate(t => { localStorage.setItem("egp", JSON.stringify({ duties: [{ t, f: "EK001" }] })) }, dubai(2026, 10, 5, 12, 40)); await p.reload();
  let r = await tapLink(p, '[data-al^="a:"]', "shortcuts"); p = r.page;
  ok(shortcutText(r.url) === "10:44 AM|Wake up (e-gate 12:40)\n11:44 AM|Leave home (bus 11:54)", "Dubai alarms sent with AM/PM: " + JSON.stringify(shortcutText(r.url)));
  ok(r.url.startsWith("shortcuts://run-shortcut?name=E-Gate%20Alarm&input=text&text="), "alarms go to the \"E-Gate Alarm\" shortcut");
  await p.context().close();

  console.log("\n== Roster reader");
  p = await phone(b, "Asia/Dubai", "2026-11-01T08:00:00Z");
  const R = await p.evaluate(pages => parseRoster(pages).map(x => ({ f: x.f, s: x.s, eg: hm(x.t) + " " + dl(x.t), rf: x.ret?.rf, rs: x.ret?.rs, rd: x.ret ? ldl(x.ret.rd) + " " + lhm(x.ret.rd) : null, rr: x.ret?.rr, tn: x.ret?.tn })), NOV);
  const g = f => R.find(x => x.f === f) || {};
  ok(R.length === 6, "6 Dubai departures found (return legs and air-return duplicate not counted): " + R.map(x => x.f).join(" "));
  ok(noComma(g("EK139").eg) === "06:00 Tue 10 Nov" && g("EK139").s === "DXB-PRG", "e-gate = departure - 2h30: EK139 08:30 -> 06:00");
  ok(g("EK139").rf === "EK140" && g("EK139").rs === "PRG-DXB" && noComma(g("EK139").rd) === "Thu 12 Nov 14:05" && g("EK139").rr === "22:10" && g("EK139").tn === false, "return flight EK140 PRG-DXB Thu 12 Nov 14:05 local, lands DXB 22:10, layover");
  ok(g("EK857").tn === true, "KWI daytime turnaround (1h30 on ground) detected");
  ok(g("EK847").tn === false, "DOH short overnight layover (12h45 on ground) is NOT a turnaround");
  ok(g("EK855").tn === true, "KWI overnight turnaround (lands 00:25, leaves 01:40) detected");
  ok(g("EK510").s === "DXB-DEL" && noComma(g("EK510").eg) === "01:51 Sun 22 Nov" && g("EK510").tn === true, "air return merged into one duty: EK510 DXB-DEL, e-gate from first departure 04:21: " + JSON.stringify(g("EK510")));
  ok(g("EK003").rf === "EK004" && g("EK003").rs === "LHR-DXB", "zero-padded flight number +1: EK003 -> EK004");
  const noEnd = await p.evaluate(pages => { const q = JSON.parse(JSON.stringify(pages)); q[0][0].s = "01-11-2026 to All times are in local"; const o = parseRoster(q); return o && !o.error ? o.length : String(o && o.error) }, NOV);
  ok(noEnd === 6, "roster header without an end date still reads (fixed in v1.38): " + noEnd);
  const notLocal = await p.evaluate(pages => { const q = JSON.parse(JSON.stringify(pages)); q[0][0].s = "01-11-2026 to 30-11-2026 All times are in UTC"; return parseRoster(q).error || "accepted" }, NOV);
  ok(/isn't in local times/.test(notLocal), "roster not in local times is refused");
  // upload flow: a swapped-away flight is removed on re-upload, a manual e-gate is kept
  await p.evaluate(pages => { window.__pages = pages; window.pdfItems = async () => window.__pages }, [[...NOV[0], it("18 Wed", 0, 250), it("07:00 999 DXB 09:00 BOM 13:30", 50, 250)]]);
  await p.evaluate(t => { addDuty(t); save(); render() }, dubai(2026, 10, 21, 9, 0));
  const upload = async () => { await p.setInputFiles("#fl", { name: "r.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF") }); await p.waitForTimeout(300) };
  await upload(); const n1 = await p.evaluate(() => duties.length);
  await p.evaluate(pages => { window.__pages = pages }, NOV); await upload();
  const st = await p.textContent("#st"), left = await p.evaluate(() => duties.map(d => d.f || "manual"));
  ok(n1 === 8 && !left.includes("EK999") && left.includes("manual") && /removed 1 no longer on your roster/.test(st), "swap: EK999 removed on re-upload, manual e-gate kept: " + st);
  ok(p.errs.length === 0, "no page errors (" + p.errs.join("; ") + ")");
  await p.context().close();

  console.log("\n== Hotel pickup: day from the return flight, phone-local time (São Paulo, GMT-3)");
  const GRU = { t: dubai(2026, 11, 2, 6, 35), f: "EK261", s: "DXB-GRU", rd: naive(2026, 11, 4, 1, 30), rr: "22:35", rf: "EK262", rs: "GRU-DXB" };
  p = await phone(b, "America/Sao_Paulo", "2026-12-03T15:30:00Z", [GRU]);   // Thu 3 Dec 12:30 local
  ok(await card(p, "EK261").locator(".pk .dt").count() === 0, "no day picker when the return flight is known");
  await card(p, "EK261").locator(".pki").type("2305");
  const prev = await card(p, "EK261").locator(".pkr").textContent();
  ok(noComma(prev) === "Reads as 23:05 (11:05 PM) on Thu 3 Dec", "23:05 for a 01:30 Fri flight reads as Thu 3 Dec: " + prev);
  await card(p, "EK261").locator("[data-ps]").click();
  const pk = await p.evaluate(() => duties[0].pk);
  ok(pk === naive(2026, 11, 3, 23, 5), "pickup saved as Thu 3 Dec 23:05 (wall clock)");
  let rt = noComma((await card(p, "EK261").locator(".rt").innerText()).replace(/\n/g, " | "));
  ok(rt.includes("21:45 | wake up (Thu 3 Dec)") && rt.includes("Leave room | 22:45") && rt.includes("Hotel pickup | 23:05") && rt.includes("GMT−3") && !rt.includes("Pickup is"), "timeline: wake 21:45 (Thu 3 Dec), leave 22:45, pickup 23:05, GMT−3, no warning");
  ok(/Next wake-up \| Thu 3 Dec · 21:45 local/.test(noComma(await countdown(p))), "countdown points at tonight's 21:45: " + await countdown(p));
  r = await tapLink(p, '[data-al^="ra:"]', "shortcuts"); p = r.page;
  ok(shortcutText(r.url) === "9:45 PM|Wake up (pickup 23:05)\n10:45 PM|Leave room (pickup 23:05)", "hotel alarms sent in local time with AM/PM: " + JSON.stringify(shortcutText(r.url)));
  await p.context().close();
  // same-day pickup, refusals
  p = await phone(b, "America/Sao_Paulo", "2026-12-03T15:30:00Z", [{ ...GRU, rd: naive(2026, 11, 4, 13, 40) }]);
  await card(p, "EK261").locator(".pki").type("1030");
  ok(noComma(await card(p, "EK261").locator(".pkr").textContent()).endsWith("on Fri 4 Dec"), "10:30 for a 13:40 flight stays on the flight's day");
  await card(p, "EK261").locator(".pki").fill("12:00"); await p.evaluate(() => duties[0].rd = Date.UTC(2026, 11, 3, 14, 0));
  await card(p, "EK261").locator("[data-ps]").click();
  ok(/already passed/.test(await card(p, "EK261").locator(".pke").innerText()), "a pickup time that has passed is refused");
  await p.context().close();
  // saved pickup after departure (v1.36 bug) is repaired on load
  p = await phone(b, "America/Sao_Paulo", "2026-12-03T15:30:00Z", [{ ...GRU, pk: naive(2026, 11, 4, 23, 5) }]);
  rt = noComma(await card(p, "EK261").locator(".rt").innerText());
  ok((await p.evaluate(() => duties[0].pk)) === naive(2026, 11, 3, 23, 5) && /Pickup day corrected to Thu 3 Dec/.test(rt), "saved pickup Fri 4 Dec 23:05 (after the 01:30 flight) repaired to Thu 3 Dec, with a note");
  await p.context().close();

  console.log("\n== Hotel pickup across midnight, far from Dubai (New York, GMT-5)");
  p = await phone(b, "America/New_York", "2026-11-11T15:00:00Z",
    [{ t: dubai(2026, 10, 10, 6, 0), f: "EK201", s: "DXB-JFK", rd: naive(2026, 10, 12, 1, 40), rf: "EK202", rs: "JFK-DXB", rr: "23:00" }]);
  await card(p, "EK201").locator(".pki").type("0020"); await card(p, "EK201").locator("[data-ps]").click();
  rt = noComma((await card(p, "EK201").locator(".rt").innerText()).replace(/\n/g, " | "));
  ok(rt.includes("23:00 | wake up (Wed 11 Nov)") && rt.includes("Leave room | 00:00") && rt.includes("Hotel pickup | 00:20") && rt.includes("GMT−5"), "pickup 00:20: wake 23:00 the day before, leave 00:00");
  r = await tapLink(p, '[data-al^="ra:"]', "shortcuts"); p = r.page;
  ok(shortcutText(r.url) === "11:00 PM|Wake up (pickup 00:20)\n12:00 AM|Leave room (pickup 00:20)", "midnight alarms: 11:00 PM and 12:00 AM");
  await p.context().close();

  console.log("\n== Countdown phases, colours, visibility and clean-up (Prague, GMT+1)");
  const PRG = { t: dubai(2026, 10, 10, 6, 0), f: "EK139", s: "DXB-PRG", rd: naive(2026, 10, 12, 14, 5), rr: "22:10", rf: "EK140", rs: "PRG-DXB" };
  const KWI = { t: dubai(2026, 10, 14, 5, 30), f: "EK857", s: "DXB-KWI", rd: naive(2026, 10, 14, 9, 45), rr: "12:30", rf: "EK858", rs: "KWI-DXB", tn: true };
  p = await phone(b, "Europe/Prague", "2026-11-09T08:00:00Z", [PRG, KWI]);
  ok(await card(p, "EK139").locator(".rt").count() === 0, "layover: no return section before e-gate");
  ok(await card(p, "EK857").locator(".rt").count() === 0, "turnaround: no return section");
  ok(/Next wake-up/.test(await countdown(p)), "Dubai countdown before departure: " + await countdown(p));
  await at(p, "2026-11-10T01:59:00Z"); ok(await card(p, "EK139").locator(".rt").count() === 0, "layover: still hidden 1 min before e-gate");
  await at(p, "2026-11-10T02:00:00Z"); ok(await card(p, "EK139").locator(".rt").count() === 1, "layover: return section appears at e-gate by itself");
  ok(/Bus leaves/.test(await countdown(p)) || /Next wake-up/.test(await countdown(p)), "countdown after e-gate: " + await countdown(p));
  await at(p, "2026-11-11T19:00:00Z");
  await card(p, "EK139").locator(".pki").type("1210"); await card(p, "EK139").locator("[data-ps]").click();
  ok((await p.evaluate(() => duties.find(d => d.f === "EK139").pk)) === naive(2026, 10, 12, 12, 10), "pickup Thu 12 Nov 12:10 set");
  await at(p, "2026-11-11T19:00:00Z"); ok(/Next wake-up \| Thu 12 Nov · 10:50 local \| 14:50:00/.test(noComma(await countdown(p))) && await colour(p) === "var(--g)", "20:00 evening before: wake-up in 14:50:00, green");
  await at(p, "2026-11-12T01:00:00Z"); ok(await colour(p) === "var(--y)", "02:00: wake-up in 8h50, yellow (under 12h)");
  await at(p, "2026-11-12T06:00:00Z"); ok(await colour(p) === "var(--r)", "07:00: wake-up in 3h50, red (under 4h)");
  await at(p, "2026-11-12T10:00:00Z"); ok(/Leave room \| Thu 12 Nov · 11:50 local \| 0:50:00/.test(noComma(await countdown(p))) && await colour(p) === "var(--g)", "11:00: leave room in 0:50:00, green");
  await at(p, "2026-11-12T10:45:00Z"); ok(/Leave room/.test(await countdown(p)) && await colour(p) === "var(--r)", "11:45: leave room in 5 min, red");
  await at(p, "2026-11-12T11:00:00Z"); ok(/Hotel pickup \| Thu 12 Nov · 12:10 local \| 0:10:00/.test(noComma(await countdown(p))) && await colour(p) === "var(--r)", "12:00: hotel pickup in 0:10:00, red");
  await at(p, "2026-11-12T14:09:00Z"); ok(await card(p, "EK139").count() === 1, "card still there 2h59 after pickup");
  await at(p, "2026-11-12T14:11:00Z"); ok(await card(p, "EK139").count() === 0, "card removed 3h after pickup");
  await at(p, "2026-11-14T02:29:00Z"); ok(await card(p, "EK857").count() === 1, "turnaround card still there 59 min after e-gate");
  await at(p, "2026-11-14T02:31:00Z"); ok(await card(p, "EK857").count() === 0, "turnaround card removed 1h after e-gate");
  ok(p.errs.length === 0, "no page errors (" + p.errs.join("; ") + ")");
  await p.context().close();

  console.log("\n== Widget: what Update widget sends, and what each widget shows (Prague)");
  p = await phone(b, "Europe/Prague", "2026-11-11T19:00:00Z",
    [{ ...PRG, pk: naive(2026, 10, 12, 12, 10) }, { t: dubai(2026, 10, 16, 6, 0), f: "EK003", s: "DXB-LHR" }]);
  r = await tapLink(p, "#wg", "scriptable"); p = r.page;
  ok(r.url.startsWith("scriptable:///run/WakeUp?d="), "Update widget opens scriptable:///run/WakeUp?d=<json>");
  const payload = decodeURIComponent(r.url.split("d=")[1]), L = JSON.parse(payload);
  ok(L.some(x => x.k === "r" && x.ws === "10:50" && x.ls === "11:50" && x.bs === "12:10" && x.np === naive(2026, 10, 12, 12, 10)) && L.some(x => !x.k && x.f === "EK003" && x.ws === "03:51"), "payload has the hotel pickup (wall clock) and the next Dubai duty");
  await p.context().close();
  const pf = path.join(os.tmpdir(), "wakeup-payload-" + process.pid + ".json"); fs.writeFileSync(pf, payload);
  const W = JSON.parse(execFileSync(process.execPath, [path.join(__dirname, "widget-run.cjs"), WIDGET, pf,
    "2026-11-11T19:00:00Z", "2026-11-12T10:00:00Z", "2026-11-12T10:55:00Z", "2026-11-12T11:30:00Z"], { env: { ...process.env, TZ: "Europe/Prague" } }).toString());
  fs.unlinkSync(pf);
  const w = (iso, f) => W[iso][f];
  ok(w("2026-11-11T19:00:00Z", "accessoryCircular") === "14 hours" && /^NEXT WAKE-UP EK140 TIMER 14:50:00 Wake up 10:50 Leave room 11:50 Pickup 12:10$/.test(w("2026-11-11T19:00:00Z", "systemSmall")), "evening before: round '14 hours', small shows hotel timeline");
  ok(/^LEAVE ROOM .* TIMER 0:50:00/.test(w("2026-11-12T10:00:00Z", "systemSmall")) && w("2026-11-12T10:00:00Z", "accessoryCircular") === "50 min", "11:00, after wake-up: LEAVE ROOM 0:50:00, round '50 min'");
  ok(/^PICKUP .* TIMER 0:15:00/.test(w("2026-11-12T10:55:00Z", "systemSmall")) && w("2026-11-12T10:55:00Z", "accessoryInline").startsWith("🚐 Pickup 12:10"), "11:55, after leave room: PICKUP 0:15:00");
  ok(/^NEXT WAKE-UP .*Wake up 03:51 Leave home 04:51 Bus 05:01 E-gate 06:00$/.test(w("2026-11-12T11:30:00Z", "systemSmall")) && w("2026-11-12T11:30:00Z", "accessoryCircular") === "3 days", "after pickup: next Dubai duty, round '3 days' (rounded down)");

  console.log("\n== Offline");
  p = await phone(b, "Asia/Dubai", "2026-11-01T08:00:00Z", [{ t: dubai(2026, 10, 5, 12, 40), f: "EK001" }]);
  await p.evaluate(() => navigator.serviceWorker.ready); await p.reload(); await p.waitForTimeout(500);
  await p.context().setOffline(true); await p.reload();
  ok((await p.textContent("h1")) === "Wake Up" && await card(p, "EK001").count() === 1, "opens offline from the saved copy, with saved duties");
  await p.context().close();

  await b.close(); server.close();
  console.log(`\n${passes} passed, ${fails} failed`); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); server.close(); process.exit(1) });
