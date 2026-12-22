# Wake Up inside Contrail

Wake Up now lives in this folder and is shown in Contrail's **Wake Up** tab (second from the left), in a frame that grows with the page. Its logic is unchanged from v1.38; v1.39 only restyles it in Contrail's look, renames the title to "Wake Up", opens Shortcuts and Scriptable links from Contrail's window when it is inside Contrail (iOS won't open apps from a frame), and skips its own service worker there (Contrail's `sw.js` saves `wakeup/index.html`, the widget script and pdf.js). Opened on its own at `/Contrail/wakeup/` it still works as a standalone app with its own service worker.

It keeps its storage keys (`egp`, `egw`, `egbus`). Contrail and the old app at `/Wake-Up/` are both on `kikonos.github.io`, so they share them: the owner's duties and pickups are already in Contrail.

Run `node wakeup/tests/regression.cjs` (from the repo root) after any change here: it must print 52 passed, 0 failed.

The brief that came with the merge follows, unchanged.

---

# Wake Up: merge brief

This folder is everything needed to fold **Wake Up** (also titled "E-Gate Planner") into another app. Read this first, then run the tests in `tests/` before and after merging.

> **The owner relies on this app to wake up for work and to be ready for hotel pickups abroad.** A wrong time, day, time zone or AM/PM means a missed flight. Treat the rules in section 4 as non-negotiable. If you change anything time-related, the regression suite must still pass 52/52.

---

## 1. What Wake Up is

A single-page **iPhone web app (PWA)** for an Emirates cabin crew member based in Dubai. It is added to the iPhone Home Screen from Safari and works fully offline.

**Two jobs:**

1. **Getting to work in Dubai.** For each flight departing DXB, it works out the **e-gate time** (departure − 2h30). It then picks the staff bus from **SAFA TWR** to **EGHQ** that arrives on time, and gives the wake-up and leave-home times. It also sends those two alarms to the iPhone Clock app.
2. **Getting picked up at the hotel abroad (the "return leg").** On a layover, the owner types the hotel pickup time. The app gives wake-up (pickup − 1h20) and leave-room (pickup − 20 min), sends those two alarms, and counts down: wake-up → leave room → pickup.

Data comes from the owner's monthly **"My Roster" PDF**, which is read on the phone, or from e-gates typed in by hand. Nothing is sent anywhere. Everything is stored in `localStorage`.

Extras:
- a live colour-coded countdown
- a "Next buses" panel
- **Scriptable** Home Screen and Lock Screen widgets
- an **iOS Shortcut** that creates the alarms

**Where it lives now:** GitHub repo `kikonos/wake-up`, branch `main`, served by GitHub Pages at **https://kikonos.github.io/Wake-Up/**. The version is shown in the page footer; it is currently **v1.38**.

---

## 2. What's in this package

| Path | What it is |
|---|---|
| `app/index.html` | The whole app: HTML, CSS and JS in one file, with no build step and no framework. |
| `app/sw.js` | Service worker for offline use. |
| `app/manifest.webmanifest` | PWA name ("Wake Up"), icons and colours. |
| `app/icon-180.png`, `icon-192.png`, `icon-512.png` | App icons. |
| `app/scriptable/WakeUp.js` | The widget script. The owner pastes it into the **Scriptable** iOS app; the planner serves it so its "Copy widget script" button can fetch it. |
| `tests/regression.cjs` | 52 end-to-end checks in headless Chromium, with fake clocks and phone time zones (Dubai, São Paulo, New York, Prague). |
| `tests/widget-run.cjs` | Runs the Scriptable widget script under a mock of Scriptable's API (used by the suite). |
| `MERGE_BRIEF.md` | This file. |

There is no personal data in the package. Test rosters are made up. The owner's real roster PDF is not included because it carries their name and staff number.

---

## 3. How to merge

1. **Run the tests on the untouched app first:** `node tests/regression.cjs` should print **52 passed, 0 failed**. It needs Node 18+ and Playwright with Chromium. The suite also finds a global Playwright install, and uses `/opt/pw-browsers/chromium` if that exists.
2. **Decide how Wake Up sits in the other app.** The simplest and safest way is to keep it as a self-contained screen, tab or route, and keep `index.html`'s logic as-is. If you restyle or move it into a framework, port the logic exactly; don't rewrite it from memory. All time maths is in a handful of small functions (section 6).
3. **Keep the external contracts** in section 7 exactly: the Shortcut name and text format, the Scriptable URL and payload, and the widget script.
4. **Plan the data move** (section 8). The owner's saved duties and pickups live in `localStorage` on `kikonos.github.io`. They don't follow the app to a new origin.
5. **Re-run the suite against the merged app.** Pass the folder: `node tests/regression.cjs path/to/merged/app`. If you change element IDs or classes, update the selectors in the test. Keep every assertion: the expected times, AM/PM strings, days and colours.
6. **Bump the version** shown to the user, and the service worker cache name (section 9), so the phone picks up the new version.
7. **Don't take down `kikonos.github.io/Wake-Up` or the `kikonos/wake-up` repo** until the merged app is live on the phone and the owner has moved over (section 8). Deleting the repo's `main` branch or turning off Pages breaks the app they use every day.

---

## 4. Rules that must not break

**Time zones**
- **Dubai side = Dubai time, always (GMT+4, no DST).** E-gates, buses, Dubai wake-up and leave-home times are stored as real epoch milliseconds and always *displayed* in Dubai time (`OFF = 4h`, helpers `wall()`, `W()`, `hm()`, `dl()`). They are correct whatever time zone the phone is in.
- **Hotel side = the phone's local time, always.** The pickup and outstation times are stored as **wall-clock "naive" values**: `Date.UTC(y, m, d, h, min)`, where the UTC fields hold the local clock time as typed, or as printed on the roster. They are turned into real moments only when needed, with `loc()`, in the phone's *current* time zone. That's deliberate: a pickup typed as 09:15 means 09:15 wherever the phone is, just like iPhone Clock alarms, which have no time zone. The card shows the phone's offset, e.g. "(GMT−3)", so the owner can see the phone is on local time.

**Alarms**
- **Alarm times always go to Shortcuts with AM/PM**, e.g. `"9:45 PM"`, never a bare `"21:45"`. A bare 24h time on a 12-hour iPhone was read as PM and woke the owner 12 hours early (fixed in v1.28). Dubai alarms use `ampm()` (Dubai time); hotel alarms use `lampm()` (wall clock).

**Pickup day**
- **The pickup day comes from the return flight** (v1.37). When the roster gives the return flight's departure (`rd`), the pickup is **the typed clock time within the 24 hours before departure** (`pickAt()`):
  - 23:05 for a 01:30 Fri flight → **Thu** 23:05.
  - 10:30 for a 13:40 flight → the same day.
- Never default the pickup to the departure *date*. That was the v1.36 bug: a 23:05 pickup for a 01:30 flight was saved a day late, after the flight. The preview reads "Reads as 23:05 (11:05 PM) on Thu 3 Dec" before saving.
- Pickups at or after departure are refused, and so are past pickups and pickups before the Dubai e-gate.
- Saved pickups at or after departure are repaired on load, with a note on the card.
- Only when the return flight is unknown, e.g. a manual e-gate, does the box show a ‹ day › picker. It defaults to the day after the e-gate.

**Dubai e-gates and buses**
- **E-gate = departure from DXB − 2h30.** Only flights departing **DXB** create duties.
- **Bus choice:** the latest SAFA TWR → EGHQ bus that arrives **at or before** the e-gate. The day before counts too, for e-gates just after midnight. Leave home = bus − 10 min (walk). Wake up = bus − 70 min (10 walk + 60 getting ready). The card also shows how early it arrives and a backup bus. It warns if the best bus arrives more than 20 min early.

**Hotel timeline**
- Wake up = pickup − 80 min. Leave room = pickup − 20 min.

**Turnarounds and layovers**
- **Turnaround = less than 8h on the ground at the outstation.** It's computed exactly from the roster, because the outbound landing time and the return departure are both local times there. Turnarounds get **no** return section and no pickup. Their card disappears 1h after e-gate, as before the return leg existed.
- **Layover cards only show the return section from the moment that flight's e-gate opens** (or once a pickup is set). This keeps upcoming duties uncluttered; the owner sets the pickup at the hotel.

**Clean-up**
- A layover card disappears **3h after the pickup**. Without a pickup, 3h after the return flight's departure; with no return flight known, 7 days after e-gate.

**Re-uploading a roster**
- **Swaps:** flights from an earlier upload that fall in the roster's period but are no longer on it are removed. Manual e-gates (no flight number) are kept. Pickups and alarm ticks on flights that stay are kept.
- **Air returns:** the same flight number leaving DXB twice within 12h is **one duty**, with the e-gate from the first departure and the real sector instead of DXB-DXB.

---

## 5. Features and screen, top to bottom

**1. Title** "E-Gate Planner", subtitle "Your bus and wake-up time for every e-gate."

**2. Next buses** (collapsible; its open state is remembered). It shows the next two buses each way, SAFA TWR→EGHQ and EGHQ→SAFA TWR, with "in N min" and arrival times.

**3. Countdown card.** Whichever comes first across all duties:
- **Dubai duty:** "Next wake-up" → "Bus leaves" (from SAFA TWR).
- **Hotel:** "Next wake-up" → "Leave room" → "Hotel pickup", with "… local" times.
- Format `4d 06:44:25`, or `6:44:25` under a day.
- Colours:
  - wake-up: grey over 24h, green ≤24h, yellow ≤12h, red ≤4h
  - bus, leave room and pickup: green, then yellow ≤30 min, then red ≤15 min
- The card border takes the same colour.

**4. Duty cards**, sorted by e-gate. The next one has a "Next" tag.

*Dubai part:*
- Header: "Wed 2 Dec · EK261 DXB-GRU" (sector greyed).
- Big wake-up time, plus an **alarm-clock button** (lit once alarms are added; tap again to clear the mark).
- Steps: Leave home, Bus from SAFA TWR, Arrive EGHQ, E-gate.
- A hint line with "Arrive N min early · backup bus …".
- This part fades once the bus has left.

*Return part:* under a dashed separator, on layovers, from e-gate.
- Header: "Fri 4 Dec · EK262 GRU-DXB". The date is the return flight's date; the flight is the outbound number + 1 (zero-padded), with the reversed sector.
- **No pickup yet:** a label "Hotel pickup · local time on this phone", a 24h time field (auto-formats "2305" → "23:05"), **Set**, and a live preview with the date.
- **Pickup set:**
  - Big wake-up time, with its date in brackets if it isn't the flight's date, e.g. "21:45 wake up (Thu 3 Dec)", plus its own alarm button.
  - Steps: Leave room, Hotel pickup.
  - Hint line: "Thu 3 Dec · local time on this phone (GMT−3) · lands DXB 22:35".
  - Red warnings if the pickup is after departure or more than 5h before it.
  - Amber notes: "Tap Update widget…", "Pickup changed. Delete the old alarms…", "Pickup day corrected…".

*Card footer:* **Change pickup** (left; **Cancel** while editing) and **Remove** (right; asks first if a pickup is set). The gaps from the card edge to the top line and to the footer text are equal. Change pickup and Remove line up with the times column.

**5. Add e-gate manually** (collapsible): a ‹ date › picker and a 24h time field ("615" reads 06:15). The date moves on a day after each add.

**6. Roster card** (at the bottom; uploaded about once a month): **Upload roster PDF**, a status line, and **Details** with help text and the **Copy widget script** button.

**7. Footer row:** **Clear all** and **Update widget**. The button is hidden when there's nothing to send, and shows a dot when the widget is out of date. Then a line with the settings summary and the version.

**Behaviour**
- Light and dark mode follow the phone.
- Pinch-zoom and sideways movement are blocked; the page only scrolls vertically. iOS ignores `user-scalable=no`, so `gesture*` events are cancelled too.
- The native scroll bar is hidden. A thin custom bar is drawn in the countdown colour, proportional in length, and fades after scrolling.
- The page scrolls itself. Don't move scrolling into an inner fixed container: on iOS home-screen apps that left a solid band at the bottom of the screen (v1.22–v1.23).

---

## 6. Code map (`app/index.html` script)

| Piece | What it does |
|---|---|
| `T`, `E`, `H` | Bus timetables. `T`: SAFA TWR departure → EGHQ arrival pairs, written `HHMM-HHMM`. `E`: EGHQ departures. `H` is derived from them (EGHQ → SAFA TWR). 66 buses each way (section 10). |
| `WALK=10, PREP=60, MAXEARLY=20, OFF=4h, SHORTCUT="E-Gate Alarm"` | Dubai settings. |
| `ROOM=20, RWAKE=80, KEEP=3h` | Hotel settings. |
| `wall, W, hm, dl, day0, ampm` | Dubai-time helpers. |
| `nv, loc, lhm, lampm, ldl, lday, gmt` | Wall-clock helpers for the hotel side. |
| `plan(egate)` | Bus, arrival, leave, wake, backup bus and gap for one e-gate. |
| `rplan(d)` | Hotel wake, leave room and pickup, as wall clock (`w, l, p`) and as real moments (`W, L, P`). |
| `pickAt(d, h, m)` | The pickup-day rule. |
| `endOf(d)` | When a card is removed. |
| `retShown(d)` | Whether the return section shows. |
| `parseRoster(pages)` | PDF text items → duties. It finds e-gates, sectors, air-return merges and return flights (`rd, rr, rf, rs`), plus turnarounds (`tn`). |
| `pdfItems(file)` | Reads the PDF with pdf.js 3.11.174 from cdnjs. The service worker also saves pdf.js for offline use. |
| `render()`, `retHtml(d)` | Build the cards. |
| `tick()` | Runs every second: countdown, colours, removing finished cards, re-rendering when an e-gate opens. |
| `setPickup(t)` | Validates and saves a pickup. |
| `sendWidget()` | Builds the widget payload (section 7). |
| Alarm handler in `$("list").onclick` | Builds the Shortcut text (section 7). |

**Duty record** (`localStorage.egp = {duties:[…]}`):

| Field | Meaning |
|---|---|
| `t` | e-gate, epoch ms (Dubai) |
| `f`, `s` | flight ("EK261") and sector ("DXB-GRU"); empty for manual |
| `a` | Dubai alarms added |
| `pk` | pickup, wall clock; 0 = none |
| `ra` | hotel alarms added |
| `rc` | pickup changed after alarms were added |
| `fx` | pickup day was auto-corrected |
| `rd` | return departure, wall clock (outstation local) |
| `rr` | return lands DXB, "HH:MM" |
| `rf`, `rs` | return flight and sector |
| `tn` | turnaround |
| `l` | unused, kept for compatibility |

**Other storage keys**
- `egw`: what the widget was last sent, as `[{t, f, pk, end}]`. Used for the "out of date" dot and the card reminder.
- `egbus`: "1" if Next buses is open.

---

## 7. External contracts (keep exactly)

### iOS Shortcut "E-Gate Alarm"
The app opens `shortcuts://run-shortcut?name=E-Gate%20Alarm&input=text&text=<urlencoded>`. The text is one alarm per line, each `time|label`, and the time **always has AM/PM**:
```
10:44 AM|Wake up (e-gate 12:40)
11:44 AM|Leave home (bus 11:54)
```
```
9:45 PM|Wake up (pickup 23:05)
10:45 PM|Leave room (pickup 23:05)
```
The shortcut lives on the owner's phone (it isn't in the repo). It was built with Apple's natural-language shortcut maker using this prompt:
```
Create a shortcut named exactly "E-Gate Alarm".
It receives text as input (it is run from a web app through a shortcuts:// link). If there is no input, stop.
The input text has one alarm per line. Each line is a time and a label separated by a "|" character, for example:
10:44 AM|Wake up (e-gate 12:40)
11:44 AM|Leave home (bus 11:54)
For each line of the input:
1. Split the line at the "|" character.
2. Take the first part (for example "10:44 AM") and convert it into a time using Get Dates from Input. The times always include AM or PM, so keep AM and PM exactly as written. Never change an AM time to PM or a PM time to AM.
3. Take the second part as the alarm label.
4. Create a new alarm in the Clock app at that time, with that label, set to not repeat.
After all the alarms are created, open the Clock app on the Alarms tab using the URL clock-alarm://
```
Known: on the owner's iOS version, `clock-alarm://` opens Clock on the last-used tab, not always Alarms. Clock alarms have no date, so they must be added within 24h of when they should ring.

