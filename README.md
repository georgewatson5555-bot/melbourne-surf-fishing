# Brevard Fishing (spacecoastbite.com)

A phone-first website for fishing in Brevard County, Florida, at https://spacecoastbite.com/. It rates each day, picks the best two hours and the spot to try first, and suggests fish, bait and rigs. It also shows tides, the spots on a map, cameras, a catch report and a private catch log.

A switch at the top changes the whole site between three kinds of fishing:

- **Surf**: ten beaches from Satellite Beach to Sebastian Inlet.
- **Inshore**: the Indian River Lagoon, the Banana River and Sebastian Inlet, from shore, kayak or boat.
- **Offshore**: by boat out of Port Canaveral and Sebastian Inlet, from the nearshore reefs to the Gulf Stream. Here the rating mostly answers whether it is a good day to run out.

The choice is remembered in the browser, and a link can open a mode directly: `?mode=inshore` or `?mode=offshore`.

It is a hobby site. It is not an official forecast and is not connected to NOAA, the National Weather Service or the FWC.

## What is in this folder

| File | What it does |
| --- | --- |
| `index.html` | The whole app: markup, styles and the rating logic. |
| `modes.js` | The inshore and offshore spots, fish, rigs and season tables. Surf's are in `index.html`. |
| `tides.js` | Every high and low tide for Canova Beach (NOAA station 8721804) through 2031-12-31. Rebuild it before then. |
| `live.js` | Builds the live conditions in the visitor's browser. See below. |
| `curated.json` | Hand-written summaries of local fishing reports, plus the catch report. `updatedAt` is when the reports were last read. |
| `account.js` | Accounts: sign-in, copying the log to the account, the local report and Pro codes. See Accounts below. |
| `pro.js` | Pro's price and payment link. |
| `account.html` | Sign in, make an account, turn on Pro, and see or take back catches in the local report. |
| `admin.html` | The owner's page for Pro codes and the local reports. Not linked from the site. |
| `manifest.webmanifest` and the `.png` and `.svg` icons | Let a phone add the site to its home screen, and give browser tabs and shared links a picture. |

## Where the numbers come from

Each time the site opens, and every half hour after that, `live.js` asks:

- the National Weather Service API (`api.weather.gov`) for the Melbourne Beach hourly and daily forecast (grid square MLB 60,51), the latest Surf Zone Forecast and Coastal Waters Forecast from the Melbourne office, and any active alerts for the beach and for marine zone AMZ552. From the Coastal Waters Forecast it reads, day by day, the seas, wind in knots, wave period and advisories for 0 to 20 nm (AMZ552) and 20 to 60 nm (AMZ572), how choppy the intracoastal waters are, and the Gulf Stream's distance from each inlet;
- NOAA's tides API for the wind, pressure and air temperature at Trident Pier, Port Canaveral (station 8721604).

From those it builds one document: wind for each morning and afternoon, the next 72 hours of wind and rain, surf height, rip current risk, thunderstorm potential, chance of rain, water temperature, the boating forecast and warnings. The last good copy is kept in the browser, so a failed check falls back to it and the page says how old it is.

The buoy off Cape Canaveral is not used, because its data cannot be read from a web page.

## Catch logs

A visitor's catches and baits are saved in their own browser (`localStorage` keys `msf-catches` and `msf-baits`, with the county's name in the key for counties other than Brevard). Without an account nothing is sent to any server, and the Catches tab has a tool that turns a log into a code, so it can be backed up or moved to another device. With an account the log is also kept in the account; see Accounts below.

## Updating the reports

Edit `curated.json` and set `updatedAt` to the time the reports were read. Give each report and catch a `mode` (`surf`, `inshore` or `offshore`) so it shows in the right mode. The bite word and the bait and place hints for inshore and offshore go under `modes`. The site drops report summaries after three weeks and catch report entries after 30 days, and stops using the bite and bait hints when the file is more than a week or so old.

Write every summary in your own words, keep it short, and link to the source.

## Facilities on the spot cards

Each surf spot (in `index.html`) and inshore spot (in `modes.js`) has a `fac` entry: `r` restrooms, `s` showers, `w` water fountain, each `"y"` (yes), `"n"` (no) or `"u"` (not confirmed: the park owner's page doesn't say), plus an optional short `note`. The card shows them on a Facilities line. Offshore spots are open water and have none. The values come from the park owners' own pages and were checked on 2026-12-06; update the date in the About text when you recheck them.

