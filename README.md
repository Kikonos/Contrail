# Contrail

Your crew logbook: a 3D globe or flat map of your flights, logbook, statistics, roster import and Apple Calendar export.

## Put it online (once)

1. On github.com, create a new repository called **Contrail** (public).
2. Choose **Add file > Upload files** and upload everything in this folder: `index.html`, `sw.js`, `manifest.webmanifest`, the `icon-*.png` files, `favicon-32.png` and `icon.svg`. Commit.
3. In the repository, open **Settings > Pages**. Under Source choose **Deploy from a branch**, branch `main`, folder `/ (root)`, and save.
4. After a minute or two the app is live at `https://kikonos.github.io/Contrail/`.

## Install on your iPhone

1. Open the link in Safari, tap **Share**, then **Add to Home Screen**.
2. Open Contrail from the home screen, go to **Settings > Restore backup** and choose `contrail-backup.json` from Files. Do this before importing anything else, because restoring replaces what's on the phone.

Keep `contrail-backup.json` on your phone, not in the repository: GitHub Pages sites are public.

## iPad and other screens

Contrail recognises the device it runs on. On an iPad (made for the iPad with A16, 11 inch) it uses a wide layout in landscape: the tabs run down the left side, the globe's flight card sits in a pane on the left with the globe or map beside it, the Today widgets show six across, and details open as a card in the middle of the screen. Holding the iPad upright keeps the landscape layout, turned sideways; Settings > Appearance > Always landscape switches that off. On an iPhone the app stays upright, as before. A computer window 900 points wide or more gets the wide layout too.

## Day to day

While a file is being read, the grey line under it shows what Contrail is reading. You can switch tabs while it works. If you lock the phone, iPhone pauses the app and the reading carries on from the same place when you come back; a finished import waits in the Add tab until you confirm it, even if the app was closed.

- **RosterBuster or Flighty export:** Add > Import a file. Anything already in your logbook is recognised and only fills in report times or missing details, so importing the same file twice changes nothing.
- **New roster:** Add > Import a roster > choose the roster PDF. Emirates rosters are read on the phone, even offline. Re-importing a revised roster updates times and offers to remove flights that were dropped, so nothing is doubled.
- **Backup:** Settings > Save backup every so often. Your data lives on the phone.
- **Calendar subscription:** Add > Save calendar file, upload `contrail-flights.ics` to this repository, then add a subscribed calendar in iPhone Calendar settings with `https://kikonos.github.io/Contrail/contrail-flights.ics`. Re-upload it when your roster changes. Anyone with that link can see it.
- **Updates:** replace `index.html` in the repository. The app picks up the new version the next time it opens online.

## Flightradar24

With a Flightradar24 API key (from fr24api.flightradar24.com), Contrail can:

- **Follow your flight live:** from 3 hours before departure, the globe card shows where the aircraft is, its height, speed and landing time, about once a minute while the Globe tab is open. If the connection drops after take-off, Contrail keeps going from the last report and shows an estimated position until it's back online. The same goes if the last report was still on the ground: from departure time it follows the timetable, with the line drawn as usual.
- **Save the details after landing:** registration, aircraft type, airline, and take-off and landing times.
- **Fill in past flights:** Settings > Flightradar24 > Fill in looks up flights back to May 2016 that are missing the aircraft, registration or airline. Flights from April 2024 are looked up a few days at a time; older ones come from Flightradar24's position archive, one lookup per flight, so they use more credits and take longer. You can stop at any time, and you see what was found before anything is saved. Only empty fields are filled.

Add the key in Settings > Flight data. It stays on the phone and isn't included in backups. Lookups use credits from your Flightradar24 plan.

## AeroDataBox

A second source for Fill in, through RapidAPI. Its free Basic plan reaches back a year and allows about 200 flight lookups a month. Fill in tries Flightradar24 first, as far back as that plan allows, then AeroDataBox for the rest. When the monthly allowance runs out, run Fill in again the next month and it carries on. Add the RapidAPI key in Settings > Flight data.

## Crew tools