### Scriptable widget
- **Update widget** opens `scriptable:///run/WakeUp?d=<urlencoded JSON array>`. The script saves it in Scriptable's Keychain (key `wakeup.duties`) and shows an alert: "N countdowns saved · Next wake-up …".
- **Dubai entry:** `{e, w, l, b, f, s, es, ws, ls, bs, dl}`. The times `e, w, l, b` (e-gate, wake, leave, bus) are epoch ms; `es, ws, ls, bs` are the same as "HH:MM" Dubai strings; `dl` is the wake date label.
- **Hotel entry:** `{k:"r", nw, nl, np, nd, f, s, ws, ls, bs, es, dl}`. `nw, nl, np, nd` are **wall-clock values**; the widget turns them into moments in the phone's current time zone, exactly like the app. `bs` is the pickup "HH:MM".
- **The widget shows the earliest upcoming event:** Dubai wake → bus, hotel wake → leave room → pickup. Same colours as the app; Lock Screen widgets are tinted one colour by iOS.

**Widget sizes:**

| Size | Shows |
|---|---|
| Home small | header (NEXT WAKE-UP / BUS LEAVES / LEAVE ROOM / PICKUP), live timer or "4d 6h", and the timeline rows |
| Home medium | adds the big time and the date and flight |
| Lock round | just a number and unit, rounded down: "4 days" → "6 hours" → "45 min" |
| Lock wide | title line, timer, detail line |
| Lock inline | one line |