## The Florida county map

`florida.html` is a map of all 67 counties (`florida.js` holds the outlines, from U.S. Census Bureau boundaries). Each county is live, next up, planned, or has nothing worth noting (grey with hash marks). The lists are at the top of the script in `florida.html`: add a county to `LIVE` with its address once its pages exist, or to `NONE`.

## Other counties

Brevard is built into `index.html`, `tides.js`, `modes.js` and `curated.json`. Any other county is a pack, `county-<id>.js`, loaded when the address has `?county=<id>`. A pack sets `window.TIDE_TABLE` (that county's tide table) and `window.MSF_COUNTY`: `live` (forecast grid square, surf forecast section, marine zones, alert point, weather station, report file), `surf` (title, spots with `fac`, bottoms, cameras, map labels), `modes` (inshore and offshore, when written) and `dom` (text to swap in). Catch logs are kept per county. Kinds of fishing a pack doesn't have are hidden. After adding a pack, list the county under `LIVE` in `florida.html`.

`county-indian-river.js` (surf only so far) is the first. Its reports file is `curated-indian-river.json`.

## Reports are never empty

Each county has a `curated-<id>.json` with hand-written summaries of local reports and catches, each linked to its source. Reports are shown for five weeks. When a county has no report that recent, the Local reports and Catch report cards show a season guide for the month, labelled as a guide and not a report.

## Kinds of fishing

Every live county has four modes: Surf, Inshore, Offshore and Fresh. Species, rigs, scoring and the page text for inshore, offshore and freshwater live in `modes.js` and are shared. Each county pack (`county-<id>.js`) supplies only its own spots, titles, offshore inlets (`lanes`, matched by name to the Weather Service's Gulf Stream list) and a few text overrides (`dom`) for tide notes, inlet safety and regional rules. Freshwater has no tide in its rating and uses the coast's wind and rain forecast.

## Start page and radar

The site opens on `florida.html`: `index.html` sends any visit with no `?county=` in the address to the map (add `?stay=1` to stop that when testing). Brevard is `./?county=brevard`. The map has a Live radar button, part of Pro, that loops the last hour of the Weather Service's national radar mosaic (a WMS picture from opengeo.ncep.noaa.gov) over the counties. The map is a plain longitude and latitude grid (`x = 77.859674·lon + 6827.231885`, `y = 2732.611302 − 88.017231·lat`), which is why the picture lines up.

## Accounts

Anglers can make a free account on `account.html`. Sign-in is Firebase Authentication (email and password) and their things are kept in Cloud Firestore, both in the Firebase project `space-coast-bite` on the free plan. `account.js` talks to both over plain HTTPS, with no Firebase SDK, and is shared by every page. Who can read or change what is set by the database's security rules, published in the Firebase console under Firestore Database, Rules; they are not kept in this public folder because they name the owner's email.

- **The log follows the angler.** The log, baits and saved spots stay in the browser as before, and when signed in they are also copied to `users/{uid}/logs/{county}`, which only that account can read. Each change carries a time, and deletions are remembered, so two phones end up the same. Signing out takes the log off that device; it stays in the account.
- **The local report.** A catch logged while signed in goes into the county's catch report (`catches/{id}`): county, kind of fishing, fish, how many, bait and day. It carries no name, email or account. The spot is added only when the angler ticks Show the spot for that catch, and the box starts unticked every time. Notes and times are never shared. Which report catches are whose is kept in `users/{uid}/own/{id}`, so only the angler can change or remove theirs. Without a spot, the report shows the catch as "a local catch".
- **Admin.** `admin.html` is the owner's page (not linked from the site): make one-use Pro codes, send the next code to a buyer, see which codes are sent and used, take one back for a refund, and remove spam from the local reports. The rules only let the owner's email, once confirmed, see codes.

## Pro

Pro is a year pass: $20, paid once. The buyer gets a one-use code by email (sent from `admin.html`), enters it while signed in, and Pro is on for 365 days on every phone or computer where they sign in. Each code used on an account adds a year. It covers the live radar on the map, the month ahead, log insights and saved spots. `pro.js` holds the price and the Stripe payment link (`pay`, empty until there is one; the Get Pro buttons appear when it is set).
