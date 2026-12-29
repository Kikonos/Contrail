# Wake Up inside Contrail

This page is shown in Contrail's **Wake Up** tab, in a frame that grows with it. It also works on its own at `/Contrail/wakeup/`.

**Version 2.0 (22 Dec 2026)** replaced the Emirates planner. The owner lifted the old merge brief's rules: no e-gates, Dubai time, staff buses or roster upload any more.

- **Reports:** Contrail calls `wakeSync(list)` with the duties from its rosters (`WakeTab.list()` in `../index.html`). Counted back from the report: Terminal 1 − 30 min, taxi − 1h30, call the taxi − 1h40, wake up − 2h40. Fixed: the drive card is only for show and must never change these.
- **Time zone:** everything is shown and typed in the device's own time zone. Reports are stored as moments, hotel pickups as wall-clock times.
- **Hotel pickups:** unchanged. Wake-up is 1h20 before, leave room 20 min before, and the pickup falls in the 24 hours before the flight.
- **Alarms:** `shortcuts://run-shortcut?name=E-Gate Alarm`, text `h:mm AM|label` per line. The shortcut on the owner's phone keeps that name.
- **Widget:** `scriptable:///run/WakeUp?d=<json>`. Changing `scriptable/WakeUp.js` means the owner has to paste it into Scriptable again.
- **Drive:** Google's Routes API (`contrail.gmkey`, live traffic, counted in `contrail.gmuse`), falling back to TomTom Routing (`contrail.ttkey`); keys stay on this device. A saved start (`wkhome`, this device only) avoids iOS's location question at every launch. Google's EEA terms: name Google Maps beside its time and route, and don't ask for steps or descriptions. The map is drawn on a canvas from OpenFreeMap's vector tiles (`Base`), with no names on it. The data credits its licences require are in Details, off the map: keep them there. The destination is the owner's Waze pin, the Kiss & Fly by Terminal 1. Hidden outside mainland Portugal. Uber and Bolt prices are estimates (`FARE` for city rides, `LONG` for about 30 km, from real receipts by time of day): neither offers a usable price API, and Uber's terms forbid comparing its API prices with competitors. Bolt's link format (`taxify://`) is unofficial.
- **Storage:** `wkduties`, `wksent`, `wkloc`. The old app's `egp`, `egw` and `egbus` are left alone.

Run `node wakeup/tests/regression.cjs` from the repo root after any change here.