**Gotchas**
- **Any change to `scriptable/WakeUp.js` means the owner must copy it again** (Details → Copy widget script, then paste over the WakeUp script in Scriptable) and tap Update widget. A stale script made the widgets ignore hotel pickups once. Bump the version in the script's first-line comment.
- Scriptable can't force iOS to redraw a widget. Long-press → Edit Widget → re-pick the script forces it.
- A suggested improvement, **not built**: the widget reports its version back, and the app warns when it's stale.

### Roster PDF ("My Roster", Emirates crew)
- The header contains `D-M-YYYY to D-M-YYYY` and **"All times are in local"**. A roster not in local times is refused.
- Day lines start with `DD Ddd`, e.g. `02 Wed`.
- A flight row reads `report  flightNo  FROM  dep  TO  arr  [block]`, e.g. `07:35 261 DXB 09:05 GRU 17:35 15:30`. Each time is local at its own station.
- Rows of a multi-day trip appear under their own day. A row with no day text belongs to the nearest day line (a second sector on the same day).
- Anonymised sample month, as the parser sees it:
```
02 Wed 07:35 261 DXB 09:05 GRU 17:35 15:30
04 Fri 00:15 262 GRU 01:30 DXB 22:35 14:05      <- departs after midnight: pickup is the evening before
08 Tue 06:30 179 DXB 08:00 WAW 11:20 06:20
09 Wed 12:35 180 WAW 13:40 DXB 22:20 05:40
13 Sun 7181  /  19:15 182 BRU 20:20 DXB 06:00 06:40
25 Fri 07:25 370 DXB 08:55 BKK 18:05 06:10
26 Sat 18:45 370 BKK 19:50 SAI 21:10 …          <- non-DXB legs are ignored for e-gates
28 Mon 01:50 371 BKK 02:55 DXB 06:40 06:45      <- return found as 370+1 from BKK
```
- The owner can only get the PDF through the crew portal's Print/email, in Edge. **Don't build crew-portal login automation:** the portal is locked to a managed Edge with Microsoft Authenticator, and automating it would get around the employer's security controls. The owner was told this, and accepted it.

