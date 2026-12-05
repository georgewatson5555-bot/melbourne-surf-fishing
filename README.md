# Melbourne Surf Fishing

A phone-first website for surf fishing between Satellite Beach and Sebastian Inlet, Florida. It rates each day, picks the best two hours and the beach to try first, and suggests fish, bait and rigs. It also shows tides, ten beaches, cameras, a catch report and a private catch log.

It is a hobby site. It is not an official forecast and is not connected to NOAA, the National Weather Service or the FWC.

## What is in this folder

| File | What it does |
| --- | --- |
| `index.html` | The whole app: markup, styles and the rating logic. |
| `tides.js` | Every high and low tide for Canova Beach (NOAA station 8721804) through 2031-12-31. Rebuild it before then. |
| `live.js` | Builds the live conditions in the visitor's browser. See below. |
| `curated.json` | Hand-written summaries of local fishing reports, plus the catch report. `updatedAt` is when the reports were last read. |
| `manifest.webmanifest` and the `.png` and `.svg` icons | Let a phone add the site to its home screen, and give browser tabs and shared links a picture. |

## Where the numbers come from

Each time the site opens, and every half hour after that, `live.js` asks:

- the National Weather Service API (`api.weather.gov`) for the Melbourne Beach hourly and daily forecast (grid square MLB 60,51), the latest Surf Zone Forecast and Coastal Waters Forecast from the Melbourne office, and any active alerts for the beach and for marine zone AMZ552;
- NOAA's tides API for the wind, pressure and air temperature at Trident Pier, Port Canaveral (station 8721604).

From those it builds one document: wind for each morning and afternoon, surf height, rip current risk, thunderstorm potential, chance of rain, water temperature and warnings. The last good copy is kept in the browser, so a failed check falls back to it and the page says how old it is.

The buoy off Cape Canaveral is not used, because its data cannot be read from a web page.

## Catch logs

A visitor's catches and baits are saved in their own browser (`localStorage` keys `msf-catches` and `msf-baits`). Nothing is sent to any server. The Catches tab has a tool that turns a log into a code, so it can be backed up or moved to another device.

## Updating the reports

Edit `curated.json` and set `updatedAt` to the time the reports were read. The site drops report summaries after three weeks and catch report entries after 30 days, and stops using the bite and bait hints when the file is more than a week or so old.

Write every summary in your own words, keep it short, and link to the source.
