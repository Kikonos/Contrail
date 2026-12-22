// Runs the Scriptable widget script (app/scriptable/WakeUp.js) outside Scriptable, with a small mock of
// Scriptable's API, and prints what each widget size would show at given moments.
// Usage: TZ=Europe/Prague node widget-run.cjs <widget.js> <payload.json> <iso-time> [<iso-time> ...]
// The phone's time zone is the process TZ, which is why the regression suite runs this as a child process.
const fs = require("fs");
const [src, payload, ...times] = [fs.readFileSync(process.argv[2], "utf8"), fs.readFileSync(process.argv[3], "utf8"), ...process.argv.slice(4)];
global.Color = class { constructor(h) { this.h = h } static dynamic(l, d) { return d } };
global.Size = class { constructor() {} };
const Font = new Proxy({}, { get: () => s => s });
class S {
  constructor() { this.c = [] }
  addText(t) { const o = { t, centerAlignText() {} }; this.c.push(o); return o }
  addDate(d) { const o = { d, applyTimerStyle() {}, centerAlignText() {} }; this.c.push(o); return o }
  addStack() { const s = new S(); this.c.push(s); return s }
  addSpacer() {} layoutVertically() {} centerAlignContent() {} setPadding() {}
}
let now;
const two = n => String(n).padStart(2, "0");
const flat = n => n.c ? n.c.map(flat).join(" ") : n.t !== undefined ? n.t
  : "TIMER " + (s => Math.floor(s / 3600) + ":" + two(Math.floor(s % 3600 / 60)) + ":" + two(s % 60))(Math.round((n.d - now) / 1e3));
async function run(iso, family) {
  now = Date.parse(iso); const real = Date.now; Date.now = () => now; let out;
  const store = { "wakeup.reports": payload };
  const env = { args: { queryParameters: {} }, config: { runsInWidget: true, widgetFamily: family },
    Keychain: { contains: k => k in store, get: k => store[k] }, ListWidget: S, Color, Font,
    Script: { setWidget: w => out = w, complete() {} } };
  await new (Object.getPrototypeOf(async function () {}).constructor)(...Object.keys(env), src)(...Object.values(env));
  Date.now = real; return flat(out).replace(/\s+/g, " ").trim();
}
(async () => {
  const res = {};
  for (const iso of times) { res[iso] = {}; for (const f of ["systemSmall", "systemMedium", "accessoryRectangular", "accessoryCircular", "accessoryInline"]) res[iso][f] = await run(iso, f) }
  console.log(JSON.stringify(res));
})();