---

## 8. Data and hosting when merging

- `localStorage` belongs to an **origin**, and `kikonos.github.io` is one origin for **every** GitHub Pages site of that account.
  - If the merged app is served from another path on `kikonos.github.io`, it **shares** Wake Up's storage. Keys `egp`, `egw` and `egbus` would collide with anything the other app uses. Namespace them (e.g. `wakeup.egp`) and migrate from the old keys once.
  - If the merged app is on a different domain, the saved duties **don't carry over**. The owner then needs to: upload their roster once, set any current hotel pickup again, tap Update widget, and re-add any alarms not yet in Clock.
- The Home Screen icon points at `https://kikonos.github.io/Wake-Up/`. Once the merged app is installed and checked, the owner removes the old icon.
- The service worker is scoped to its folder. If the merged app replaces Wake Up at the same URL, keep a service worker there so the installed app updates. Otherwise phones keep serving the cached old version.
- The **"Copy widget script"** button fetches `scriptable/WakeUp.js` relative to the page, with `cache: "no-store"`. Keep that file served next to the page, or update the path.

---

## 9. Offline and updates (`app/sw.js`)

- **On install**, it saves every app file plus pdf.js (`pdf.min.js` and `pdf.worker.min.js` from cdnjs, best-effort), so roster upload also works offline.
- **App files are network-first with a 3-second fallback** to the saved copy. In-flight Wi-Fi often *hangs* instead of failing; before v1.21 that left the screen blank. Only good responses replace saved copies.
- **pdf.js is cache-first.**
- **The page checks for a new version** when the connection comes back or the app is reopened, and reloads into it.
- **Release convention:** bump the footer version **and** the cache name `C` in `sw.js` (currently `egate-v29`) on every change. GitHub Pages sends `max-age=600`, so app requests use `cache: "no-cache"`.

