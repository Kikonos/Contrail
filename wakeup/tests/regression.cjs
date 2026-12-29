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

async function phone(b, tz, iso, duties) {
  const c = await b.newContext({ ...devices["iPhone 13"], timezoneId: tz });
  const p = await c.newPage(); p.errs = []; p.on("pageerror", e => p.errs.push(e.message));
  await p.clock.install({ time: new Date(iso) });
  await p.goto(base); await p.evaluate(d => { localStorage.clear(); if (d) localStorage.setItem("wkduties", JSON.stringify(d)) }, duties || null);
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
const countdown = p => p.$eval("#tm", e => !e.getClientRects().length ? "(hidden)" : e.innerText.replace(/\n/g, " | "));
const colour = p => p.$eval("#tt", e => e.style.color);
const lis = (y, m, d, h, mi) => Date.UTC(y, m, d, h, mi);                // Lisbon in winter is UTC
const naive = (y, m, d, h, mi) => Date.UTC(y, m, d, h, mi);              // phone-local wall clock, as stored

let base;
(async () => {
  await new Promise(r => server.listen(0, r)); base = `http://localhost:${server.address().port}/`;
  const exe = ["/opt/pw-browsers/chromium"].find(f => fs.existsSync(f));
  const b = await chromium.launch(exe ? { executablePath: exe } : {});

  const PRG = { t: lis(2026, 10, 10, 2, 0), f: "EK139", s: "LIS-PRG", rd: naive(2026, 10, 12, 14, 5), rr: "22:10", rf: "EK140", rs: "PRG-LIS" };
  const KWI = { t: lis(2026, 10, 14, 1, 30), f: "EK857", s: "LIS-FNC", rd: naive(2026, 10, 14, 9, 45), rr: "12:30", rf: "EK858", rs: "FNC-LIS", tn: true };
  // the sections run side by side, each in its own browser context
  const S = [];
  S.push((async () => { let p, r;
  console.log("\n== Reports: terminal 30 min before, 1h ride, 10 min down, 1h to get ready, in the device's own time");
  p = await phone(b, "Europe/Lisbon", "2026-12-01T08:00:00Z");
  const plans = p => p.evaluate(e => e.map(t => { const x = plan(t); return [x.wake, x.leave, x.taxi, x.arr, t].map(hm).join(" ") + " " + dl(x.wake) }), [lis(2026, 11, 5, 12, 0), lis(2026, 11, 5, 0, 30)]);
  let P = (await plans(p)).map(noComma);
  ok(P[0] === "09:20 10:20 10:30 11:30 12:00 Sat 5 Dec", "report 12:00: " + P[0]);
  ok(P[1] === "21:50 22:50 23:00 00:00 00:30 Fri 4 Dec", "report 00:30 wakes the evening before: " + P[1]);
  await p.click(".man summary"); await p.fill("#eg", "0900"); await p.click("#add");
  ok(await p.evaluate(() => duties.length === 1 && hm(duties[0].t) === "09:00"), "a typed report is read in the device's time");
  r = await tapLink(p, '[data-al^="a:"]', "shortcuts"); p = r.page;
  ok(shortcutText(r.url) === "6:20 AM|Wake up (report 09:00)\n7:20 AM|Call taxi (taxi 07:30)", "alarms sent with AM/PM: " + JSON.stringify(shortcutText(r.url)));
  ok(r.url.startsWith("shortcuts://run-shortcut?name=E-Gate%20Alarm&input=text&text="), "alarms go to the \"E-Gate Alarm\" shortcut");
  const words = await p.evaluate(() => document.querySelector("main").innerText + document.querySelector("main").textContent);
  ok(!/dubai|e-gates?\b(?! alarm)|SAFA|EGHQ|\bbus\b|DXB|upload/i.test(words), "no Dubai, e-gate, bus or upload wording left");
  await p.evaluate(() => { duties[0].a = true; save(); localStorage.removeItem("wkrule") }); await p.reload();
  ok(await p.evaluate(() => !duties[0].a && duties[0].ac) && /Times changed/.test(await p.locator(".duty").innerText()), "alarms added under the old timings: new ones asked for");
  await p.evaluate(() => { duties[0].a = true; duties[0].ac = false; save() }); await p.reload();
  ok(await p.evaluate(() => duties[0].a && !duties[0].ac), "only once");
  await p.context().close();
  p = await phone(b, "Africa/Luanda", "2026-12-01T08:00:00Z"); P = (await plans(p)).map(noComma);
  ok(P[0] === "10:20 11:20 11:30 12:30 13:00 Sat 5 Dec", "the same report with the device in Luanda shows an hour later: " + P[0]);
  await p.context().close();
  p = await phone(b, "Europe/Lisbon", "2026-03-20T08:00:00Z");
  ok(await p.evaluate(() => { const x = plan(wall(2026, 2, 29, 3, 0)); return hm(x.wake) }) === "23:20", "night the clocks go forward: 03:00 report, wake 23:20, 2h40 of real time before");
  await p.context().close();
  })());

  S.push((async () => { let p, r;
  console.log("\n== Duties handed over by Contrail");
  p = await phone(b, "Europe/Lisbon", "2026-12-01T08:00:00Z");
  const A = { k: "a", t: lis(2026, 11, 5, 9, 0), f: "YU301", s: "LIS-GRU", rd: naive(2026, 11, 7, 20, 0), rf: "YU302", rs: "GRU-LIS", rr: "09:10", rz: "LIS" }, B = { k: "b", t: lis(2026, 11, 9, 6, 0), f: "YU401", s: "LIS-FNC-LIS", tn: true, est: true };
  await p.evaluate(L => wakeSync(L), [A, B]);
  ok(await p.locator(".duty").count() === 2 && /Report \(estimated\)/.test(await card(p, "YU401").innerText()) && !/estimated/.test(await card(p, "YU301").innerText()), "two duties, the one without a report time marked estimated");
  ok(await p.locator("[data-x]").count() === 0, "roster duties have no Remove (they're removed in Contrail)");
  const gone = () => p.evaluate(() => !document.getElementById("tm").getClientRects().length && !document.documentElement.style.getPropertyValue("--sbc"));
  const was = !(await gone()); await p.evaluate(() => wakeSync([])); ok(was && await gone() && await p.locator(".duty").count() === 0, "roster removed: its countdown goes with it");
  await p.evaluate(L => { addDuty(L); save(); render(); tick() }, lis(2026, 11, 3, 14, 0)); const man = !(await gone()); await p.locator("[data-x]").click(); ok(man && await gone(), "manual report removed: its countdown goes with it");
  await p.evaluate(L => wakeSync(L), [A, B]); ok(!(await gone()), "and it's back with the next report");
  await p.evaluate(L => { duties[0].a = true; duties[0].pk = Date.UTC(2026, 11, 7, 17, 0); wakeSync(L) }, [{ ...A, t: A.t + 36e5 }, B]);
  ok(await p.evaluate(() => { const d = duties.find(d => d.k === "a"); return d.pk > 0 && !d.a && d.ac }) && /Times changed/.test(await card(p, "YU301").innerText()), "report moved: pickup kept, new alarms asked for");
  await p.evaluate(() => { addDuty(Date.UTC(2026, 11, 20, 9, 0)); addDuty(Date.UTC(2026, 11, 9, 6, 30)) }); await p.evaluate(L => wakeSync(L), [B]);
  ok(await p.evaluate(() => duties.map(d => d.k || "manual").sort().join()) === "b,manual", "swapped-away duty goes, manual one stays, manual copy of a roster duty merges");
  const C = { k: "c", lo: true, t: Date.UTC(2026, 11, 3, 12, 0), rd: naive(2026, 11, 4, 15, 0), rf: "YU77", rs: "LAD-MPM", rr: "19:00", rz: "MPM" };
  await p.evaluate(L => wakeSync(L), [C]); ok(await card(p, "YU77").count() === 0, "a later stop stays hidden until you land there");
  await at(p, "2026-12-03T12:01:00Z"); ok(await card(p, "YU77").locator(".pki").count() === 1 && await card(p, "YU77").locator(".ob").count() === 0, "then it shows only the hotel pickup");
  ok(p.errs.length === 0, "no page errors (" + p.errs.join("; ") + ")");
  await p.context().close();
  })());

  S.push((async () => { let p, r;
  console.log("\n== Hotel pickup: day from the return flight, phone-local time (São Paulo, GMT-3)");
  const GRU = { t: lis(2026, 11, 2, 6, 35), f: "EK261", s: "LIS-GRU", rd: naive(2026, 11, 4, 1, 30), rr: "22:35", rf: "EK262", rs: "GRU-LIS" };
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
  })());

  S.push((async () => { let p, r;
  console.log("\n== Hotel pickup across midnight, far from home (New York, GMT-5)");
  p = await phone(b, "America/New_York", "2026-11-11T15:00:00Z",
    [{ t: lis(2026, 10, 10, 6, 0), f: "EK201", s: "LIS-JFK", rd: naive(2026, 10, 12, 1, 40), rf: "EK202", rs: "JFK-LIS", rr: "23:00" }]);
  await card(p, "EK201").locator(".pki").type("0020"); await card(p, "EK201").locator("[data-ps]").click();
  rt = noComma((await card(p, "EK201").locator(".rt").innerText()).replace(/\n/g, " | "));
  ok(rt.includes("23:00 | wake up (Wed 11 Nov)") && rt.includes("Leave room | 00:00") && rt.includes("Hotel pickup | 00:20") && rt.includes("GMT−5"), "pickup 00:20: wake 23:00 the day before, leave 00:00");
  r = await tapLink(p, '[data-al^="ra:"]', "shortcuts"); p = r.page;
  ok(shortcutText(r.url) === "11:00 PM|Wake up (pickup 00:20)\n12:00 AM|Leave room (pickup 00:20)", "midnight alarms: 11:00 PM and 12:00 AM");
  await p.context().close();
  })());

  S.push((async () => { let p, r;
  console.log("\n== Countdown phases, colours, visibility and clean-up (Prague, GMT+1)");
  p = await phone(b, "Europe/Prague", "2026-11-09T08:00:00Z", [PRG, KWI]);
  ok(await card(p, "EK139").locator(".rt").count() === 0, "layover: no return section before report");
  ok(await card(p, "EK857").locator(".rt").count() === 0, "turnaround: no return section");
  ok(/Next wake-up/.test(await countdown(p)), "countdown before report: " + await countdown(p));
  await at(p, "2026-11-10T01:59:00Z"); ok(await card(p, "EK139").locator(".rt").count() === 0, "layover: still hidden 1 min before report");
  await at(p, "2026-11-10T02:00:00Z"); ok(await card(p, "EK139").locator(".rt").count() === 1, "layover: return section appears at report by itself");
  ok(/Next wake-up/.test(await countdown(p)), "countdown after report: " + await countdown(p));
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
  await at(p, "2026-11-14T02:29:00Z"); ok(await card(p, "EK857").count() === 1, "turnaround card still there 59 min after report");
  await at(p, "2026-11-14T02:31:00Z"); ok(await card(p, "EK857").count() === 0, "turnaround card removed 1h after report");
  ok(p.errs.length === 0, "no page errors (" + p.errs.join("; ") + ")");
  await p.context().close();
  })());

  S.push((async () => { let p, r;
  console.log("\n== Widget: what Update widget sends, and what each widget shows (Prague)");
  p = await phone(b, "Europe/Prague", "2026-11-11T19:00:00Z",
    [{ ...PRG, pk: naive(2026, 10, 12, 12, 10) }, { t: lis(2026, 10, 16, 5, 0), f: "EK003", s: "LIS-LHR" }]);
  r = await tapLink(p, "#wg", "scriptable"); p = r.page;
  ok(r.url.startsWith("scriptable:///run/WakeUp?d="), "Update widget opens scriptable:///run/WakeUp?d=<json>");
  const payload = decodeURIComponent(r.url.split("d=")[1]), L = JSON.parse(payload);
  ok(L.some(x => x.k === "r" && x.ws === "10:50" && x.ls === "11:50" && x.bs === "12:10" && x.np === naive(2026, 10, 12, 12, 10)) && L.some(x => !x.k && x.f === "EK003" && x.w === lis(2026, 10, 16, 2, 20)), "payload has the hotel pickup (wall clock) and the next report");
  await p.context().close();
  const pf = path.join(os.tmpdir(), "wakeup-payload-" + process.pid + ".json"); fs.writeFileSync(pf, payload);
  const W = JSON.parse(execFileSync(process.execPath, [path.join(__dirname, "widget-run.cjs"), WIDGET, pf,
    "2026-11-11T19:00:00Z", "2026-11-12T10:00:00Z", "2026-11-12T10:55:00Z", "2026-11-12T11:30:00Z"], { env: { ...process.env, TZ: "Europe/Prague" } }).toString());
  fs.unlinkSync(pf);
  const w = (iso, f) => W[iso][f];
  ok(w("2026-11-11T19:00:00Z", "accessoryCircular") === "14 hours" && /^NEXT WAKE-UP EK140 TIMER 14:50:00 Wake up 10:50 Leave room 11:50 Pickup 12:10$/.test(w("2026-11-11T19:00:00Z", "systemSmall")), "evening before: round '14 hours', small shows hotel timeline");
  ok(/^LEAVE ROOM .* TIMER 0:50:00/.test(w("2026-11-12T10:00:00Z", "systemSmall")) && w("2026-11-12T10:00:00Z", "accessoryCircular") === "50 min", "11:00, after wake-up: LEAVE ROOM 0:50:00, round '50 min'");
  ok(/^PICKUP .* TIMER 0:15:00/.test(w("2026-11-12T10:55:00Z", "systemSmall")) && w("2026-11-12T10:55:00Z", "accessoryInline").startsWith("🚐 Pickup 12:10"), "11:55, after leave room: PICKUP 0:15:00");
  ok(/^NEXT WAKE-UP .*Wake up 03:20 Leave home 04:20 Taxi 04:30 Report 06:00$/.test(w("2026-11-12T11:30:00Z", "systemSmall")) && w("2026-11-12T11:30:00Z", "accessoryCircular") === "3 days", "after pickup: next report, round '3 days' (rounded down)");
  })());

  S.push((async () => { let p, r;
  console.log("\n== Drive to the airport (TomTom mocked)");
  const drive = async (tz, geo, o = {}) => {
    const c = await b.newContext({ ...devices["iPhone 13"], timezoneId: tz, serviceWorkers: "block", ...(geo ? { geolocation: { latitude: geo[0], longitude: geo[1] }, permissions: ["geolocation"] } : {}) });
    const calls = []; await c.route(/openfreemap/, q => { calls.push(q.request().url()); return q.fulfill({ status: 404 }) }); await c.route(/routes\.googleapis\.com/, q => { const R = q.request(), H = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }; if (R.method() === "OPTIONS") return q.fulfill({ status: 200, headers: H }); calls.push(R.url()); calls.g = { h: R.headers(), b: R.postDataJSON() };
      return o.gbad ? q.fulfill({ status: o.gbad, headers: H, body: "{}" }) : q.fulfill({ contentType: "application/json", headers: H, body: JSON.stringify({ routes: [{ duration: "2880s", staticDuration: "1860s", distanceMeters: 32000, polyline: { encodedPolyline: "_p~iF~ps|U_ulLnnqC_mqNvxq`@" } }] }) }) }); await c.route(/api\.tomtom\.com/, q => { const u = q.request().url(); calls.push(u);
            if (o.status) return q.fulfill({ status: o.status, body: "{}", headers: { "access-control-allow-origin": "*" } });
      const sec = /arriveAt/.test(u) ? o.later || 1500 : o.sec || 1500;
      q.fulfill({ contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ routes: [{ summary: { lengthInMeters: 8000, travelTimeInSeconds: sec, trafficDelayInSeconds: 300 }, legs: [{ points: [[38.7139, -9.1394], [38.73, -9.145], [38.75, -9.14], [38.76837, -9.1291]].map(([latitude, longitude]) => ({ latitude, longitude })) }], sections: [{ sectionType: "TRAFFIC", startPointIndex: 1, endPointIndex: 2, magnitudeOfDelay: 3 }, { sectionType: "IMPORTANT_ROAD_STRETCH", startPointIndex: 1, endPointIndex: 3, importantRoadStretchIndex: 0, streetName: { text: "Avenida <Teste>" } }] }] }) }) });
    const p = await c.newPage(); p.errs = []; p.calls = calls; p.on("pageerror", e => p.errs.push(e.message)); await p.goto(base);
    await p.evaluate(o => { if (o.key !== false) localStorage.setItem("contrail.ttkey", "k".repeat(32)); if (o.g) localStorage.setItem("contrail.gmkey", "g".repeat(39)); if (o.gn) localStorage.setItem("contrail.gmuse", JSON.stringify({ m: new Date().toISOString().slice(0, 7), n: o.gn })); if (!o.fresh) localStorage.setItem("wkloc", "1"); if (o.rep) localStorage.setItem("wkduties", JSON.stringify([{ t: Date.now() + o.rep * 6e4 }])) }, o);
    calls.length = 0; await p.reload(); await p.waitForTimeout(900); return p };
  const txt = p => p.locator("#drive").innerText().then(t => t.replace(/\s+/g, " "));
  p = await drive("Europe/Lisbon", [38.7139, -9.1394], { rep: 300 }); let D = await txt(p);
  ok(/^25min to Terminal 1 departures arrive \d\d:\d\d \+5 min traffic Bolt/.test(D), "25 min, arrival and traffic: " + D);
  ok(/Bolt €9–14 Uber €10–15 Waze 8\.0 km/.test(D), "estimated prices in line with published 8 km fares: " + D);
  const fares = await p.evaluate(() => { const at = (h, km) => { const X = Intl.DateTimeFormat.prototype, N = Object.getOwnPropertyDescriptor(X, "format"); Object.defineProperty(X, "format", { configurable: true, get: () => () => String(h).padStart(2, "0") + ":00" }); try { return fare("bolt", km, 32) + " " + fare("uber", km, 32) } finally { Object.defineProperty(X, "format", N) } }; return [at(4, 30), at(11, 30), at(19, 30), at(22, 30)].join(" | ") });
  ok(fares === "€18–21 €23–27 | €21–25 €24–26 | €22–29 €24–30 | €21–25 €24–26", "30 km rides as on the receipts, by time of day: " + fares);
  const far = await p.evaluate(() => { const pos = Drive.pos; Drive.pos = { lat: 38.705, lon: -9.398 }; const a = [30, 43, 52].map(k => Drive.fareKm(k)); Drive.pos = pos; return a });
  ok(far.every(k => k >= 26 && k <= 36), "a detour from the same start keeps the receipts' prices: " + far.map(Math.round));
  ok(await p.evaluate(() => { let last = 0; for (let km = 1; km < 60; km++) { const v = +fare("bolt", km, km + 4).match(/–(\d+)/)[1]; if (v < last) return false; last = v } return true }), "a longer ride never costs less");
  ok(await p.evaluate(() => { const before = JSON.stringify(plan(duties[0].t)); Drive.r.sec = 9999; Drive.draw(); render(); return JSON.stringify(plan(duties[0].t)) === before && plan(duties[0].t).taxi === duties[0].t - 90 * 6e4 }) && p.calls.filter(u => /calculateRoute/.test(u)).length === 1 && !/taxi by|report/i.test(D), "the map never changes the times, even in heavy traffic");
  ok(p.calls.some(u => /calculateRoute\/38\.71390,-9\.13940:38\.76837,-9\.1291\//.test(u)) && p.calls.some(u => /openfreemap/.test(u)) && !p.calls.some(u => /openfreemap/.test(u) && /38\.71|k{9}/.test(u)), "route asked from TomTom, map squares from OpenFreeMap without position or key");
  ok(await p.locator("#drive svg text").count() === 0 && await p.locator("#drive svg path").count() >= 3, "route drawn with no street names, and still there when the map squares fail");
  for (const [a, want] of [["uber", /^uber:\/\/\?action=setPickup&pickup=my_location&dropoff%5Blatitude%5D=38\.76837&dropoff%5Blongitude%5D=-9\.1291/], ["bolt", /^taxify:\/\/action\/bookaride\?pickup=my_location&dropoff_latitude=38\.76837&dropoff_longitude=-9\.1291/], ["waze", /^waze:\/\/\?ll=38\.76837,-9\.1291&navigate=yes$/]])
    ok(want.test(await p.evaluate(a => Drive.link(a), a)), a + " opens with the route");
  ok(p.errs.length === 0, "no page errors (" + p.errs.join("; ") + ")"); await p.context().close();
  for (const [n, g] of [["Badajoz", [38.878, -6.97]], ["Vigo", [42.24, -8.72]], ["Ayamonte", [37.21, -7.40]], ["Dubai", [25.2, 55.27]], ["Funchal", [32.65, -16.91]]]) {
    p = await drive("Europe/Lisbon", g); ok(await p.locator("#drive").isHidden() && p.calls.length === 0, "hidden in " + n + ", nothing sent"); await p.context().close() }
  const inP = async (n, g) => ok(await p.evaluate(g => inPT(g[1], g[0]), g), n + " counts as Portugal");
  p = await drive("Europe/Lisbon", [38.7, -9.42], { key: false }); D = await txt(p);
  for (const [n, g] of [["Cabo da Roca", [38.78, -9.5]], ["Porto", [41.15, -8.61]], ["Sagres", [37.0, -8.94]], ["Faro", [37.02, -7.93]], ["Bragança", [41.8, -6.75]], ["Elvas", [38.88, -7.16]], ["Caminha", [41.87, -8.84]]]) await inP(n, g);
  ok(/Add key in Settings/.test(D) && /Bolt €/.test(D) && p.calls.length === 0, "no key: asks for one, app buttons still work: " + D); await p.context().close();
  p = await drive("Europe/Lisbon", [38.705, -9.398], { g: true }); D = await txt(p);
  ok(/^48min .* \+17 min traffic .*Waze 32 km Time and route: Google Maps\./.test(D) && !p.calls.some(u => /tomtom/.test(u)), "Google's live time comes first, and is named: " + D);
  ok(p.calls.g.b.routingPreference === "TRAFFIC_AWARE_OPTIMAL" && !/steps|legs|description/.test(p.calls.g.h["x-goog-fieldmask"]) && await p.evaluate(() => Drive.gused() >= 1 && Drive.r.pts.length === 3 && Math.abs(Drive.r.pts[2][1] - 43.252) < 1e-6 && Math.abs(Drive.r.pts[2][0] + 126.453) < 1e-6), "most accurate setting, no directions asked for, counted, line decoded"); await p.context().close();
  for (const [o, m] of [[{ g: true, gbad: 403 }, "Google refuses"], [{ g: true, gn: 2200 }, "the month's free lookups are used"]]) { p = await drive("Europe/Lisbon", [38.7139, -9.1394], o); D = await txt(p); ok(/^25min .*Time and route: TomTom\./.test(D) && (!o.gn || !p.calls.some(u => /google/.test(u))), "TomTom takes over when " + m); await p.context().close() }
  p = await drive("Europe/Lisbon", [38.7139, -9.1394], { g: true, gbad: 403, key: false }); ok(/Google Maps refused the key/.test(await txt(p)), "no backup: says why"); await p.context().close();
  p = await drive("Europe/Lisbon", [38.7139, -9.1394]); const asked = async () => { await p.addInitScript(() => { window.asks = 0; const g = navigator.geolocation, f = g.getCurrentPosition.bind(g); g.getCurrentPosition = (...a) => { window.asks++; f(...a) } }); await p.reload(); await p.waitForTimeout(900); return p.evaluate(() => window.asks) };
  const n1 = await asked(); await p.click("[data-save]"); await p.reload(); await p.waitForTimeout(900);
  ok(n1 === 1 && await p.evaluate(() => window.asks) === 0 && /^25min .*From your saved start Use my location/.test(await txt(p)), "saved start: opened again without asking for the location");
  await p.context().setGeolocation({ latitude: 38.70, longitude: -9.40 }); await p.click("[data-gps]"); await p.waitForTimeout(600);
  ok(await p.evaluate(() => window.asks === 1 && Math.abs(Drive.pos.lon + 9.4) < 1e-6 && Math.abs(Drive.home().lon + 9.1394) < 1e-6) && /From where you are Use saved start Save this instead/.test(await txt(p)), "Use my location: only then, and the saved start stays");
  await p.context().clearPermissions(); await p.click("[data-home]"); await p.waitForTimeout(500); await p.click("[data-gps]"); await p.waitForTimeout(900); D = await txt(p);
  ok(/No location\. From your saved start/.test(D), "location refused: back to the saved start: " + D.slice(-90)); ok(!p.errs.length, "no page errors " + p.errs); await p.context().close();
  p = await drive("Asia/Bangkok", null, { fresh: true }); await p.evaluate(() => localStorage.setItem("wkhome", '{"lat":38.7,"lon":-9.4}')); p.calls.length = 0; await p.reload(); await p.waitForTimeout(600); ok(await p.locator("#drive").isHidden() && !p.calls.length, "saved start abroad: hidden, nothing sent"); await p.context().close();
  p = await drive("Europe/Lisbon", null, { fresh: true }); ok(/Use my location/.test(await txt(p)), "first time: asks with a button, not a surprise prompt"); await p.context().close();
  p = await drive("Asia/Bangkok", null, { fresh: true }); ok(await p.locator("#drive").isHidden(), "first time abroad: nothing shown"); await p.context().close();
  for (const [status, re, m] of [[401, /doesn't recognise this key/, "an unknown key"], [403, /won't allow it here/, "a key without the right products"]]) {
    p = await drive("Europe/Lisbon", [38.7139, -9.1394], { status }); ok(re.test(await txt(p)), m + " is explained"); await p.context().close() }
  })());

  S.push((async () => { let p, r;
  console.log("\n== Offline");
  p = await phone(b, "Europe/Lisbon", "2026-11-01T08:00:00Z", [{ t: lis(2026, 10, 5, 12, 40), f: "EK001" }]);
  await p.evaluate(() => navigator.serviceWorker.ready); await p.reload(); await p.waitForTimeout(500);
  await p.context().setOffline(true); await p.reload();
  ok((await p.textContent("h1")) === "Wake Up" && await card(p, "EK001").count() === 1, "opens offline from the saved copy, with saved duties");
  await p.context().close();
  })());

  await Promise.all(S);
  await b.close(); server.close();
  console.log(`\n${passes} passed, ${fails} failed`); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); server.close(); process.exit(1) });