- **Trip brief:** Brief on the globe card, or Trip brief in a flight's details. Report time, duty, rest, time difference, layover, weather at the destination with icons (Open-Meteo), sunrise and sunset, and the local currency with a rough exchange rate.
- **Inbound aircraft:** with an AeroDataBox key, Contrail finds the aircraft for your next flight and the flight bringing it in, from 12 hours before departure, with live landing times and the airline's estimate for your departure. While the inbound aircraft flies, Flightradar24 follows it about once a minute.
- **Airports:** about 5,000 airports with scheduled flights, with time zones (airports.json, from OurAirports and mwgg/Airports), so new destinations like Siem Reap (SAI) work in imports straight away. The list loads in the background and is kept for offline use; airports your logbook uses are also saved on the phone.
- **Country names:** fade in on the globe and flat map as you zoom in, each once it has room inside its borders. Zoomed out, the map stays clean.
- **euroAtlantic fleet:** the eight aircraft (CS-TSU, TST, TSV, TSW, TSX, TGD, TGI, TGJ) show in grey on the globe and flat map: in flight where they are, on the ground exactly at the airport where they last landed (side by side when there are several). No lines until you tap one: its card opens, with how long it has been parked and its next flight if one is announced, and a flight in the air gets a simple curve from origin to destination. When one of them is your inbound aircraft, it's shown the usual way instead: orange, with its line and card. Checked each time Contrail opens with a connection (at most once a minute) and every 10 minutes while the globe is open. The last known places are kept for offline. Flightradar24 does the tracking; AeroDataBox adds the timetable and next flight of a tapped aircraft (2 to 6 units, kept for 6 hours) and looks for aircraft Flightradar24 has nothing on. Switch it off in Settings, Labels and markers.
- **Aircraft on the globe:** planes are drawn as top-down silhouettes of their type (32 types, A320 to A380), white with an outline in the flight's colour; an unknown type gets a generic plane. While a flight is in the air, its route's thin logbook line is hidden and comes back once it has landed.
- **Next flight period:** shows only the flight in the air now, or else the next one, of the categories switched on.
- **Live flight path:** the solid line behind your aircraft follows the path it actually flies (Flightradar24's track, fetched once per flight, then each live report), not the shortest route, so detours around closed airspace show as flown. The dashed line is the rest of the way.
- **Passenger and deadhead flights:** the next-flight card shows the terminal, check-in desk, gate, a typical boarding time and the flight's status (boarding, gate closed, cancelled). In the air it shows the arrival terminal, gate and baggage belt. The brief has all of it in an At the airport box.
- **Duty and rest, EASA rules:** Contrail checks duties against EASA's flight time limitations (Subpart FTL and CS FTL.1), the rules euroAtlantic flies under. Stats shows duty hours in 7, 14 and 28 days and block hours in 28 days, the calendar year and 12 calendar months, the peak your roster reaches, the rest before your next report, when your next 36-hour recovery rest is due, and early starts, late finishes and night duties since the last one. Each duty gets its maximum flight duty period from the report time, sectors and acclimatisation (Tables 1 to 3), with the planned-extension and cabin crew in-flight rest tables, and the trip brief says when you must be on blocks. Short rests (12 hours at home, 10 away, 14 after a long trip or an augmented duty, local nights at home after crossing time zones), more than 168 hours without a recovery rest, and 60-hour recovery rests after 4 disruptive duties are flagged. Settings > Flight time limitations holds every number, the disruptive-schedule type (most restrictive by default, as Portugal's choice isn't published) and a summary of the rules. euroAtlantic's Operations Manual Part A, chapter 7, can differ and always wins. Emirates duties before your first day keep the old simple rest check.
- **Your airline:** Settings > Your airline sets the airline (euroAtlantic), home base (Lisbon) and your first day. From that day home, the world clock, the trip brief's home currency and new flights use euroAtlantic and Lisbon. Flight numbers starting YU or MMZ count as euroAtlantic wherever they come from.
- **Review:** flights to check (a conflict between roster and Flighty, or an unknown airport) are at the top of Settings, and the Settings tab shows how many.
- **Wake Up:** the tab next to the globe. For every duty leaving home base it takes the report time from the roster (or works it out and says so) and counts back: at the terminal 30 minutes before, an hour for the ride, 10 minutes to call the taxi, an hour to get ready, so wake-up is 2h40 before. Layovers have the hotel pickup, with wake-up 1h20 and leave room 20 minutes before. All in the device's own time. Alarms go through the "E-Gate Alarm" shortcut, and there are Scriptable Home and Lock Screen widgets. It's its own page in `wakeup/`, with tests and notes in `wakeup/README.md`.
- **Drive to the airport:** at the top of Wake Up while you're in mainland Portugal: a plain map in Contrail's colours (OpenStreetMap data from OpenFreeMap) with the route and live traffic on it, the driving time to the drop-off by Terminal 1 departures, estimated Bolt and Uber prices, and buttons that open Bolt, Uber or Waze with the route. The time comes from Google Maps when its key is in Settings (free up to 5,000 lookups a month, a card is needed; Contrail stops at 2,200 per device), otherwise or as a backup from TomTom (free key). "Always start from here" saves the starting point on the device, so iOS doesn't ask for the location at every launch. It's only a glance and never changes the wake-up times. Prices are estimates from typical fares, and from real receipts by time of day for rides of about 30 km: neither company offers its prices to apps like this.
- **Aircraft:** every registration you've flown, how often and when. With an AeroDataBox key, its age and details.
- **Milestones and year in review:** milestones as you reach them, and a summary of each year or of all time. Share it as a full-screen picture (1080 × 1920, the size of an iPhone screen and Instagram stories) on the globe or a flat map, with a preview first, or replay it on the globe.
- **Globe or flat map:** the button above the zoom buttons switches the Globe tab between the 3D globe and a flat map. The choice is remembered. The flat map scrolls without end in every direction: sideways round the world, and up or down past the poles into the next copy of the map. Coastlines and routes are drawn once and then only moved, so panning stays smooth, and it works offline like the globe. Where one copy meets the next, a soft polar haze blends them, so daylight, night shade and polar routes don't stop at a hard edge.
- **Today:** widgets in small, medium and large, like on a phone's Home Screen: next flight (countdown, times, aircraft, live progress in the air, weather on arrival, layover and duty), coming up (your next days), this month (block hours flown and rostered, sectors, days off, a bar for each day), layover (local time, weather, forecast), flight time limits, world clock, this year, and next day off. Tap Edit to add, remove, resize and reorder them, or to open Contrail on Today. iPhone doesn't let web apps put widgets on the Home Screen itself, so they live in the app.
- **Share:** sends your flight with a live tracking link.
- **Add, edit and delete flights:** the + on the Logbook (or Add > Find a flight, or Add a flight on this day in the month view) looks a flight up by number and date: AeroDataBox for the schedule, days ahead included, and Flightradar24 for flights that have flown. Pick the leg, choose operating, deadhead or personal, and add it. Personal flights get the same next-flight card, live position and inbound aircraft as operating ones. In a flight's details, Edit changes the flight number, airports, times, report time and aircraft, and Delete removes any flight.
- **adsbdb (free, no key):** fills in the aircraft type on flights that have a registration but no type (up to 40 aircraft a day), shows a photo of the aircraft in flight details, on the aircraft page and for the inbound aircraft, and when a flight can't be found by schedule, offers the route it usually flies so only the times are left to add.
- **Add duties to any day:** tap a day without a duty and choose Add a duty. Every duty type is listed, the ones you use most first, with a search bar (code or name, e.g. SBY or standby). A code Contrail doesn't know can be added as a new type. Tap a duty to change it or remove it, including ones imported from rosters.
- **Logbook month view:** a roster-style calendar. Trips show as one band across their days, with the destination under each flight, a flight that lands the next day shown on both days (where it takes off, then where it lands, with take-off and landing icons in the style of airport departure and arrival signs), days off, standby, sick and leave as icons, and the month's block hours, sectors, layovers and days off on top. Tap a day for report time, flights in local time and layovers. Tap the month name to jump to any month and year, swipe or use the arrows to move a month, and switch to List for search and filters.
- **Backup reminder:** a gentle prompt when your last backup is more than two weeks old and the logbook has changed since.

## Other airlines' rosters

This version reads the formats it knows. To add a new one, send the roster to Claude so the format can be built in.