---

## 10. Bus timetable

These are the official SAFA TWR ↔ EGHQ staff bus columns. The owner's printed timetable also has SARAB 1/2/3/5 stops, which aren't used.
- **EGHQ → SAFA TWR** takes 26 or 29 min.
- **SAFA TWR → EGHQ** takes 42, 44 or 49 min (49 in the evening).
- Buses run every 15–28 min, around the clock.

When the owner sends a new timetable photo, read **only the EGHQ and SAFA TWR columns**, and sanity-check every trip duration against those ranges. Keep `T[i]` and `E[i]` in the same row order: the return trip `H` is derived as `T[i].d − E[i]`.

---

## 11. The owner's preferences

These were decided over many rounds of feedback. Don't undo them without asking.

**Removed, don't bring back:**
- The progress ring around the widget.
- The "Flight departs" row and departure times in the return section and widgets. "Too many numbers". The departure is still used internally for the day rule, warnings and clean-up.
- The return section on turnarounds.
- The pickup day picker when the flight is known.
- The dark box around the pickup controls.

**Placement and timing:**
- Roster upload sits at the bottom of the page (used monthly).
- Change pickup sits bottom-left, level with Remove.
- The return section appears from e-gate.

**Display:**
- Times are shown in **24h** in the app. Alarm text uses AM/PM.
- The return header carries the return flight's **date** before the flight number.
- The countdown steps on hotel days are wake up → **leave room** → pickup.

**Still showing:**
- "lands DXB 22:35" on the return hint line. Removing it was offered, with no answer yet.

**Asked for, not possible:**
- A true Live Activity (needs a native app).
- Colour on Lock Screen widgets (iOS tints them).
- Forcing a widget redraw.
- Forcing Clock to open on the Alarms tab.

---

## 12. Version history (short)

| Version | Change |
|---|---|
| ≤ v1.13 | Roster PDF upload, bus plan, countdown, Next buses, alarms via Shortcut. |
| v1.14–1.20 | Scriptable widgets (colour-coded; progress ring added then removed); update and cache fixes. |
| v1.21 | Offline: 3-second network fallback, pdf.js saved, auto-update. |
| v1.22–1.24 | Zoom lock, custom scroll bar, sectors, swap removal on re-upload, round Lock Screen widget. |
| v1.25–1.28 | Widget days/hours/min rounding; air-return merge; new bus timetable; **AM/PM alarm fix**. |
| v1.29–1.36 | Return leg: hotel pickup, alarms, countdown, widgets; turnaround detection; UI tidy-ups; leave-room phase. |
| v1.37 | **Pickup-day fix for after-midnight return flights** (real incident: EK262 GRU 01:30). |
| v1.38 | Roster reader no longer depends on the header end date. |

---

## 13. Tests

```
node tests/regression.cjs            # tests ./app
node tests/regression.cjs ../merged  # tests another folder
```

The suite covers:
- bus plan, including after-midnight e-gates
- Dubai and hotel alarm text (AM/PM, midnight)
- the roster reader: e-gates, sectors, return flights, turnarounds by day and overnight, short overnight layovers, air-return merge, zero-padded numbers, missing end date, non-local rosters refused, swap removal
- the pickup-day rule (evening before, same day, refusals, repair of old data)
- phone time zones (São Paulo, New York, Prague)
- countdown phases and colours
- return-section visibility and card clean-up
- the widget payload and every widget size
- offline start

**Chromium quirk:** after the page opens `shortcuts://` or `scriptable://`, Chromium blocks input on that tab. The tests read the link and continue in a fresh tab. An iPhone doesn't do this.
